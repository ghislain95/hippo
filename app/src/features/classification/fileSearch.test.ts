import { aCategory } from '@/features/offline/__fixtures__/builders';
import { categoryTree, flattenTree, pathOf } from '@/features/offline/categoryTree';

import { found, isSameName } from './fileSearch';

/** The names found among `names`, in the order shown. */
const among = (query: string, ...names: string[]) => found(query, names, (name) => name);

describe('found', () => {
  test('a name that holds the text, whatever the case, the accents and the spaces', () => {
    expect(among('  MENAGE ', 'Cuisine', 'Ménage', 'Produits de ménage')).toEqual([
      'Ménage',
      'Produits de ménage',
    ]);
    expect(among('java  &', 'Java & Spring', 'Java et Kotlin')).toEqual(['Java & Spring']);
  });

  test('a name whatever its apostrophe: the keyboard of the iPhone types the curved one', () => {
    expect(among('pâte d’amande', "Pâte d'amande", 'Pâte à pain')).toEqual(["Pâte d'amande"]);
    expect(among("l'eau", 'Sports de l’eau')).toEqual(['Sports de l’eau']);
  });

  test('a name whatever the way its joined letters are typed', () => {
    expect(among('oeufs', 'Cuisine', 'Œufs')).toEqual(['Œufs']);
    expect(among('cœur', 'Coeur et santé')).toEqual(['Coeur et santé']);
    expect(among('curriculum vitae', 'Curriculum vitæ')).toEqual(['Curriculum vitæ']);
  });

  test('the same name first, then those that start with the text, then the others in their order', () => {
    expect(
      among(
        'cuisine',
        'Robots de cuisine',
        'Cuisine du monde',
        'Ma cuisine',
        'Cuisine',
        'Cuisines',
      ),
    ).toEqual(['Cuisine', 'Cuisine du monde', 'Cuisines', 'Robots de cuisine', 'Ma cuisine']);
  });

  test('a name of four letters at least held in the text', () => {
    expect(among('Recettes', 'Cuisine', 'Recette')).toEqual(['Recette']);
    expect(among('Java 21', 'Java')).toEqual(['Java']);
    // « thé » and « CSS » would come under too many words.
    expect(among('Théâtre', 'Thé')).toEqual([]);
    expect(among('CSS avancé', 'CSS')).toEqual([]);
  });

  test('a short name is still found by what it holds', () => {
    expect(among('ia', 'IA', 'Médias', 'Maison')).toEqual(['IA', 'Médias']);
  });

  test('a name held in the text comes among the others, after those that start with it', () => {
    expect(among('recettes', 'Recette', 'Mes recettes', 'Recettes de fête')).toEqual([
      'Recettes de fête',
      'Recette',
      'Mes recettes',
    ]);
  });

  test('a category at any level, two of the same name in the order of the tree', () => {
    const rows = [
      aCategory(1, 'Tech'),
      aCategory(2, 'Dev', { parent_id: 1 }),
      aCategory(3, 'Outils', { parent_id: 2 }),
      aCategory(4, 'Maison'),
      aCategory(5, 'Outils', { parent_id: 4 }),
    ].map((category) => ({ ...category, row: JSON.stringify(category) }));
    const choices = flattenTree(categoryTree(rows));

    expect(
      found('outils', choices, ({ category }) => category.name).map(({ category, parents }) =>
        pathOf(category, parents),
      ),
    ).toEqual(['Maison › Outils', 'Tech › Dev › Outils']);
  });

  test('without a text, every choice in its order', () => {
    expect(among('', 'Tuto', 'Astuce')).toEqual(['Tuto', 'Astuce']);
    expect(among('   ', 'Tuto', 'Astuce')).toEqual(['Tuto', 'Astuce']);
  });

  test('nothing near finds nothing', () => {
    expect(among('Jardinage', 'Cuisine', 'Maison')).toEqual([]);
  });
});

test('isSameName compares as the search does, and nothing near is the same', () => {
  expect(isSameName(' pâte  d’AMANDE', "Pâte d'amande")).toBe(true);
  expect(isSameName('Recettes', 'Recette')).toBe(false);
});
