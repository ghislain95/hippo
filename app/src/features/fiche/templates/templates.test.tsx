// The templates of the fiche, one render test each on the example of its type (app/CLAUDE.md), and
// their fallback, on the app's real routes (item-fiche design D10, D17).
import { fireEvent, getDefaultNormalizer, screen, within } from 'expo-router/testing-library';
import { Dimensions, Linking } from 'react-native';

import type { components } from '@/api/schema.gen';
import {
  anAnalysedItem,
  ficheLines,
  genericExample,
  noteExample,
  openFiche,
  placeExample,
  plain,
  recipeExample,
  resourceExample,
  techArticleFiche,
  tipExample,
  turnPage,
  tutorialFiche,
} from '@/features/fiche/__fixtures__/fiche';
import { NO_BREAK_SPACE } from '@/features/fiche/texts';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import {
  clipboardTexts,
  goBack,
  inTab,
  keepAwakeCalls,
  layOutFiche,
  press,
  screenText,
  scrollCommands,
  scrollFiche,
  settle,
  styleOf,
  textOf,
} from '@/testing/renderApp';
import { contrast } from '@/ui/colour';
import { themeFor } from '@/ui/theme/theme';

/** Compares a text as stored: spaces, tabs and line breaks kept. */
const verbatim = { normalizer: getDefaultNormalizer({ trim: false, collapseWhitespace: false }) };

const template = () => screen.getByTestId('fiche-template');
const templateText = () => screenText(template());

/** Every text of the fiche is in the screen's text. */
function expectWhole(fiche: unknown): void {
  const shown = templateText();
  for (const line of ficheLines(fiche)) {
    expect(shown).toContain(line);
  }
}

/** Every string and number of the fiche, in the fiche's order, the template's name left out. */
function expectInFicheOrder(fiche: unknown): void {
  const expected: string[] = [];
  const walk = (value: unknown, root: boolean): void => {
    if (typeof value === 'string' || typeof value === 'number') {
      expected.push(plain(String(value)));
    } else if (Array.isArray(value)) {
      value.forEach((element) => walk(element, false));
    } else if (value !== null && typeof value === 'object') {
      Object.entries(value).forEach(([key, member]) => {
        if (!(root && key === 'template')) {
          walk(member, false);
        }
      });
    }
  };
  walk(fiche, true);
  expectInOrder(expected);
}

/** Each text is in the template's text, after the one before it. */
function expectInOrder(texts: readonly string[]): void {
  const shown = templateText();
  let from = 0;
  for (const text of texts) {
    const at = shown.indexOf(text, from);
    expect([text, at]).not.toEqual([text, -1]);
    from = at + text.length;
  }
}

/** The headings of the template, in order. */
const headers = () =>
  within(template())
    .getAllByRole('header')
    .map((header) => textOf(header));

/** The rows of the ingredients, as read: quantity, name and note. */
const ingredientRows = () =>
  within(template())
    .getAllByRole('checkbox')
    .map((row) => textOf(row));

/** The rows of the `recipe` example. */
const RECIPE_ROWS = [
  '200 g spaghetti',
  '1 citron non traité (zeste et jus)',
  '40 g parmesan râpé',
  'poivre (au goût)',
];

const cooking = () => within(screen.getByTestId('step-mode'));

async function openCooking(): Promise<void> {
  await press(within(template()).getByRole('button', { name: 'Suivre la recette pas à pas' }));
}

beforeEach(() => {
  // React Native's jest setup replaces Linking by functions that keep their calls between tests.
  jest.mocked(Linking.openURL).mockReset();
});

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

describe('The tech_article template shows every part of its fiche', () => {
  test('A tech_article fiche is shown whole', async () => {
    const fiche = techArticleFiche();
    await openFiche([anAnalysedItem(fiche, { title: 'Spring Boot 3.2' })]);

    expectWhole(fiche);
    expect(screen.getAllByTestId('fiche-version').map((badge) => screenText(badge))).toEqual([
      'Spring Boot 3.2',
      'Java 21',
    ]);
    const [block] = screen.getAllByTestId('code-block');
    expect(within(block!).getByText('spring.threads.virtual.enabled=true', verbatim)).toBeVisible();
    for (const heading of ['TL;DR', 'Ce qui change', 'Pièges', 'Liens']) {
      expect(within(template()).getByRole('header', { name: heading })).toBeVisible();
    }
  });

  test('An empty list of a tech_article has no heading', async () => {
    await openFiche([anAnalysedItem({ ...techArticleFiche(), pitfalls: [], links: [] })]);

    expect(within(template()).getByText('Ce qui change')).toBeVisible();
    expect(screen.queryByText('Pièges')).toBeNull();
    expect(screen.queryByText('Liens')).toBeNull();
  });
});

describe('The warnings of a tip and the pitfalls of an article stand out', () => {
  test.each(['light', 'dark'] as const)(
    'each warning is in a box seen on the page, its text readable, in %s',
    async (scheme) => {
      const { background, text } = themeFor(scheme).colors;
      for (const [fiche, count] of [
        [tipExample(), tipExample().warnings.length],
        [techArticleFiche(), techArticleFiche().pitfalls.length],
      ] as const) {
        await openFiche([anAnalysedItem(fiche)], { themeChoice: scheme });

        const boxes = screen.getAllByTestId('fiche-warning');
        expect(boxes).toHaveLength(count);
        for (const box of boxes) {
          const { backgroundColor, borderColor, borderWidth } = styleOf(box);
          expect(Number(borderWidth)).toBeGreaterThan(0);
          expect(contrast(String(borderColor), background)).toBeGreaterThanOrEqual(1.5);
          expect(contrast(text, String(backgroundColor))).toBeGreaterThanOrEqual(4.5);
        }
      }
    },
  );
});

describe('The tutorial template shows every part of its fiche', () => {
  test('A tutorial fiche is shown whole', async () => {
    const fiche = tutorialFiche();
    await openFiche([anAnalysedItem(fiche, { title: 'Healthcheck' })]);

    expectWhole(fiche);
    expect(screen.getAllByTestId('fiche-step-number').map((n) => textOf(n))).toEqual(['1', '2']);
    const [block] = screen.getAllByTestId('code-block');
    expect(within(block!).getByText(fiche.steps[0]!.code![0]!.code, verbatim)).toBeVisible();
    for (const heading of ['Objectif', 'Prérequis', 'Étapes', 'Résultat attendu', 'Dépannage']) {
      expect(within(template()).getByRole('header', { name: heading })).toBeVisible();
    }
  });

  test('A tutorial without expected result has no such heading', async () => {
    await openFiche([anAnalysedItem({ ...tutorialFiche(), expected_result: null })]);

    expect(within(template()).getByText('Objectif')).toBeVisible();
    expect(screen.queryByText('Résultat attendu')).toBeNull();
  });
});

describe('The generic template shows every part of its fiche', () => {
  test('A generic fiche is shown whole', async () => {
    const fiche = genericExample();
    await openFiche([anAnalysedItem(fiche, { title: 'Conférence Go' })]);

    expectWhole(fiche);
    const shown = templateText();
    const places = [plain(fiche.summary), 'Points clés', 'Programme'].map((t) => shown.indexOf(t));
    expect(places).not.toContain(-1);
    expect(places).toEqual([...places].sort((a, b) => a - b));
  });
});

describe('A fiche without its own template falls back without hiding anything', () => {
  test('A fiche of a template the app does not know is shown by the fallback', async () => {
    const event = {
      template: 'event',
      what: 'Atelier de **cuisine** fictif.',
      seats: 40,
      agenda: ['Accueil', 'Atelier', 'Dégustation'],
    };
    await openFiche([anAnalysedItem(event, { title: 'Atelier' })]);

    expectInFicheOrder(event);
    expect(templateText()).not.toContain('event');
  });

  test('A fiche the app cannot read is shown by the fallback', async () => {
    const broken = { ...techArticleFiche(), details: 'Un texte au lieu d’une liste de sections.' };
    await openFiche([anAnalysedItem(broken)]);

    expectWhole(broken);
    expect(screen.queryByText(/erreur/i)).toBeNull();
  });

  test('A recipe the app cannot read is shown by the fallback', async () => {
    const broken = {
      ...recipeExample(),
      ingredients: '200 g de spaghetti, 1 citron, 40 g de parmesan',
    };
    await openFiche([anAnalysedItem(broken, { title: 'Pâtes au citron' })]);

    expectInFicheOrder(broken);
    expect(screen.queryAllByRole('checkbox')).toEqual([]);
    expect(screen.queryByRole('button', { name: 'Suivre la recette pas à pas' })).toBeNull();
  });
});

describe('The tip template shows every part of its fiche', () => {
  test('A tip fiche is shown whole', async () => {
    const fiche = tipExample();
    await openFiche([anAnalysedItem(fiche, { title: 'Détartrer' })]);

    expectWhole(fiche);
    expectInOrder([
      'Astuce',
      plain(fiche.tip),
      'Précautions',
      ...fiche.warnings,
      'Matériel',
      ...fiche.materials,
      'Étapes',
      ...fiche.steps.map(plain),
    ]);
    for (const heading of ['Astuce', 'Étapes', 'Matériel', 'Précautions']) {
      expect(within(template()).getByRole('header', { name: heading })).toBeVisible();
    }
    expect(screen.getAllByTestId('fiche-step-number').map((n) => textOf(n))).toEqual([
      '1',
      '2',
      '3',
    ]);
  });

  test('A tip in one sentence has only its tip', async () => {
    const fiche = { ...tipExample(), steps: [], materials: [], warnings: [] };
    await openFiche([anAnalysedItem(fiche, { title: 'Détartrer' })]);

    expect(within(template()).getByRole('header', { name: 'Astuce' })).toBeVisible();
    expect(within(template()).getByText(plain(fiche.tip))).toBeVisible();
    for (const heading of ['Étapes', 'Matériel', 'Précautions']) {
      expect(within(template()).queryByText(heading)).toBeNull();
    }
  });
});

describe('The recipe template shows every part of its fiche', () => {
  test('A recipe fiche is shown whole', async () => {
    const fiche = recipeExample();
    await openFiche([anAnalysedItem(fiche, { title: 'Pâtes au citron' })]);

    expectWhole(fiche);
    expectInOrder([
      'Portions',
      '2 personnes',
      'Préparation',
      `5${NO_BREAK_SPACE}min`,
      'Cuisson',
      `10${NO_BREAK_SPACE}min`,
      'Ingrédients',
      'Étapes',
      ...fiche.steps,
      'Conseils',
      ...fiche.tips,
    ]);
    expect(ingredientRows()).toEqual(RECIPE_ROWS);
    expect(screen.getAllByTestId('fiche-step-number').map((n) => textOf(n))).toEqual([
      '1',
      '2',
      '3',
    ]);
    for (const heading of ['Ingrédients', 'Étapes', 'Conseils']) {
      expect(within(template()).getByRole('header', { name: heading })).toBeVisible();
    }
  });

  test('Unknown times are left out', async () => {
    const fiche = {
      ...recipeExample(),
      servings: null,
      prep_minutes: null,
      cook_minutes: null,
      tips: [],
    };
    await openFiche([anAnalysedItem(fiche, { title: 'Pâtes au citron' })]);

    expect(within(template()).getByText('Ingrédients')).toBeVisible();
    for (const label of ['Portions', 'Préparation', 'Cuisson', 'Conseils']) {
      expect(within(template()).queryByText(label)).toBeNull();
    }
    expect(templateText()).not.toMatch(/min$/m);
    expect(within(template()).getByText('Portions non précisées')).toBeVisible();
  });
});

describe('The ingredients of a recipe are grouped as in its export', () => {
  test('Grouped ingredients are under their group', async () => {
    const fiche = {
      ...recipeExample(),
      ingredients: [
        { name: 'farine', quantity: '250 g', group: 'Pâte', note: null },
        { name: 'beurre', quantity: '125 g', group: 'Pâte', note: 'mou' },
        { name: 'pommes', quantity: '4', group: 'Garniture', note: null },
        { name: 'sel', quantity: null, group: null, note: 'une pincée' },
      ],
    };
    await openFiche([anAnalysedItem(fiche, { title: 'Tarte' })]);

    expectInOrder([
      'Ingrédients',
      'Pâte',
      '250 g farine',
      '125 g beurre (mou)',
      'Garniture',
      '4 pommes',
      'Autres ingrédients',
      'sel (une pincée)',
      'Étapes',
    ]);
    for (const group of ['Pâte', 'Garniture', 'Autres ingrédients']) {
      expect(within(template()).getByRole('header', { name: group })).toBeVisible();
    }
  });

  test('An empty or blank quantity or note is left out, as in the export', async () => {
    const fiche = {
      ...recipeExample(),
      ingredients: [
        { name: 'sel', quantity: '', group: null, note: '' },
        { name: 'poivre', quantity: '  ', group: null, note: ' ' },
        { name: 'huile', quantity: '1 c. à soupe', group: null, note: '' },
      ],
    };
    await openFiche([anAnalysedItem(fiche, { title: 'Pâtes au citron' })]);

    expect(ingredientRows()).toEqual(['sel', 'poivre', '1 c. à soupe huile']);
  });

  test('A recipe without group has no sub-heading', async () => {
    await openFiche([anAnalysedItem(recipeExample(), { title: 'Pâtes au citron' })]);

    expect(within(template()).queryByText('Autres ingrédients')).toBeNull();
    expect(headers()).toEqual(['Ingrédients', 'Étapes', 'Conseils', 'Accord vin']);
    expectInOrder(['Ingrédients', ...RECIPE_ROWS, 'Étapes']);
  });
});

describe('An ingredient is ticked while the fiche is open', () => {
  test('Pressing an ingredient ticks and unticks it', async () => {
    const app = await openFiche([anAnalysedItem(recipeExample(), { title: 'Pâtes au citron' })]);
    await settle();
    const sent = app.writes.requests.length;
    const spaghetti = () => within(template()).getByRole('checkbox', { name: '200 g spaghetti' });
    expect(spaghetti()).not.toBeChecked();

    const circle = () => within(spaghetti()).getByTestId('check-circle');
    await press(circle());
    expect(spaghetti()).toBeChecked();
    expect(styleOf(within(spaghetti()).getByText('spaghetti', { exact: false }))).toMatchObject({
      textDecorationLine: 'line-through',
    });
    expect(
      within(template()).getByRole('checkbox', { name: '40 g parmesan râpé' }),
    ).not.toBeChecked();

    await press(circle());
    expect(spaghetti()).not.toBeChecked();
    await settle();
    expect(app.writes.requests.length).toBe(sent);
  });

  test('Ticks are dropped when a sync brings other ingredients, and do not come back', async () => {
    const fiche = recipeExample();
    const item = anAnalysedItem(fiche, { title: 'Pâtes au citron' });
    const app = await openFiche([item]);
    await press(within(template()).getByRole('checkbox', { name: '200 g spaghetti' }));
    const other = {
      ...fiche,
      ingredients: [...fiche.ingredients, { name: 'sel', quantity: null, group: null, note: null }],
    };

    // A reanalysis brings another list, then the first one again.
    await app.syncs({ items: [{ ...item, fiche: other, analyzed_at: '2026-12-03T03:00:00Z' }] });
    expect(within(template()).getAllByRole('checkbox')).toHaveLength(5);
    expect(within(template()).getByRole('checkbox', { name: '200 g spaghetti' })).not.toBeChecked();
    await app.syncs({ items: [{ ...item, analyzed_at: '2026-12-04T03:00:00Z' }] });

    expect(within(template()).getAllByRole('checkbox')).toHaveLength(4);
    for (const checkbox of within(template()).getAllByRole('checkbox')) {
      expect(checkbox).not.toBeChecked();
    }
  });

  test('Ticks are forgotten when the fiche is left', async () => {
    await openFiche([anAnalysedItem(recipeExample(), { title: 'Pâtes au citron' })]);
    await press(within(template()).getByRole('checkbox', { name: '200 g spaghetti' }));
    expect(within(template()).getByRole('checkbox', { name: '200 g spaghetti' })).toBeChecked();

    await goBack();
    await press(inTab('library').getByRole('button', { name: /^Pâtes au citron/ }));

    expect(within(template()).getAllByRole('checkbox')).toHaveLength(4);
    for (const checkbox of within(template()).getAllByRole('checkbox')) {
      expect(checkbox).not.toBeChecked();
    }
  });
});

describe('Pas à pas shows a recipe one step at a time', () => {
  test('Pas à pas walks through the ingredients then each step', async () => {
    const fiche = recipeExample();
    await openFiche([anAnalysedItem(fiche, { title: 'Pâtes au citron' })]);

    await openCooking();
    expect(cooking().getByRole('header', { name: 'Ingrédients' })).toBeVisible();
    expect(
      cooking()
        .getAllByRole('checkbox')
        .map((row) => textOf(row)),
    ).toEqual(RECIPE_ROWS);
    expect(cooking().queryByRole('button', { name: 'Précédente' })).toBeNull();
    expect(cooking().getByText("L'écran reste allumé")).toBeVisible();

    for (const [index, step] of fiche.steps.entries()) {
      await turnPage('Suivante');
      expect(cooking().getByRole('header', { name: `Étape ${index + 1} sur 3` })).toBeVisible();
      expect(cooking().getByText(step)).toBeVisible();
      // The other pages are off screen, and VoiceOver does not read them.
      for (const other of fiche.steps.filter((_, at) => at !== index)) {
        expect(cooking().queryByText(other)).toBeNull();
      }
      expect(cooking().queryAllByRole('checkbox')).toEqual([]);
    }
    expect(cooking().queryByRole('button', { name: 'Suivante' })).toBeNull();

    await press(cooking().getByRole('button', { name: 'Terminé' }));

    expect(screen.queryByTestId('step-mode')).toBeNull();
    expect(within(template()).getByRole('header', { name: 'Ingrédients' })).toBeVisible();
    // « Terminé » lets the screen sleep again, as « Fermer » does.
    expect(keepAwakeCalls()).toEqual([
      { call: 'activate', tag: 'hippo-cooking' },
      { call: 'deactivate', tag: 'hippo-cooking' },
    ]);
  });

  test('Ticks are shared between the fiche and Pas à pas', async () => {
    await openFiche([anAnalysedItem(recipeExample(), { title: 'Pâtes au citron' })]);
    await press(within(template()).getByRole('checkbox', { name: '200 g spaghetti' }));

    await openCooking();
    expect(cooking().getByRole('checkbox', { name: '200 g spaghetti' })).toBeChecked();
    await press(cooking().getByRole('checkbox', { name: '40 g parmesan râpé' }));
    expect(cooking().getByRole('checkbox', { name: '40 g parmesan râpé' })).toBeChecked();
    await press(cooking().getByRole('button', { name: 'Fermer' }));

    expect(screen.queryByTestId('step-mode')).toBeNull();
    expect(within(template()).getByRole('checkbox', { name: '200 g spaghetti' })).toBeChecked();
    expect(within(template()).getByRole('checkbox', { name: '40 g parmesan râpé' })).toBeChecked();
    expect(
      within(template()).getByRole('checkbox', { name: '1 citron non traité (zeste et jus)' }),
    ).not.toBeChecked();
  });

  test('Précédente goes back a page', async () => {
    await openFiche([anAnalysedItem(recipeExample(), { title: 'Pâtes au citron' })]);
    await openCooking();
    const { width } = Dimensions.get('window');
    scrollCommands();

    // A swipe to the third page: « Étape 2 sur 3 ».
    await fireEvent(cooking().getByTestId('step-pages'), 'momentumScrollEnd', {
      nativeEvent: { contentOffset: { x: 2 * width, y: 0 } },
    });
    expect(cooking().getByRole('header', { name: 'Étape 2 sur 3' })).toBeVisible();

    await press(cooking().getByRole('button', { name: 'Précédente' }));

    expect(cooking().getByRole('header', { name: 'Étape 1 sur 3' })).toBeVisible();
    expect(scrollCommands()).toEqual([{ x: width, animated: true }]);
  });
});

describe('The screen stays awake while Pas à pas is open', () => {
  test.each([
    ['recipe', recipeExample()],
    ['tutorial', tutorialFiche()],
  ])('Opening Pas à pas keeps the screen awake until it closes (%s)', async (_name, fiche) => {
    await openFiche([anAnalysedItem(fiche, { title: 'Un exemple' })]);
    expect(keepAwakeCalls()).toEqual([]);

    await press(within(template()).getByRole('button', { name: 'Pas à pas' }));
    expect(keepAwakeCalls()).toEqual([{ call: 'activate', tag: 'hippo-cooking' }]);
    await press(cooking().getByRole('button', { name: 'Suivante' }));
    expect(keepAwakeCalls()).toHaveLength(1);

    await press(cooking().getByRole('button', { name: 'Fermer' }));
    expect(keepAwakeCalls()).toEqual([
      { call: 'activate', tag: 'hippo-cooking' },
      { call: 'deactivate', tag: 'hippo-cooking' },
    ]);
  });

  test('The fiche of a recipe does not keep the screen awake', async () => {
    await openFiche([anAnalysedItem(recipeExample(), { title: 'Pâtes au citron' })]);

    await layOutFiche({ templateBottom: 3_000 });
    await scrollFiche(800);
    await scrollFiche(2_000);

    expect(keepAwakeCalls()).toEqual([]);
  });
});

describe('The place template shows every part of its fiche', () => {
  test('A place fiche is shown whole', async () => {
    const fiche = placeExample();
    await openFiche([anAnalysedItem(fiche, { title: 'Un café' })]);

    // `maps_query` is not a text to read: « Ouvrir dans Plans » carries it, as the export's link
    // does (I1); the scenario « Ouvrir dans Plans opens the search of the place » proves it.
    const { maps_query: _query, ...shown } = fiche;
    expectWhole(shown);
    expectInOrder([
      'À faire',
      plain(fiche.what_to_do),
      'Lieu',
      'Café Exemple',
      'Type de lieu',
      'café, brunch',
      'Ville',
      'Lille',
      'Ouvrir dans Plans',
      'Infos pratiques',
      ...fiche.practical_info,
      'Meilleur moment',
      'Le samedi matin, avant 10 h.',
    ]);
    expect(within(template()).getByRole('button', { name: 'Ouvrir dans Plans' })).toBeVisible();
    expect(within(template()).queryByText('Adresse')).toBeNull();
    expect(within(template()).queryByText('Site')).toBeNull();
  });

  test('A place with an address and a website shows both', async () => {
    const fiche = {
      ...placeExample(),
      address: '1 rue de l’Exemple, 59000 Lille',
      website: { label: 'Site officiel', url: 'https://example.com/cafe' },
    };
    await openFiche([anAnalysedItem(fiche, { title: 'Un café' })]);

    expectInOrder(['Ville', 'Lille', 'Adresse', '1 rue de l’Exemple, 59000 Lille']);
    expect(within(template()).getByText('1 rue de l’Exemple, 59000 Lille').props.selectable).toBe(
      true,
    );
    expect(within(template()).getByRole('header', { name: 'Site' })).toBeVisible();
    expect(within(template()).getByText('Site officiel')).toBeVisible();
    expect(within(template()).getByText('https://example.com/cafe')).toBeVisible();
  });
});

describe('Ouvrir dans Plans opens Apple Plans on the place', () => {
  test('Ouvrir dans Plans opens the search of the place', async () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await openFiche([anAnalysedItem(placeExample(), { title: 'Un café' })]);

    await press(within(template()).getByRole('button', { name: 'Ouvrir dans Plans' }));

    expect(openURL.mock.calls).toEqual([
      ['https://maps.apple.com/?q=Caf%C3%A9%20Exemple%20Vieux-Lille%20Lille'],
    ]);
    expect(screen.queryByText("Impossible d'ouvrir le lien.")).toBeNull();
  });

  test('A failed opening is said', async () => {
    jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('Cannot open'));
    await openFiche([anAnalysedItem(placeExample(), { title: 'Un café' })]);

    await press(within(template()).getByRole('button', { name: 'Ouvrir dans Plans' }));

    expect(within(template()).getByRole('alert')).toHaveTextContent("Impossible d'ouvrir le lien.");
    expectInOrder(['Ouvrir dans Plans', "Impossible d'ouvrir le lien.", 'Infos pratiques']);
    expect(within(template()).getByText('Café Exemple')).toBeVisible();
  });
});

describe('The resource template shows every part of its fiche', () => {
  test('A resource fiche is shown whole', async () => {
    const fiche = resourceExample();
    await openFiche([anAnalysedItem(fiche, { title: 'Un outil' })]);

    expectWhole(fiche);
    expectInOrder([
      "C'est quoi",
      plain(fiche.what_it_is),
      'Nom',
      'sqlite-inspect (exemple)',
      'Lien',
      'https://example.com/sqlite-inspect',
      "Cas d'usage",
      ...fiche.use_cases,
      "Quand l'utiliser",
      'Pendant le développement, sur une copie de la base.',
      'Alternatives',
      `sqlite3${NO_BREAK_SPACE}: le shell officiel, moins lisible`,
    ]);
    expect(styleOf(within(template()).getByText('sqlite3'))).toMatchObject({ fontWeight: '700' });
    expect(within(template()).queryByText('Prix ou licence')).toBeNull();
  });

  test('An alternative with an empty or blank note has no colon, as in the export', async () => {
    const fiche = {
      ...resourceExample(),
      alternatives: [
        { name: 'sqlite3', note: '' },
        { name: 'litecli', note: '  ' },
        { name: 'DB Browser' },
      ],
    };
    await openFiche([anAnalysedItem(fiche, { title: 'Un outil' })]);

    expectInOrder(['Alternatives', 'sqlite3', 'litecli', 'DB Browser']);
    expect(templateText()).not.toContain(`${NO_BREAK_SPACE}:`);
  });

  test('A resource without link nor alternatives hides their labels', async () => {
    const fiche = { ...resourceExample(), url: null, when_to_use: null, alternatives: [] };
    await openFiche([anAnalysedItem(fiche, { title: 'Un outil' })]);

    expect(within(template()).getByText('Nom')).toBeVisible();
    for (const label of ['Lien', "Quand l'utiliser", 'Alternatives']) {
      expect(within(template()).queryByText(label)).toBeNull();
    }
  });

  test('The link of a resource opens outside the app', async () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await openFiche([anAnalysedItem(resourceExample(), { title: 'Un outil' })]);

    await press(
      within(template()).getByRole('link', { name: 'https://example.com/sqlite-inspect' }),
    );

    expect(openURL.mock.calls).toEqual([['https://example.com/sqlite-inspect']]);
  });
});

describe('The note template shows every part of its fiche', () => {
  const noteText = 'idee rapport cout ia chaque lundi pour voir si ca derape avant la fin du mois';
  const noteItem = (fiche: unknown) =>
    anAnalysedItem(fiche, {
      title: 'Idée',
      kind: 'note',
      url: null,
      site_name: null,
      user_note: noteText,
    });

  test('A note fiche is shown whole', async () => {
    const fiche = noteExample();
    await openFiche([noteItem(fiche)]);

    expectWhole(fiche);
    expectInOrder([
      "L'idée",
      plain(fiche.idea),
      'Points clés',
      ...fiche.key_points,
      'Pistes',
      ...fiche.leads,
    ]);
    const shown = screenText(screen.getByTestId('fiche-scroll'));
    expect(shown.indexOf('Texte de la note')).toBeGreaterThan(shown.indexOf(fiche.leads[0]!));
    expect(shown.indexOf(noteText)).toBeGreaterThan(shown.indexOf('Texte de la note'));
  });

  test('A note in one idea has only its idea', async () => {
    await openFiche([noteItem({ ...noteExample(), key_points: [], leads: [] })]);

    expect(within(template()).getByRole('header', { name: "L'idée" })).toBeVisible();
    expect(within(template()).queryByText('Points clés')).toBeNull();
    expect(within(template()).queryByText('Pistes')).toBeNull();
  });
});

describe('Free sections are shown after the template', () => {
  type ExtraSections = components['schemas']['FicheExtraSections'];
  const SECTIONS: ExtraSections = [
    { heading: 'Compatibilité', body: 'Demande **Java 21** au moins.' },
    {
      heading: 'Configuration',
      body: 'Deux options, dans `application.yml`.',
      code: [{ language: 'yaml', code: 'cache: on\nsize: 20', caption: 'Les deux options.' }],
    },
  ];
  type WithSections = { extra_sections?: ExtraSections };
  /** An example as it is without free sections. */
  const without = <T extends WithSections>(fiche: T): T => {
    const { extra_sections: _, ...rest } = fiche;
    return rest as T;
  };

  test.each([
    ['tutorial', tutorialFiche()],
    ['tip', tipExample()],
    ['recipe', recipeExample()],
    ['place', placeExample()],
    ['resource', resourceExample()],
    ['note', noteExample()],
  ])('Free sections close each of the six templates (%s)', async (_template, example) => {
    const fiche = without(example);
    const item = anAnalysedItem(fiche, { title: 'Un élément' });
    const app = await openFiche([item]);
    const labels = headers();
    const text = templateText();

    await app.syncs({ items: [{ ...item, fiche: { ...fiche, extra_sections: SECTIONS } }] });

    expect(headers()).toEqual([...labels, 'Compatibilité', 'Configuration']);
    // The whole template first, unchanged, then each section with its text and its code.
    expect(templateText().startsWith(text)).toBe(true);
    expectInOrder([
      text,
      'Compatibilité',
      'Demande Java 21 au moins.',
      'Configuration',
      'Deux options, dans application.yml.',
      'cache: on\nsize: 20',
      'Les deux options.',
    ]);
  });

  test('Nine free sections are all shown, in their order', async () => {
    const headings = Array.from({ length: 9 }, (_, i) => `Sujet ${i + 1}`);
    const fiche = {
      ...without(resourceExample()),
      extra_sections: headings.map((heading) => ({ heading, body: `Le texte de : ${heading}.` })),
    };
    await openFiche([anAnalysedItem(fiche, { title: 'Un outil' })]);

    expect(headers().slice(-9)).toEqual(headings);
    expectInOrder(headings.flatMap((heading) => [heading, `Le texte de : ${heading}.`]));
  });

  test('The code of a free section is copied exactly', async () => {
    const code = '  cache:\n\tsize: 20';
    const fiche = {
      ...resourceExample(),
      extra_sections: [
        { heading: 'Configuration', body: 'Le fichier.', code: [{ language: 'yaml', code }] },
      ],
    };
    await openFiche([anAnalysedItem(fiche, { title: 'Un outil' })]);
    const block = within(within(template()).getByTestId('code-block'));
    expect(block.getByText(code, verbatim)).toBeVisible();

    await press(block.getByRole('button', { name: 'Copier le code' }));

    expect(clipboardTexts()).toEqual([code]);
  });

  test('A fiche without free sections shows nothing more', async () => {
    await openFiche([anAnalysedItem(tipExample(), { title: 'Détartrer' })]);

    expect(headers()).toEqual(['Astuce', 'Précautions', 'Matériel', 'Étapes']);
  });

  test('The free sections of a note come before its text', async () => {
    const fiche = {
      ...noteExample(),
      extra_sections: [{ heading: 'Liste', body: 'Trois titres fictifs.' }],
    };
    await openFiche([
      anAnalysedItem(fiche, {
        title: 'Idée',
        kind: 'note',
        url: null,
        site_name: null,
        user_note: 'une note fictive',
      }),
    ]);

    const shown = screenText(screen.getByTestId('fiche-scroll'));
    const at = ['Pistes', 'Liste', 'Trois titres fictifs.', 'Texte de la note'].map((text) =>
      shown.indexOf(text),
    );
    expect(at).not.toContain(-1);
    expect(at).toEqual([...at].sort((a, b) => a - b));
    // Inside the zone the reading position is measured on (RG-76).
    expect(within(template()).getByRole('header', { name: 'Liste' })).toBeVisible();
  });

  test('Pas à pas shows no free section', async () => {
    const fiche = {
      ...recipeExample(),
      extra_sections: [{ heading: 'Accord vin', body: 'Un blanc sec fictif.' }],
    };
    await openFiche([anAnalysedItem(fiche, { title: 'Pâtes au citron' })]);
    expect(within(template()).getByRole('header', { name: 'Accord vin' })).toBeVisible();

    await openCooking();
    const pages = [textOf(cooking().getByRole('header'))];
    while (cooking().queryByRole('button', { name: 'Suivante' }) !== null) {
      await turnPage('Suivante');
      pages.push(textOf(cooking().getByRole('header')));
    }

    expect(pages).toEqual(['Ingrédients', 'Étape 1 sur 3', 'Étape 2 sur 3', 'Étape 3 sur 3']);
    expect(screenText(screen.getByTestId('step-mode'))).not.toContain('Accord vin');
  });

  test('Free sections the app cannot read are shown by the fallback', async () => {
    const broken = { ...resourceExample(), extra_sections: 'Un texte au lieu d’une liste.' };
    await openFiche([anAnalysedItem(broken, { title: 'Un outil' })]);

    expectInFicheOrder(broken);
    expect(screen.queryByText(/erreur/i)).toBeNull();
  });
});

describe('Inline formatting is shown without its marks', () => {
  test('Bold and inline code lose their marks only', async () => {
    const summary = 'Il faut **Java 21** dans `application.properties`, pas `*` seul.';
    await openFiche([
      anAnalysedItem({ template: 'generic', summary, sections: [], key_points: [] }),
    ]);
    const { fonts } = themeFor('light');

    expect(templateText()).toContain('Il faut Java 21 dans application.properties, pas * seul.');
    expect(templateText()).not.toMatch(/\*\*|`/);
    expect(styleOf(within(template()).getByText('Java 21'))).toMatchObject({ fontWeight: '700' });
    for (const code of ['application.properties', '*']) {
      expect(styleOf(within(template()).getByText(code))).toMatchObject({
        fontFamily: fonts.mono,
      });
    }
    expect(styleOf(within(template()).getByText('Java 21')).fontFamily).not.toBe(fonts.mono);
  });
});

describe('A code block is verbatim and copyable', () => {
  const code = `  key: a\n\tvalue: b\n${'x'.repeat(300)}`;
  const withCode = () =>
    anAnalysedItem({
      template: 'generic',
      summary: 'Résumé.',
      sections: [
        {
          heading: 'Configuration',
          body: 'Le fichier.',
          code: [{ language: 'yaml', code, caption: 'Le fichier entier.' }],
        },
      ],
      key_points: [],
    });

  test('A code block keeps its code verbatim', async () => {
    await openFiche([withCode()]);
    const block = within(screen.getByTestId('code-block'));

    expect(block.getByText('yaml')).toBeVisible();
    expect(block.getByText('Le fichier entier.')).toBeVisible();
    const text = block.getByText(code, verbatim);
    expect(text).toBeVisible();
    expect(text.props.numberOfLines).toBeUndefined();
    // Never wrapped: its line runs in a scroll view of its own, sideways.
    let parent = text.parent;
    while (parent !== null && parent.props.horizontal !== true) {
      parent = parent.parent;
    }
    expect(parent).not.toBeNull();
    expect(text.props.selectable).toBe(true);
  });

  test('Copier copies the exact code', async () => {
    await openFiche([withCode()]);
    const block = within(screen.getByTestId('code-block'));

    await press(block.getByRole('button', { name: 'Copier le code' }));

    expect(clipboardTexts()).toEqual([code]);
    expect(block.getByText('Copié')).toBeVisible();
    await settle(2_000);
    // Then the time of its fade.
    await settle();
    expect(block.getByText('Copier')).toBeVisible();
    expect(block.queryByText('Copié')).toBeNull();
  });
});
