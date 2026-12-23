// The frame every fiche shares (RG-41, RG-42, RG-43, fiche-redesign design D2): the essential, the
// facts, the main gesture, then the sections, on the examples of docs/prompt/schemas/examples and on
// fiches of one and of fifteen sections, at the standard and at the largest text size.
import { screen, within } from 'expo-router/testing-library';
import { Dimensions, Linking } from 'react-native';

import {
  anAnalysedItem,
  EXAMPLES,
  genericExample,
  openFiche,
  placeExample,
  plain,
  recipeExample,
  type ExampleName,
} from '@/features/fiche/__fixtures__/fiche';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import {
  allTexts,
  ficheProgress,
  keepAwakeCalls,
  layOutFiche,
  press,
  screenText,
  scrollFiche,
  styleOf,
  textOf,
} from '@/testing/renderApp';
import { themeFor } from '@/ui/theme/theme';

import { outlineOf } from './templates/outline';
import { templateFor } from './templates/templateFor';
import { plainSpaces } from './texts';

const TEMPLATES = Object.keys(EXAMPLES) as ExampleName[];
const { textSizes } = themeFor('light');

const template = () => within(screen.getByTestId('fiche-template'));
const templateText = () => screenText(screen.getByTestId('fiche-template'));
/** The titles VoiceOver goes through in the template, in order. */
const headings = () =>
  template()
    .queryAllByRole('header')
    .map((header) => textOf(header));
const sizeOf = (text: string) => styleOf(template().getByText(text)).fontSize;

/** The titles the « Sommaire » would list, in order. */
const sectionTitles = (fiche: unknown) =>
  outlineOf(templateFor(fiche)).sections.map(({ title }) => title);

/** Where each text starts in the template, one after the other. */
function expectInOrder(texts: readonly string[]): void {
  const shown = templateText();
  let from = 0;
  for (const text of texts) {
    const at = shown.indexOf(text, from);
    expect([text, at]).not.toEqual([text, -1]);
    from = at + text.length;
  }
}

const standardWindow = Dimensions.get('window');
function setTextSize(fontScale: number): void {
  Dimensions.set({ window: { ...standardWindow, fontScale } });
}
/** The largest text size of iOS, « AX5 ». */
const LARGEST = 3.118;

beforeEach(() => {
  jest.mocked(Linking.openURL).mockReset();
});

afterEach(async () => {
  Dimensions.set({ window: standardWindow });
  jest.restoreAllMocks();
  await tearDown();
});

const EXTRA = [
  { heading: 'Compatibilité', body: 'Demande Java 21 au moins.' },
  { heading: 'Contexte', body: 'Un exemple fictif.' },
];
/** The examples, with two free sections where their template allows them. */
const withFreeSections = (name: ExampleName): unknown =>
  name === 'tech_article' || name === 'generic'
    ? EXAMPLES[name]
    : { ...EXAMPLES[name], extra_sections: EXTRA };

const sections = (count: number) =>
  Array.from({ length: count }, (_, index) => ({
    heading: `Partie ${index + 1}`,
    body: `Texte de la partie ${index + 1}.`,
  }));

describe('The essential comes first in every fiche', () => {
  /** The first lines of each template: its essential, under its title, or a recipe's portions. */
  const FIRST: Record<ExampleName, string[]> = {
    tech_article: ['TL;DR', plain(EXAMPLES.tech_article.tldr)],
    tutorial: ['Objectif', plain(EXAMPLES.tutorial.goal)],
    tip: ['Astuce', plain(EXAMPLES.tip.tip)],
    recipe: ['Portions', '2 personnes'],
    place: ['À faire', plain(EXAMPLES.place.what_to_do)],
    resource: ["C'est quoi", plain(EXAMPLES.resource.what_it_is)],
    note: ["L'idée", plain(EXAMPLES.note.idea)],
    generic: [plain(EXAMPLES.generic.summary)],
  };

  test.each(TEMPLATES)('The essential is above everything else of the fiche (%s)', async (name) => {
    await openFiche([anAnalysedItem(EXAMPLES[name], { title: 'Exemple' })]);

    const first = FIRST[name];
    expect(templateText().startsWith(`${first.join('\n')}\n`)).toBe(true);
    if (name !== 'recipe') {
      const essential = first.at(-1)!;
      expect(sizeOf(essential)).toBe(
        essential.length <= 240 ? textSizes.subheading : textSizes.body,
      );
    }
  });

  test('What a place is for comes before where it is', async () => {
    const fiche = placeExample();
    await openFiche([anAnalysedItem(fiche, { title: 'Un café' })]);

    expectInOrder([
      'À faire',
      plain(fiche.what_to_do),
      'Café Exemple',
      'café, brunch',
      'Lille',
      'Ouvrir dans Plans',
      'Infos pratiques',
    ]);
  });

  test('A long essential is whole', async () => {
    const summary = 'Une phrase fictive, assez longue. '.repeat(36).trim().slice(0, 1_200);
    await openFiche([
      anAnalysedItem({ ...genericExample(), summary, sections: sections(1) }, { title: 'Long' }),
    ]);

    expect(summary.length).toBe(1_200);
    expect(template().getByText(summary)).toBeVisible();
    expect(sizeOf(summary)).toBe(sizeOf('Texte de la partie 1.'));
  });

  test('A type the user created is shown as the others', async () => {
    const fiche = { ...genericExample(), sections: sections(4) };
    await openFiche([
      anAnalysedItem(fiche, { title: 'Un épisode', content_type: 'podcast-fictif' }),
    ]);

    const summary = plain(fiche.summary);
    expect(templateText().startsWith(summary)).toBe(true);
    expect(sizeOf(summary)).toBe(textSizes.subheading);
    expect(headings()).toEqual(['Points clés', 'Partie 1', 'Partie 2', 'Partie 3', 'Partie 4']);
    expect(screen.getByRole('button', { name: /^Sommaire, 5 sections, / })).toBeVisible();
  });
});

describe('The main gesture of a fiche is at its top', () => {
  const cooking = () => within(screen.getByTestId('step-mode'));
  const top = () => template().getByRole('button', { name: 'Pas à pas' });
  const ticked = (place: ReturnType<typeof template>) =>
    place
      .getAllByRole('checkbox')
      .filter((row) => row.props.accessibilityState.checked)
      .map((row) => plainSpaces(textOf(row)));

  test.each([
    ['recipe', 'Suivre la recette pas à pas', ['Cuisson', 'Pas à pas', 'Ingrédients']],
    ['tutorial', 'Suivre le tutoriel pas à pas', ['Objectif', 'Pas à pas', 'Prérequis']],
  ] as const)(
    'Pas à pas is at the top and beside the steps (%s)',
    async (name, label, beginning) => {
      await openFiche([anAnalysedItem(EXAMPLES[name], { title: 'Exemple' })]);

      expectInOrder([...beginning, 'Étapes', 'Pas à pas']);
      expect(template().getAllByText('Pas à pas')).toHaveLength(2);
      expect(top()).toBeVisible();
      expect(template().getByRole('button', { name: label })).toBeVisible();
    },
  );

  test('Both buttons open the whole Pas à pas', async () => {
    const fiche = recipeExample();
    await openFiche([
      anAnalysedItem(fiche, {
        title: 'Pâtes au citron',
        read_status: 'read',
        read_progress: 1,
        read_at: '2026-11-25T08:00:00Z',
      }),
    ]);
    await layOutFiche({ templateBottom: 3_000 });
    await scrollFiche(0.4 * (3_000 - 800));
    await press(template().getByRole('checkbox', { name: '200 g spaghetti' }));
    await press(template().getByRole('button', { name: 'Plus de portions' }));

    await press(top());
    expect(cooking().getByRole('header', { name: 'Ingrédients' })).toBeVisible();
    expect(ticked(cooking())).toEqual(['300 g spaghetti']);
    expect(cooking().getByText('3 personnes')).toBeVisible();
    expect(cooking().getByText("L'écran reste allumé")).toBeVisible();
    await press(cooking().getByRole('checkbox', { name: /parmesan râpé/ }));
    await press(cooking().getByRole('button', { name: 'Suivante' }));
    expect(cooking().getByRole('header', { name: 'Étape 1 sur 3' })).toBeVisible();
    await press(cooking().getByRole('button', { name: 'Fermer' }));
    expect(screen.queryByTestId('step-mode')).toBeNull();

    // The one at the top, then the one beside « Étapes ».
    const [, besideSteps] = template().getAllByRole('button', { name: "Reprendre à l'étape 1" });
    await press(besideSteps!);
    expect(cooking().getByRole('header', { name: 'Étape 1 sur 3' })).toBeVisible();
    await press(cooking().getByRole('button', { name: 'Précédente' }));
    expect(ticked(cooking())).toEqual(['300 g spaghetti', '60 g parmesan râpé']);
    expect(cooking().getByText('3 personnes')).toBeVisible();
    for (const [index, step] of fiche.steps.entries()) {
      await press(cooking().getByRole('button', { name: 'Suivante' }));
      expect(cooking().getByRole('header', { name: `Étape ${index + 1} sur 3` })).toBeVisible();
      expect(cooking().getByText(step)).toBeVisible();
      expect(cooking().getByText("L'écran reste allumé")).toBeVisible();
    }
    await press(cooking().getByRole('button', { name: 'Terminé' }));

    expect(screen.queryByTestId('step-mode')).toBeNull();
    const once = [
      { call: 'activate', tag: 'hippo-cooking' },
      { call: 'deactivate', tag: 'hippo-cooking' },
    ];
    expect(keepAwakeCalls()).toEqual([...once, ...once]);
    expect(ticked(template())).toEqual(['300 g spaghetti', '60 g parmesan râpé']);
    expect(template().getByText('3 personnes')).toBeVisible();
    expect(ficheProgress()).toBe(40);
  });

  test('A recipe without step has no Pas à pas', async () => {
    await openFiche([
      anAnalysedItem({ ...recipeExample(), steps: [] }, { title: 'Pâtes au citron' }),
    ]);

    expect(template().getByRole('header', { name: 'Ingrédients' })).toBeVisible();
    expect(screen.queryAllByText('Pas à pas')).toEqual([]);
  });
});

describe('A fiche reads well with one section as with fifteen', () => {
  test('One section leaves no empty place', async () => {
    await openFiche([
      anAnalysedItem(
        { ...genericExample(), sections: sections(1), key_points: [] },
        { title: 'Court' },
      ),
    ]);

    expect(headings()).toEqual(['Partie 1']);
    expect(screen.queryByText('Points clés')).toBeNull();
    expect(screen.queryByRole('button', { name: /^Sommaire/ })).toBeNull();
    const lines = screen
      .getByTestId('fiche-template')
      .queryAll((node) => ((styleOf(node).borderTopWidth as number | undefined) ?? 0) > 0);
    expect(lines).toEqual([]);
  });

  test('Fifteen sections are all open', async () => {
    const fifteen = sections(15);
    await openFiche([
      anAnalysedItem({ ...genericExample(), sections: fifteen, key_points: [] }, { title: 'Long' }),
    ]);

    for (const { heading, body } of fifteen) {
      expect(template().getByRole('header', { name: heading })).toBeVisible();
      expect(template().getByText(body)).toBeVisible();
    }
    expect(template().queryAllByRole('button')).toEqual([]);
    expect(templateText()).not.toMatch(/voir plus|lire la suite|déplier/i);
  });

  test.each(TEMPLATES)('Every title is a heading (%s)', async (name) => {
    const fiche = withFreeSections(name);
    await openFiche([anAnalysedItem(fiche, { title: 'Exemple' })]);

    const titles = sectionTitles(fiche);
    expect(titles.length).toBeGreaterThan(0);
    if (name !== 'tech_article' && name !== 'generic') {
      expect(titles.slice(-2)).toEqual(EXTRA.map(({ heading }) => heading));
    }
    // The essential and the steps have their headings too, between them.
    expect(headings().filter((heading) => titles.includes(heading))).toEqual(titles);
  });

  test.each(TEMPLATES)('Nothing is cut at the largest text size (%s)', async (name) => {
    setTextSize(LARGEST);
    await openFiche([anAnalysedItem(EXAMPLES[name], { title: 'Exemple' })]);

    const scroll = screen.getByTestId('fiche-scroll');
    const texts = allTexts(scroll);
    expect(texts.length).toBeGreaterThan(5);
    expect(texts.filter((text) => text.props.numberOfLines !== undefined)).toEqual([]);
    const numbers = screen.queryAllByTestId('fiche-step-number');
    expect(numbers.length > 0).toBe(['tutorial', 'tip', 'recipe'].includes(name));
    for (const number of numbers) {
      expect(styleOf(number.parent!.parent!).flexDirection).toBe('column');
    }
  });

  test('at a standard text size a number is beside its text', async () => {
    setTextSize(1);
    await openFiche([anAnalysedItem(recipeExample(), { title: 'Pâtes au citron' })]);

    const [number] = screen.getAllByTestId('fiche-step-number');
    expect(styleOf(number!.parent!.parent!).flexDirection).toBe('row');
  });
});
