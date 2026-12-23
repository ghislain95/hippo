// What a card of the review says of a fiche against what the opened fiche shows (review-deck
// design D5): the two could drift apart, so each example of docs/prompt/schemas/examples is drawn.
import { screen } from 'expo-router/testing-library';

import {
  anAnalysedItem,
  genericExample,
  noteExample,
  openFiche,
  placeExample,
  plain,
  recipeExample,
  resourceExample,
  techArticleFiche,
  tipExample,
  tutorialFiche,
} from '@/features/fiche/__fixtures__/fiche';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { screenText, styleOf, textOf } from '@/testing/renderApp';
import { themeFor } from '@/ui/theme/theme';

import { outlineOf } from './outline';
import { templateFor } from './templateFor';

afterEach(tearDown);

const outline = (fiche: unknown) => outlineOf(templateFor(fiche));

const EXAMPLES = {
  tech_article: techArticleFiche(),
  tutorial: tutorialFiche(),
  tip: tipExample(),
  recipe: recipeExample(),
  place: placeExample(),
  resource: resourceExample(),
  note: noteExample(),
  generic: genericExample(),
};

/** The title the opened fiche gives its essential, where it is one of its first level. */
const ESSENTIAL_TITLE: Partial<Record<keyof typeof EXAMPLES, string>> = {
  tutorial: 'Objectif',
  place: 'À faire',
  resource: "C'est quoi",
};

/** The titles of first level of the fiche on the screen, in order. */
function shownTitles(): string[] {
  const size = themeFor('light').textSizes.subheading;
  return screen
    .getByTestId('fiche-template')
    .queryAll((node) => node.props.accessibilityRole === 'header' && node.type === 'Text')
    .filter((node) => (styleOf(node) as { fontSize?: number }).fontSize === size)
    .map((node) => textOf(node));
}

describe('The number of sections is the one of the opened fiche', () => {
  test.each(Object.keys(EXAMPLES) as (keyof typeof EXAMPLES)[])('%s', async (template) => {
    const fiche = EXAMPLES[template];
    const { sections, essential } = outline(fiche);
    await openFiche([anAnalysedItem(fiche, { title: 'Exemple' })]);

    const title = ESSENTIAL_TITLE[template];
    expect(sections.length).toBeGreaterThan(0);
    expect(shownTitles()).toEqual(title === undefined ? sections : [title, ...sections]);
    if (template !== 'recipe') {
      expect(screenText(screen.getByTestId('fiche-template'))).toContain(essential);
    }
  });
});

describe('the essential of a fiche', () => {
  test.each<[string, unknown, string]>([
    ['tech_article', EXAMPLES.tech_article, plain(EXAMPLES.tech_article.tldr)],
    ['tutorial', EXAMPLES.tutorial, plain(EXAMPLES.tutorial.goal)],
    ['tip', EXAMPLES.tip, plain(EXAMPLES.tip.tip)],
    ['place', EXAMPLES.place, plain(EXAMPLES.place.what_to_do)],
    ['resource', EXAMPLES.resource, plain(EXAMPLES.resource.what_it_is)],
    ['note', EXAMPLES.note, plain(EXAMPLES.note.idea)],
    ['generic', EXAMPLES.generic, plain(EXAMPLES.generic.summary)],
  ])('%s: the field it puts first', (_template, fiche, expected) => {
    expect(outline(fiche).essential).toBe(expected);
  });

  test('its marks of bold and code are left out, a blank one is none', () => {
    const fiche = { ...tipExample(), tip: 'Salez **avant** `minuit`' };

    expect(outline(fiche).essential).toBe('Salez avant minuit');
    expect(outline({ ...fiche, tip: ' \n ' }).essential).toBeNull();
  });
});

describe('the essential of a recipe is its size', () => {
  const recipe = (servings: string | null, ingredients: number, steps: number) => ({
    ...recipeExample(),
    servings,
    ingredients: Array.from({ length: ingredients }, (_, index) => ({
      name: `Ingrédient ${index}`,
      quantity: null,
    })),
    steps: Array.from({ length: steps }, (_, index) => `Étape ${index}`),
  });
  const spaced = (text: string | null) => text?.replaceAll('\u00a0', ' ');

  test.each<[string, string | null, number, number, string | null]>([
    ['whole', '4 personnes', 12, 8, '4 personnes · 12 ingrédients · 8 étapes'],
    ['in the singular', '1 personne', 1, 1, '1 personne · 1 ingrédient · 1 étape'],
    ['a number alone', '4', 12, 8, 'Pour 4 · 12 ingrédients · 8 étapes'],
    ['« Pour 4 »', 'Pour 4', 12, 8, 'Pour 4 · 12 ingrédients · 8 étapes'],
    ['« Pour 4 personnes »', 'Pour 4 personnes', 2, 2, '4 personnes · 2 ingrédients · 2 étapes'],
    ['not one number', '4 à 6 personnes', 12, 8, '4 à 6 personnes · 12 ingrédients · 8 étapes'],
    ['unknown servings', null, 12, 8, '12 ingrédients · 8 étapes'],
    ['blank servings', ' ', 12, 8, '12 ingrédients · 8 étapes'],
    ['no step', '4 personnes', 12, 0, '4 personnes · 12 ingrédients'],
    ['nothing', null, 0, 0, null],
  ])('%s', (_name, servings, ingredients, steps, expected) => {
    expect(spaced(outline(recipe(servings, ingredients, steps)).essential) ?? null).toBe(expected);
  });
});

describe('the sections of a fiche', () => {
  test('an empty list and a missing value have no title', () => {
    expect(
      outline({
        ...EXAMPLES.tutorial,
        prerequisites: [],
        expected_result: null,
        troubleshooting: [],
        extra_sections: [],
      }).sections,
    ).toEqual(['Étapes']);
    expect(
      outline({
        ...EXAMPLES.place,
        practical_info: [],
        best_time: null,
        website: null,
        extra_sections: [],
      }).sections,
    ).toEqual([]);
  });

  test('the free sections come last, under their own titles', () => {
    const extra = { heading: 'Accord vin', body: 'Un cidre brut.' };

    expect(outline({ ...EXAMPLES.note, extra_sections: [extra] }).sections.at(-1)).toBe(
      'Accord vin',
    );
  });

  test.each<[string, unknown]>([
    ['a format the app does not know', { template: 'podcast', title: 'Un épisode' }],
    ['no fiche', null],
    ['no fiche in the item', undefined],
  ])('%s: neither essential nor section', (_name, fiche) => {
    expect(outline(fiche)).toEqual({ essential: null, sections: [] });
  });
});
