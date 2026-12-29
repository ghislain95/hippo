// The portions of a recipe (RG-108, recipe-portions), on the app's real routes: the control in the
// fiche and in « Pas à pas », what follows it and what is kept. The forms of a quantity and of a
// step are in `features/recipe`.
import { act, fireEvent, screen, within } from 'expo-router/testing-library';
import { AccessibilityInfo, Dimensions } from 'react-native';

import {
  anAnalysedItem,
  changePassages,
  openFiche,
  recipeExample,
} from '@/features/fiche/__fixtures__/fiche';
import { aPassage } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { goBack, inTab, press, screenText, settle, styleOf, textOf } from '@/testing/renderApp';
import { themeFor } from '@/ui/theme/theme';

type Recipe = ReturnType<typeof recipeExample>;

const { colors } = themeFor('light');
const item = (fiche: Partial<Recipe> = {}) =>
  anAnalysedItem({ ...recipeExample(), ...fiche }, { title: 'Une recette' });
const ingredient = (quantity: string | null, name: string) => ({
  name,
  quantity,
  group: null,
  note: null,
});

const template = () => within(screen.getByTestId('fiche-template'));
const cooking = () => within(screen.getByTestId('step-mode'));
type Queries = ReturnType<typeof template>;

const plain = (text: string) => text.replace(/ /g, ' ');
const less = (place: Queries = template()) =>
  place.getByRole('button', { name: 'Moins de portions' });
const more = (place: Queries = template()) =>
  place.getByRole('button', { name: 'Plus de portions' });
/** The value the control shows, as VoiceOver reads it. */
const value = (place: Queries = template()) =>
  plain(String(place.getByRole('adjustable').props.accessibilityValue.text));
/** The rows of the ingredients, as read, caption included. */
const rows = (place: Queries = template()) =>
  place.getAllByRole('checkbox').map((row) => plain(textOf(row)));
const fiche = () => plain(screenText(screen.getByTestId('fiche-template')));

const AS_WRITTEN = [
  '200 g spaghetti',
  '1 citron non traité (zeste et jus)',
  '40 g parmesan râpé',
  'poivre (au goût)',
];

const openCooking = () =>
  press(template().getByRole('button', { name: 'Suivre la recette pas à pas' }));

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

describe('The portions of a recipe are changed from its fiche', () => {
  test('The quantities follow the portions', async () => {
    await openFiche([item()]);
    expect(value()).toBe('2 personnes');
    expect(rows()).toEqual(AS_WRITTEN);
    expect(fiche()).not.toMatch(/Recette d'origine|En couleur/);

    await press(more());

    expect(template().getByText('3 personnes')).toBeVisible();
    expect(template().getByText('300 g')).toBeVisible();
    expect(template().getByText('60 g')).toBeVisible();
    expect(template().getByText("Recette d'origine : 2 personnes.")).toBeVisible();
    expect(styleOf(template().getByText('300 g'))).toMatchObject({
      color: colors.accent,
      fontWeight: '600',
    });
  });

  test('Coming back to the recipe as written', async () => {
    const steps = ['Cuire 200 g de spaghetti.'];
    await openFiche([item({ steps })]);
    await press(more());
    expect(fiche()).toContain('Cuire 300 g de spaghetti.');

    await press(template().getByRole('button', { name: 'Revenir à 2' }));

    expect(value()).toBe('2 personnes');
    expect(rows()).toEqual(AS_WRITTEN);
    expect(fiche()).toContain(steps[0]);
    expect(fiche()).not.toMatch(/Recette d'origine|Revenir|En couleur/);
  });

  test('The portions stop at one', async () => {
    await openFiche([item()]);
    await press(less());
    expect(value()).toBe('1 personne');
    expect(less()).toBeDisabled();

    await press(less());

    expect(value()).toBe('1 personne');
    expect(more()).toBeEnabled();
  });

  test('A large batch moves by a quarter of the recipe', async () => {
    await openFiche([item({ servings: '12 cookies' })]);
    await press(more());
    expect(value()).toBe('15 cookies');
    await press(less());
    expect(value()).toBe('12 cookies');
    await press(less());
    expect(value()).toBe('9 cookies');
  });

  test('The value is adjusted by VoiceOver, which reads it again on the way back', async () => {
    await openFiche([item()]);
    // A mock of React Native's jest setup, which keeps its calls between tests.
    const focus = jest.mocked(AccessibilityInfo.sendAccessibilityEvent).mockClear();
    const adjust = (actionName: string) =>
      fireEvent(template().getByRole('adjustable', { name: 'Portions' }), 'accessibilityAction', {
        nativeEvent: { actionName },
      });

    await adjust('increment');
    await adjust('increment');
    expect(value()).toBe('4 personnes');
    await adjust('decrement');
    expect(value()).toBe('3 personnes');
    await settle();
    expect(focus).not.toHaveBeenCalled();

    await press(template().getByRole('button', { name: 'Revenir à 2' }));
    expect(focus).toHaveBeenCalledWith(expect.anything(), 'focus');

    // Changed again in Pas à pas, then back here: the value is read again.
    await openCooking();
    await press(more(cooking()));
    await press(cooking().getByRole('button', { name: 'Fermer' }));
    focus.mockClear();
    await press(template().getByRole('button', { name: 'Revenir à 2' }));
    expect(focus).toHaveBeenCalledTimes(1);
  });

  test('The new value is said after a press, not after an adjustment', async () => {
    await openFiche([item()]);
    const said = jest.mocked(AccessibilityInfo.announceForAccessibility).mockClear();

    await press(more());
    await press(less());
    expect(said.mock.calls.map(([text]) => plain(text))).toEqual(['3 personnes', '2 personnes']);

    said.mockClear();
    await fireEvent(template().getByRole('adjustable'), 'accessibilityAction', {
      nativeEvent: { actionName: 'increment' },
    });
    expect(said).not.toHaveBeenCalled();
  });

  test('The portions stop at the most', async () => {
    await openFiche([item({ servings: null })]);
    await press(more());
    await press(more());
    expect(more()).toBeEnabled();

    await press(more());

    expect(value()).toBe('Quantités × 4');
    expect(more()).toBeDisabled();
    expect(less()).toBeEnabled();
  });

  test('The buttons are 44 points wide and high', async () => {
    await openFiche([item()]);
    await press(more());

    for (const button of [less(), more()]) {
      expect(styleOf(button)).toMatchObject({ minWidth: 44, minHeight: 44 });
    }
    expect(styleOf(template().getByRole('button', { name: 'Revenir à 2' })).minHeight).toBe(44);
  });

  test('The buttons go under the value at the accessibility text sizes', async () => {
    const window = Dimensions.get('window');
    const setFontScale = (fontScale: number) =>
      act(async () => Dimensions.set({ window: { ...window, fontScale } }));
    await openFiche([item()]);
    try {
      await setFontScale(1.353);
      expect(styleOf(template().getByTestId('portions')).flexDirection).toBe('row');
      await setFontScale(1.786);
      expect(styleOf(template().getByTestId('portions')).flexDirection).toBeUndefined();
    } finally {
      await setFontScale(window.fontScale);
    }
  });
});

describe('A recipe without one number of portions is multiplied', () => {
  test('A recipe without portions is doubled', async () => {
    await openFiche([item({ servings: null, steps: ['Cuire 200 g de spaghetti.'] })]);
    expect(value()).toBe('Quantités × 1');

    await press(more());

    expect(template().getByText('Portions non précisées')).toBeVisible();
    expect(template().getByText('Quantités × 2')).toBeVisible();
    expect(rows()[0]).toBe('400 g spaghetti');
    expect(fiche()).toContain("Le reste est écrit pour les quantités d'origine.");

    await press(template().getByRole('button', { name: "Quantités d'origine" }));
    expect(value()).toBe('Quantités × 1');
    expect(rows()).toEqual(AS_WRITTEN);
  });

  test('A range of portions is multiplied', async () => {
    await openFiche([item({ servings: '4 à 6 personnes' })]);

    await press(less());

    expect(template().getByText('Portions : 4 à 6 personnes')).toBeVisible();
    expect(template().getByText('Quantités × ½')).toBeVisible();
    expect(template().getByText('100 g')).toBeVisible();
    expect(less()).toBeDisabled();
  });
});

describe('A quantity is recalculated only when it is read with certainty', () => {
  test('A quantity that is kept says so', async () => {
    await openFiche([item({ ingredients: [ingredient('une pincée', 'sel')] })]);
    expect(rows()).toEqual(['une pincée sel']);

    await press(more());

    expect(rows()).toEqual(["une pincée selQuantité d'origine, non recalculée"]);
    expect(styleOf(template().getByText('une pincée')).color).toBe(colors.text);
  });

  test('An ingredient without quantity says so once the portions change', async () => {
    await openFiche([item()]);
    expect(template().queryByText('Quantité non précisée')).toBeNull();

    await press(more());

    expect(template().getAllByText('Quantité non précisée')).toHaveLength(1);
    expect(rows()[3]).toBe('poivre (au goût)Quantité non précisée');
  });

  test('A number in a note says that it is not recalculated', async () => {
    const noted = { ...ingredient('2', 'boîtes de tomates'), note: '400 g chacune' };
    const vague = { ...ingredient('une pincée', 'sel'), note: 'ou 2 g' };
    await openFiche([item({ ingredients: [noted, vague] })]);
    expect(rows()[0]).toBe('2 boîtes de tomates (400 g chacune)');

    await press(more());

    expect(rows()).toEqual([
      "3 boîtes de tomates (400 g chacune)Note écrite pour les quantités d'origine",
      "une pincée sel (ou 2 g)Quantité d'origine, non recalculéeNote écrite pour les quantités d'origine",
    ]);
  });

  test('The name of an ingredient is never rewritten', async () => {
    await openFiche([item()]);

    await press(more());
    await press(more());

    expect(value()).toBe('4 personnes');
    expect(rows()[1]).toBe('2 × citron non traité (zeste et jus)');
  });
});

describe('The portions follow the ingredients of the user', () => {
  const SPAGHETTI = { path: 'ingredients/0', text: 'spaghetti', quantity: '200 g' };
  /** The `recipe` example, its spaghetti at another quantity. */
  const withSpaghetti = (quantity: string) => {
    const written = item();
    return { ...written, passages: [aPassage(written, SPAGHETTI, 'spaghetti', { quantity })] };
  };

  test('A quantity of the user is recalculated', async () => {
    await openFiche([withSpaghetti('250 g')]);
    expect(rows()[0]).toBe('250 g spaghetti');

    await press(more());
    await press(more());

    expect(value()).toBe('4 personnes');
    expect(template().getByText('500 g')).toBeVisible();
  });

  test('A quantity that is not read keeps its text', async () => {
    // « poignée » is counted (`quantity.ts`), whoever wrote it: « pincée » is not.
    await openFiche([withSpaghetti('une belle pincée')]);

    await press(more());

    expect(rows()[0]).toBe("une belle pincée spaghettiQuantité d'origine, non recalculée");
  });

  test('a step cites the ingredient of the user', async () => {
    const written = item({ steps: ['Cuire 200 g de linguine.'] });
    const passages = [aPassage(written, SPAGHETTI, 'linguine', { quantity: '200 g' })];
    await openFiche([{ ...written, passages }]);

    await press(more());

    expect(fiche()).toContain('Cuire 300 g de linguine.');
  });

  test('A change of the user keeps the portions and the ticks', async () => {
    const written = item();
    const app = await openFiche([written]);
    await press(more());
    await press(template().getByRole('checkbox', { name: /spaghetti/ }));
    await press(template().getByRole('checkbox', { name: /poivre/ }));

    const lemon = { path: 'ingredients/1', text: 'citron non traité', quantity: '1' };
    await changePassages(
      app,
      written,
      aPassage(written, SPAGHETTI, 'linguine', { quantity: '250 g' }),
      aPassage(written, SPAGHETTI, 'basilic', { change: 'added' }),
      aPassage(written, lemon, null, { change: 'removed' }),
    );

    expect(value()).toBe('3 personnes');
    const ticks = template().getAllByRole('checkbox');
    expect(ticks.map((row) => [row.props.accessibilityState.checked, plain(textOf(row))])).toEqual([
      [true, '375 g linguine'],
      [false, 'basilicQuantité non précisée'],
      [false, '60 g parmesan râpé'],
      [true, 'poivre (au goût)Quantité non précisée'],
    ]);
  });
});

describe('The quantities cited in the steps follow the portions', () => {
  test('A step follows the portions', async () => {
    await openFiche([
      item({
        servings: '4 personnes',
        ingredients: [ingredient('40 cl', 'lait de coco')],
        steps: ['Verser 40 cl de lait de coco. Laisser mijoter 15 minutes à 180 °C.'],
      }),
    ]);

    await press(more());
    await press(more());

    expect(fiche()).toContain('Verser 60 cl de lait de coco. Laisser mijoter 15 minutes à 180 °C.');
    expect(
      template().getByText('En couleur : recalculé. Le reste est écrit pour 4 personnes.'),
    ).toBeVisible();
    const amounts = template().getAllByText('60 cl');
    expect(amounts).toHaveLength(2);
    for (const amount of amounts) {
      expect(styleOf(amount)).toMatchObject({ color: colors.accent, fontWeight: '600' });
    }
  });

  test('What is not an amount of an ingredient stays as written', async () => {
    const steps = [
      'Former des boulettes de 30 g de bœuf.',
      'Compter 20 g de farine par personne.',
      "Couper en 2 l'oignon.",
      "Frotter avec une gousse d'ail.",
      'Beurrer un plat de 24 cm.',
    ];
    await openFiche([
      item({
        ingredients: ['bœuf', 'farine', 'oignon', 'ail'].map((name) => ingredient('2', name)),
        steps,
      }),
    ]);

    await press(more());

    expect(rows()[0]).toBe('3 bœuf');
    for (const step of steps) {
      expect(template().getByText(step)).toBeVisible();
    }
  });

  test('A sentence that gives a rate stays as written', async () => {
    const steps = [
      'Cuire 20 minutes pour 500 g de rôti.',
      'Par assiette, compter 2 œufs.',
      'Dans chaque bol, verser env. 10 cl de lait.',
      'Compter 100 g de riz/pers.',
      'Pour 4 personnes, compter 400 g de riz.',
      '10 g de sel au litre',
    ];
    await openFiche([
      item({
        servings: null,
        ingredients: ['rôti', 'œufs', 'lait', 'riz', 'sel'].map((name) => ingredient(null, name)),
        steps,
      }),
    ]);

    await press(more());

    for (const step of steps) {
      expect(template().getByText(step)).toBeVisible();
    }
  });

  test('A container is an amount only with what it holds', async () => {
    await openFiche([
      item({
        servings: null,
        ingredients: [ingredient('2', 'feuilles de brick')],
        steps: ['Beurrer 2 feuilles de brick.', 'Beurrer 2 feuilles de papier cuisson.'],
      }),
    ]);

    await press(more());

    expect(template().getByText('Beurrer 4 feuilles de brick.')).toBeVisible();
    expect(template().getByText('Beurrer 2 feuilles de papier cuisson.')).toBeVisible();
  });

  test('A recalculated quantity of a step is told without its colour', async () => {
    const steps = ['Ajouter 200 g de farine', 'Servir.'];
    await openFiche([
      item({ servings: null, ingredients: [ingredient('200 g', 'farine')], steps }),
    ]);

    await press(more());

    expect(template().getByLabelText('Ajouter 400 g (recalculé) de farine')).toBeVisible();
    expect(template().queryByLabelText('Servir.')).toBeNull();
  });

  test('A step written in bold follows too', async () => {
    await openFiche([
      item({
        servings: null,
        ingredients: [ingredient('200 g', 'farine')],
        steps: ['Ajouter **200 g** de farine'],
      }),
    ]);

    await press(more());

    expect(fiche()).toContain('Ajouter 400 g de farine');
    expect(fiche()).not.toContain('*');
  });
});

describe('Pas à pas shares the portions of the fiche', () => {
  test('The portions are changed in Pas à pas', async () => {
    await openFiche([item({ steps: ['Cuire 200 g de spaghetti.', 'Servir.'] })]);
    await openCooking();
    expect(value(cooking())).toBe('2 personnes');

    await press(more(cooking()));
    expect(value(cooking())).toBe('3 personnes');
    expect(rows(cooking())[0]).toBe('300 g spaghetti');
    await press(cooking().getByRole('button', { name: 'Suivante' }));
    expect(cooking().getByText('Pour 3 personnes')).toBeVisible();
    expect(
      cooking().getByText('En couleur : recalculé. Le reste est écrit pour 2 personnes.'),
    ).toBeVisible();
    expect(cooking().getByText('Cuire 300 g de spaghetti.')).toBeVisible();
    await press(cooking().getByRole('button', { name: 'Fermer' }));

    expect(value()).toBe('3 personnes');
    expect(rows()[0]).toBe('300 g spaghetti');
  });

  test('A step says by how much the quantities are multiplied, and nothing as written', async () => {
    await openFiche([item({ servings: null })]);
    await openCooking();
    await press(cooking().getByRole('button', { name: 'Suivante' }));
    expect(cooking().queryByText(/^Pour|^Quantités|^En couleur/)).toBeNull();

    await press(cooking().getByRole('button', { name: 'Précédente' }));
    await press(more(cooking()));
    await press(cooking().getByRole('button', { name: 'Suivante' }));

    expect(cooking().getByText('Quantités × 2')).toBeVisible();
  });
});

describe('The portions last while the fiche is open', () => {
  test('The portions are forgotten when the fiche is left', async () => {
    const app = await openFiche([item()]);
    await settle();
    const sent = app.writes.requests.length;
    await press(more());
    expect(value()).toBe('3 personnes');

    await goBack();
    await press(inTab('library').getByRole('button', { name: /^Une recette/ }));

    expect(value()).toBe('2 personnes');
    expect(rows()).toEqual(AS_WRITTEN);
    await settle();
    expect(app.writes.requests.length).toBe(sent);
  });

  test('A reanalysis starts from the new recipe', async () => {
    const before = item();
    const app = await openFiche([before]);
    await press(more());
    const other = { ...recipeExample(), servings: '4 personnes' };

    await app.syncs({
      items: [{ ...before, fiche: other, analyzed_at: '2026-12-03T03:00:00Z' }],
    });

    expect(value()).toBe('4 personnes');
    expect(rows()).toEqual(AS_WRITTEN);
    expect(fiche()).not.toContain("Recette d'origine");
  });

  test('Ticks are kept when the portions change', async () => {
    await openFiche([item()]);
    await press(template().getAllByRole('checkbox')[0]!);

    await press(more());

    expect(template().getAllByRole('checkbox')[0]).toBeChecked();
    // A ticked quantity is struck through, not in accent.
    expect(styleOf(template().getByText('300 g'))).toMatchObject({
      color: colors.textMuted,
      textDecorationLine: 'line-through',
    });
  });
});
