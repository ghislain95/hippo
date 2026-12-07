import recipeExample from '../../../../../docs/prompt/schemas/examples/recipe.json';

import { ingredientRuns, type Ingredient } from './ingredientRuns';

const OTHERS = 'Autres ingrédients';

/** Each run as its heading and the names of its ingredients, with their indexes. */
function shape(ingredients: Ingredient[]) {
  return ingredientRuns(ingredients).map((run) => ({
    heading: run.heading,
    items: run.items.map(({ index, ingredient }) => `${index}:${ingredient.name}`),
  }));
}

const ing = (name: string, group?: string | null): Ingredient => ({
  name,
  quantity: null,
  ...(group === undefined ? {} : { group }),
});

describe('ingredientRuns, the ingredients of a recipe grouped as in its export (design D4)', () => {
  test.each<[string, Ingredient[], ReturnType<typeof shape>]>([
    [
      'no group: one run without heading',
      recipeExample.fiche.ingredients,
      [
        {
          heading: null,
          items: ['0:spaghetti', '1:citron non traité', '2:parmesan râpé', '3:poivre'],
        },
      ],
    ],
    [
      'groups, then one without group',
      [ing('farine', 'Pâte'), ing('beurre', 'Pâte'), ing('pommes', 'Garniture'), ing('sel', null)],
      [
        { heading: 'Pâte', items: ['0:farine', '1:beurre'] },
        { heading: 'Garniture', items: ['2:pommes'] },
        { heading: OTHERS, items: ['3:sel'] },
      ],
    ],
    [
      'a blank or absent group is no group, before and after a group',
      [ing('sel'), ing('poivre', ' '), ing('farine', 'Pâte'), ing('eau', null)],
      [
        { heading: OTHERS, items: ['0:sel', '1:poivre'] },
        { heading: 'Pâte', items: ['2:farine'] },
        { heading: OTHERS, items: ['3:eau'] },
      ],
    ],
    [
      'a group seen again after another is a new run',
      [ing('farine', 'Pâte'), ing('pommes', 'Garniture'), ing('beurre', 'Pâte')],
      [
        { heading: 'Pâte', items: ['0:farine'] },
        { heading: 'Garniture', items: ['1:pommes'] },
        { heading: 'Pâte', items: ['2:beurre'] },
      ],
    ],
    ['no ingredient: no run', [], []],
  ])('%s', (_name, ingredients, expected) => {
    expect(shape(ingredients)).toEqual(expected);
  });
});
