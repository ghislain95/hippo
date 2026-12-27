// « Pas à pas » on the app's real routes (RG-150, fiche-step-by-step): a tutorial one step at a time,
// what a step of a recipe recalls, and the mode opened again where it was left. A recipe one step at a
// time is in `templates.test.tsx`, its portions in `recipePortions.test.tsx`, the pager in
// `StepMode.test.tsx`.
import { screen, within } from 'expo-router/testing-library';

import {
  anAnalysedItem,
  openFiche,
  plain,
  recipeExample,
  turnPage,
  tutorialFiche,
} from '@/features/fiche/__fixtures__/fiche';
import { plainSpaces } from '@/features/fiche/texts';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import {
  clipboardTexts,
  goBack,
  inTab,
  keepAwakeCalls,
  layOutFiche,
  press,
  screenText,
  settle,
  styleOf,
  textOf,
} from '@/testing/renderApp';
import { themeFor } from '@/ui/theme/theme';

type Recipe = ReturnType<typeof recipeExample>;

const { colors, textSizes } = themeFor('light');
const TITLE = 'Un exemple';
const recipe = (fiche: Partial<Recipe> = {}) =>
  anAnalysedItem({ ...recipeExample(), ...fiche }, { title: TITLE });
const tutorial = (fiche: object = {}) =>
  anAnalysedItem({ ...tutorialFiche(), ...fiche }, { title: TITLE });
const ingredient = (quantity: string | null, name: string, group: string | null = null) => ({
  name,
  quantity,
  group,
  note: null,
});

const template = () => within(screen.getByTestId('fiche-template'));
const mode = () => within(screen.getByTestId('step-mode'));
const isClosed = () => screen.queryByTestId('step-mode') === null;
/** What the page shown says, without those beside it. */
const pageText = () =>
  plainSpaces(
    screenText(
      screen
        .getAllByTestId('step-page')
        .find(({ props }) => props.accessibilityElementsHidden === false)!,
    ),
  );
/** The title of the page shown: the first one of the mode. */
const title = () => textOf(mode().getAllByRole('header')[0]!);
const pressIn = (name: string) =>
  name === 'Suivante' || name === 'Précédente'
    ? turnPage(name)
    : press(mode().getByRole('button', { name }));
/** The buttons of the fiche that open the mode: at its top, then beside « Étapes ». */
const buttons = () =>
  template()
    .getAllByText(/^(?:Pas à pas|Reprendre à l'étape \d+)$/)
    .map((text) => textOf(text));
const open = () => press(template().getAllByText(/^(?:Pas à pas|Reprendre à l'étape \d+)$/)[0]!);

/** Turns the pages to the last one and gives the title of each. */
async function readToTheEnd(): Promise<string[]> {
  const titles = [title()];
  while (mode().queryByRole('button', { name: 'Suivante' }) !== null) {
    await pressIn('Suivante');
    titles.push(title());
  }
  return titles;
}

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

describe('Pas à pas shows a tutorial one step at a time', () => {
  test('Pas à pas walks through a tutorial', async () => {
    const fiche = tutorialFiche();
    await openFiche([tutorial()]);

    await open();

    expect(title()).toBe('Prérequis');
    for (const text of fiche.prerequisites) {
      expect(mode().getByText(plain(text))).toBeVisible();
    }
    expect(mode().queryByRole('button', { name: 'Précédente' })).toBeNull();
    for (const [index, step] of fiche.steps.entries()) {
      await pressIn('Suivante');
      expect(title()).toBe(`Étape ${index + 1} sur 2`);
      expect(mode().getByRole('header', { name: step.title })).toBeVisible();
      expect(styleOf(mode().getByText(plain(step.body))).fontSize).toBe(textSizes.subheading);
      for (const block of step.code ?? []) {
        expect(pageText()).toContain(plainSpaces(block.code));
      }
      expect(mode().getByText("L'écran reste allumé")).toBeVisible();
    }
    await pressIn('Suivante');
    expect(title()).toBe('Résultat attendu');
    expect(mode().getByText(plain(fiche.expected_result!))).toBeVisible();
    expect(mode().getByRole('header', { name: 'Dépannage' })).toBeVisible();
    for (const text of fiche.troubleshooting) {
      expect(mode().getByText(plain(text))).toBeVisible();
    }
    const shown = pageText();
    expect(shown.indexOf('Dépannage')).toBeGreaterThan(shown.indexOf('Le conteneur passe'));
    expect(mode().queryByRole('button', { name: 'Suivante' })).toBeNull();

    await pressIn('Terminé');

    expect(isClosed()).toBe(true);
    expect(template().getByRole('header', { name: 'Prérequis' })).toBeVisible();
  });

  test('A tutorial with its steps alone has only their pages', async () => {
    await openFiche([tutorial({ prerequisites: [], expected_result: null, troubleshooting: [] })]);

    await open();

    expect(mode().queryByRole('button', { name: 'Précédente' })).toBeNull();
    expect(await readToTheEnd()).toEqual(['Étape 1 sur 2', 'Étape 2 sur 2']);
    expect(mode().getByRole('button', { name: 'Terminé' })).toBeVisible();
  });

  test('The code of a step is copied exactly', async () => {
    const code = tutorialFiche().steps[0]!.code![0]!.code;
    await openFiche([tutorial()]);
    await open();
    await pressIn('Suivante');

    await pressIn('Copier le code');

    expect(clipboardTexts()).toEqual([code]);
  });

  test('The free sections of a tutorial are not in Pas à pas', async () => {
    const extra_sections = [{ heading: 'Compatibilité', body: 'Un texte fictif.' }];
    await openFiche([tutorial({ extra_sections })]);
    expect(template().getByRole('header', { name: 'Compatibilité' })).toBeVisible();

    await open();
    const titles = [title()];
    expect(pageText()).not.toContain('Compatibilité');
    while (mode().queryByRole('button', { name: 'Suivante' }) !== null) {
      await pressIn('Suivante');
      titles.push(title());
      expect(pageText()).not.toMatch(/Compatibilité|Un texte fictif/);
    }

    expect(titles).toEqual(['Prérequis', 'Étape 1 sur 2', 'Étape 2 sur 2', 'Résultat attendu']);
  });

  test('A tutorial without step has no Pas à pas', async () => {
    await openFiche([tutorial({ steps: [] })]);

    expect(template().getByRole('header', { name: 'Prérequis' })).toBeVisible();
    expect(screen.queryAllByText('Pas à pas')).toEqual([]);
  });
});

describe('A step of a recipe recalls the quantities of what it names', () => {
  const STEP = 'Mélanger la farine et les œufs.';
  const pancakes = {
    servings: '4 personnes',
    ingredients: [ingredient('200 g', 'farine'), ingredient('3', 'œufs'), ingredient(null, 'sel')],
    steps: [STEP],
  };

  /** Opens the mode on the first step. */
  async function openStep(fiche: Partial<Recipe>): Promise<void> {
    await openFiche([recipe(fiche)]);
    await open();
    await pressIn('Suivante');
    expect(title()).toMatch(/^Étape 1 sur/);
  }

  test('A step recalls the quantities it needs', async () => {
    await openStep(pancakes);

    expect(pageText()).toBe(
      [
        'Pour 4 personnes',
        'Étape 1',
        STEP,
        'Dans cette étape',
        'Quantités pour toute la recette',
        '200 g farine',
        '200 g',
        '3 œufs',
        '3',
        // jest draws at an accessibility text size, where it is at the end of the page.
        "L'écran reste allumé",
      ].join('\n'),
    );
  });

  test('The quantities follow the portions', async () => {
    await openFiche([recipe(pancakes)]);
    await open();
    for (let portions = 4; portions < 8; portions += 1) {
      await pressIn('Plus de portions');
    }
    await pressIn('Suivante');

    expect(pageText()).toContain(STEP);
    for (const [amount, name] of [
      ['400 g', 'farine'],
      ['6', 'œufs'],
    ]) {
      expect(styleOf(mode().getByText(amount!))).toMatchObject({
        color: colors.accent,
        fontWeight: '600',
      });
      expect(mode().getByLabelText(`${amount} (recalculé) ${name}`)).toBeVisible();
    }
  });

  test('A quantity that is not recalculated says so', async () => {
    await openFiche([
      recipe({
        ...pancakes,
        ingredients: [ingredient('un peu', 'farine')],
        steps: ['Ajouter la farine.'],
      }),
    ]);
    await open();
    await pressIn('Plus de portions');
    await pressIn('Suivante');

    expect(styleOf(mode().getByText('un peu')).color).toBe(colors.text);
    expect(mode().getByText("Quantité d'origine, non recalculée")).toBeVisible();
    expect(mode().queryByLabelText(/recalculé\)/)).toBeNull();
  });

  test('A doubt recalls nothing', async () => {
    await openStep({
      ingredients: [
        ingredient('100 g', 'beurre', 'Pâte'),
        ingredient('50 g', 'beurre', 'Garniture'),
      ],
      steps: ['Ajouter le beurre.'],
    });

    expect(pageText()).toContain('Ajouter le beurre.');
    expect(pageText()).not.toMatch(/Dans cette étape|Quantités|100 g|50 g/);
  });

  test('The longest name wins', async () => {
    await openStep({
      ingredients: [ingredient('100 g', 'sucre'), ingredient('20 g', 'sucre glace')],
      steps: ['Saupoudrer de **sucre glace**.'],
    });

    expect(pageText()).toContain('20 g sucre glace');
    expect(pageText()).not.toContain('100 g');
  });
});

describe('A name written half in bold is one name', () => {
  test('« sucre **glace** » recalls the icing sugar, not the sugar', async () => {
    await openFiche([
      recipe({
        ingredients: [ingredient('100 g', 'sucre'), ingredient('20 g', 'sucre glace')],
        steps: ['Saupoudrer de sucre **glace**.'],
      }),
    ]);
    await open();
    await pressIn('Suivante');

    expect(pageText()).toContain('20 g sucre glace');
    expect(pageText()).not.toContain('100 g');
  });
});

describe('Pas à pas opens again where it was left', () => {
  const RESUME = "Reprendre à l'étape 2";

  test('Pas à pas opens again at the step left', async () => {
    await openFiche([recipe()]);
    await press(template().getByRole('checkbox', { name: '200 g spaghetti' }));
    await open();
    await pressIn('Plus de portions');
    await pressIn('Suivante');
    await pressIn('Suivante');
    await pressIn('Fermer');
    expect(buttons()).toEqual([RESUME, RESUME]);

    await press(template().getAllByRole('button', { name: RESUME })[0]!);

    expect(title()).toBe('Étape 2 sur 3');
    expect(mode().getByText('Pour 3 personnes')).toBeVisible();
    await pressIn('Précédente');
    await pressIn('Précédente');
    expect(mode().getByText('3 personnes')).toBeVisible();
    expect(mode().getByRole('checkbox', { name: /spaghetti/ })).toBeChecked();
  });

  test('Left before the first step, it still reads « Pas à pas »', async () => {
    await openFiche([tutorial()]);
    await open();
    await pressIn('Suivante');
    await pressIn('Précédente');
    expect(title()).toBe('Prérequis');
    await pressIn('Fermer');

    expect(buttons()).toEqual(['Pas à pas', 'Pas à pas']);
  });

  test('A tutorial that starts on its first step reads « Pas à pas » until it is opened', async () => {
    await openFiche([tutorial({ prerequisites: [] })]);
    expect(buttons()).toEqual(['Pas à pas', 'Pas à pas']);

    await open();
    expect(title()).toBe('Étape 1 sur 2');
    await pressIn('Fermer');
    expect(buttons()).toEqual(["Reprendre à l'étape 1", "Reprendre à l'étape 1"]);

    await open();
    await readToTheEnd();
    await pressIn('Terminé');
    expect(buttons()).toEqual(['Pas à pas', 'Pas à pas']);
  });

  test('Left after the last step, it opens again there', async () => {
    await openFiche([tutorial()]);
    await open();
    await readToTheEnd();
    await pressIn('Fermer');
    expect(buttons()).toEqual([RESUME, RESUME]);

    await open();

    expect(title()).toBe('Résultat attendu');
  });

  test.each([
    ['recipe', recipe(), 'Ingrédients'],
    ['tutorial', tutorial(), 'Prérequis'],
  ])('Terminé starts again from the beginning (%s)', async (_name, item, first) => {
    await openFiche([item]);
    await open();
    await readToTheEnd();
    await pressIn('Terminé');
    expect(buttons()).toEqual(['Pas à pas', 'Pas à pas']);

    await open();

    expect(title()).toBe(first);
  });

  test('Leaving the fiche forgets the step', async () => {
    const app = await openFiche([recipe()]);
    await settle();
    const sent = app.writes.requests.length;
    await open();
    await pressIn('Suivante');
    await pressIn('Suivante');
    await pressIn('Fermer');
    expect(buttons()).toEqual([RESUME, RESUME]);

    await goBack();
    await press(inTab('library').getByRole('button', { name: new RegExp(`^${TITLE}`) }));

    expect(buttons()).toEqual(['Pas à pas', 'Pas à pas']);
    await settle();
    expect(app.writes.requests.length).toBe(sent);
  });

  test('Another recipe forgets the step', async () => {
    const before = recipe();
    const app = await openFiche([before]);
    await press(template().getByRole('checkbox', { name: '200 g spaghetti' }));
    await open();
    await readToTheEnd();
    await pressIn('Fermer');
    expect(buttons()).toEqual(["Reprendre à l'étape 3", "Reprendre à l'étape 3"]);

    const steps = ['Un nouveau texte fictif.', 'Un autre.', 'Un troisième.'];
    await app.syncs({
      items: [
        {
          ...before,
          fiche: { ...recipeExample(), steps },
          analyzed_at: '2026-12-03T03:00:00Z',
        },
      ],
    });

    expect(buttons()).toEqual(['Pas à pas', 'Pas à pas']);
    // The ingredients are the same: so are their ticks.
    expect(template().getByRole('checkbox', { name: '200 g spaghetti' })).toBeChecked();
    await open();
    expect(title()).toBe('Ingrédients');
  });

  test('An analysis while Pas à pas is open keeps the page shown, and the screen sleeps once closed', async () => {
    const before = recipe();
    const app = await openFiche([before]);
    await open();
    await pressIn('Suivante');
    await pressIn('Suivante');
    expect(title()).toBe('Étape 2 sur 3');

    const steps = ['Un nouveau texte fictif.', 'Un autre.', 'Un troisième.'];
    await app.syncs({
      items: [
        {
          ...before,
          fiche: { ...recipeExample(), steps },
          analyzed_at: '2026-12-03T03:00:00Z',
        },
      ],
    });
    expect(title()).toBe('Étape 2 sur 3');
    expect(pageText()).toContain('Un autre.');
    await pressIn('Fermer');

    expect(isClosed()).toBe(true);
    expect(buttons()).toEqual([RESUME, RESUME]);
    expect(keepAwakeCalls()).toEqual([
      { call: 'activate', tag: 'hippo-cooking' },
      { call: 'deactivate', tag: 'hippo-cooking' },
    ]);
    await open();
    expect(title()).toBe('Étape 2 sur 3');
  });

  test('Another tutorial forgets the step', async () => {
    const before = tutorial();
    const app = await openFiche([before]);
    await open();
    await pressIn('Suivante');
    await pressIn('Fermer');

    // Without prerequisite, the pages are no longer those the place was counted in.
    await app.syncs({
      items: [
        {
          ...before,
          fiche: { ...tutorialFiche(), prerequisites: [] },
          analyzed_at: '2026-12-03T03:00:00Z',
        },
      ],
    });

    expect(buttons()).toEqual(['Pas à pas', 'Pas à pas']);
  });

  test('Going through the steps does not read the fiche', async () => {
    const item = {
      ...tutorial(),
      read_status: 'in_progress' as const,
      read_progress: 0.1,
      read_progress_at: '2026-12-01T08:00:00Z',
    };
    const app = await openFiche([item]);
    await layOutFiche({ templateBottom: 3_000 });
    await settle();

    await open();
    await readToTheEnd();
    await pressIn('Terminé');
    await settle(10_000);
    await goBack();
    await settle();

    expect(app.writes.requests).toEqual([]);
    expect(
      inTab('library').getByRole('button', { name: new RegExp(`^${TITLE}`) }).props
        .accessibilityLabel,
    ).toMatch(/lu, laissé à 10 %$/);
  });
});
