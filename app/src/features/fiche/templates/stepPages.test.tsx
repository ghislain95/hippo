// The pages of « Pas à pas » (fiche-step-by-step design D1): which, in which order, under which title,
// and how many steps each has reached. What they show is in `stepByStep.test.tsx`.
import { recipeExample, tutorialFiche } from '@/features/fiche/__fixtures__/fiche';

import type { StepPage } from './StepMode';
import { recipePages, tutorialPages } from './stepPages';

const read = (pages: readonly StepPage[]) => pages.map(({ title, reached }) => [title, reached]);

const recipe = (steps: readonly string[], ingredients = recipeExample().ingredients) =>
  recipePages({
    ingredients,
    steps,
    stepKeys: steps.map((_, index) => `steps/${index}`),
    portions: { written: null, servings: null, chosen: 1 },
    onPortions: () => undefined,
    factor: 1,
    editsOf: () => [],
    ticked: new Set(),
    onToggle: () => undefined,
  });

test.each<[string, StepPage[], [string, number][]]>([
  [
    'a recipe',
    recipe(['Un.', 'Deux.', 'Trois.']),
    [
      ['Ingrédients', 0],
      ['Étape 1 sur 3', 1],
      ['Étape 2 sur 3', 2],
      ['Étape 3 sur 3', 3],
    ],
  ],
  [
    'a recipe without ingredient, for its portions',
    recipe(['Un.'], []),
    [
      ['Ingrédients', 0],
      ['Étape 1 sur 1', 1],
    ],
  ],
  [
    'a whole tutorial',
    tutorialPages(tutorialFiche()),
    [
      ['Prérequis', 0],
      ['Étape 1 sur 2', 1],
      ['Étape 2 sur 2', 2],
      ['Résultat attendu', 2],
    ],
  ],
  [
    'a tutorial with a troubleshooting alone',
    tutorialPages({ ...tutorialFiche(), prerequisites: [], expected_result: null }),
    [
      ['Étape 1 sur 2', 1],
      ['Étape 2 sur 2', 2],
      ['Dépannage', 2],
    ],
  ],
  [
    'a tutorial with an expected result alone',
    tutorialPages({ ...tutorialFiche(), troubleshooting: [] }),
    [
      ['Prérequis', 0],
      ['Étape 1 sur 2', 1],
      ['Étape 2 sur 2', 2],
      ['Résultat attendu', 2],
    ],
  ],
  [
    'a tutorial with its steps alone',
    tutorialPages({
      ...tutorialFiche(),
      prerequisites: [],
      expected_result: null,
      troubleshooting: [],
    }),
    [
      ['Étape 1 sur 2', 1],
      ['Étape 2 sur 2', 2],
    ],
  ],
])('The pages of %s', (_name, pages, expected) => {
  expect(read(pages)).toEqual(expected);
  expect(new Set(pages.map(({ key }) => key)).size).toBe(pages.length);
});
