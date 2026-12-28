import {
  aCategory,
  aContentType,
  type Category,
  type ContentType,
} from '@/features/offline/__fixtures__/builders';
import {
  categoryTree,
  flattenTree,
  pathOf,
  type CategoryNode,
} from '@/features/offline/categoryTree';
import { CATEGORY_PALETTE } from '@/ui/categoryPalette';

import {
  isNameTaken,
  leftEmpty,
  placeOffered,
  rootColour,
  stillAwaited,
  stillAwaitedTypes,
  withCreated,
  withCreatedType,
} from './creation';

const BLUE = '#3F71D3';
const VIOLET = '#895FC9';

const treeOf = (...categories: Category[]) =>
  categoryTree(categories.map((category) => ({ ...category, row: JSON.stringify(category) })));
const paths = (tree: CategoryNode[]) =>
  flattenTree(tree).map(({ category, parents }) => pathOf(category, parents));
const nodeOf = (tree: CategoryNode[], id: number) =>
  flattenTree(tree).find(({ category }) => category.id === id)?.category;

const tech = aCategory(1, 'Tech', { color: BLUE, display_color: BLUE });
const dev = aCategory(2, 'Dev', { parent_id: 1 });
const java = aCategory(3, 'Java & Spring', { parent_id: 2 });
const maison = aCategory(5, 'Maison', { color: VIOLET, display_color: VIOLET, icon: 'house' });
const travaux = aCategory(6, 'Travaux', { parent_id: 5 });
const outils = aCategory(7, 'Outils', { parent_id: 5 });

describe('withCreated', () => {
  test('under its parent at any level, by name among siblings never arranged', () => {
    const tree = treeOf(tech, dev, java, maison, travaux, outils);

    expect(paths(withCreated(tree, aCategory(20, 'Peinture', { parent_id: 5 })))).toEqual([
      'Maison',
      'Maison › Outils',
      'Maison › Peinture',
      'Maison › Travaux',
      'Tech',
      'Tech › Dev',
      'Tech › Dev › Java & Spring',
    ]);
    expect(paths(withCreated(tree, aCategory(20, 'Tests', { parent_id: 3 })))).toContain(
      'Tech › Dev › Java & Spring › Tests',
    );
  });

  test('a root is among the roots', () => {
    const tree = treeOf(tech, maison);

    expect(paths(withCreated(tree, aCategory(20, 'Santé')))).toEqual(['Maison', 'Santé', 'Tech']);
  });

  test('after the siblings the user arranged, by name among those that are not', () => {
    const tree = treeOf(
      maison,
      { ...travaux, position: 1 },
      { ...outils, position: 2 },
      aCategory(8, 'Jardin', { parent_id: 5 }),
    );

    expect(paths(withCreated(tree, aCategory(20, 'Atelier', { parent_id: 5 })))).toEqual([
      'Maison',
      'Maison › Travaux',
      'Maison › Outils',
      'Maison › Atelier',
      'Maison › Jardin',
    ]);
  });

  test('takes the colour and the icon of those above it, unless it has its own', () => {
    // As inherited through a category that has neither.
    const tree = treeOf(maison, travaux);
    const created = aCategory(20, 'Électricité', { parent_id: 6 });

    expect(nodeOf(withCreated(tree, created), 20)).toMatchObject({
      color: null,
      display_color: VIOLET,
      icon: null,
      display_icon: 'house',
      item_count: 0,
      subcategories: [],
    });
    expect(
      nodeOf(withCreated(tree, { ...created, color: BLUE, display_color: BLUE, icon: 'key' }), 20),
    ).toMatchObject({ display_color: BLUE, display_icon: 'key' });
  });

  test('is drawn as the copy will draw it once it holds it', () => {
    const created = aCategory(20, 'Électricité', { parent_id: 6 });

    expect(withCreated(treeOf(maison, travaux, outils), created)).toEqual(
      treeOf(maison, travaux, outils, created),
    );
  });

  test('one whose parent left the copy is among the roots, as in the copy', () => {
    const created = aCategory(20, 'Électricité', { parent_id: 99 });

    expect(withCreated(treeOf(tech), created)).toEqual(treeOf(tech, created));
  });

  test('two created one under the other', () => {
    const created = [
      aCategory(20, 'Électricité', { parent_id: 5 }),
      aCategory(21, 'Prises', { parent_id: 20 }),
    ];

    expect(paths(created.reduce(withCreated, treeOf(maison)))).toEqual([
      'Maison',
      'Maison › Électricité',
      'Maison › Électricité › Prises',
    ]);
  });

  test('leaves the tree it is given as it was, and as it is when it holds it', () => {
    const created = aCategory(20, 'Électricité', { parent_id: 5 });
    const tree = treeOf(maison, travaux);
    const held = treeOf(maison, { ...created, name: 'Courant' });

    withCreated(tree, created);

    expect(tree).toEqual(treeOf(maison, travaux));
    expect(withCreated(held, created)).toBe(held);
  });

  test('is forgotten once the copy has held it, so that its deletion is followed', () => {
    const created = aCategory(20, 'Électricité', { parent_id: 5 });
    const without = treeOf(maison);

    const before = stillAwaited([created], without);
    const once = stillAwaited(before, treeOf(maison, created));
    const deleted = stillAwaited(once, without);

    expect(before).toEqual([created]);
    expect(deleted).toEqual([]);
    expect(paths(deleted.reduce(withCreated, without))).toEqual(['Maison']);
  });
});

describe('withCreatedType', () => {
  const podcast: ContentType = aContentType('podcast', 'Podcast', { has_template: false });
  const types = [aContentType('tip', 'Astuce'), aContentType('tutorial', 'Tuto')];

  test('is among the types by name, once', () => {
    const shown = withCreatedType(types, podcast);

    expect(shown.map(({ name }) => name)).toEqual(['Astuce', 'Podcast', 'Tuto']);
    expect(withCreatedType(shown, podcast)).toBe(shown);
    expect(types).toHaveLength(2);
  });

  test('is forgotten once the copy has held it', () => {
    expect(stillAwaitedTypes([podcast], types)).toEqual([podcast]);
    expect(stillAwaitedTypes([podcast], [...types, podcast])).toEqual([]);
  });
});

describe('placeOffered', () => {
  const tree = treeOf(tech, dev, java, maison, travaux, outils);

  test('the top of the branch of the item', () => {
    expect(placeOffered(tree, java.id)).toBe(tech.id);
    expect(placeOffered(tree, travaux.id)).toBe(maison.id);
    expect(placeOffered(tree, maison.id)).toBe(maison.id);
  });

  test('the first level without a category, or with one that is gone', () => {
    expect(placeOffered(tree, null)).toBeNull();
    expect(placeOffered(tree, 99)).toBeNull();
  });
});

describe('leftEmpty', () => {
  const electricite = aCategory(20, 'Électricité', { parent_id: 5 });
  const prises = aCategory(21, 'Prises', { parent_id: 20 });
  const podcast = aContentType('podcast', 'Podcast');
  const library = { tree: treeOf(maison, electricite, prises), types: [podcast] };
  const names = (
    created: { categories?: Category[]; types?: ContentType[] },
    main: number | null,
    contentType: string | null = null,
  ) =>
    leftEmpty(
      { categories: [], types: [], ...created },
      { filing: { main, others: [] }, contentType },
      library,
    );

  test('what was created and the item is not given, by name', () => {
    const created = { categories: [electricite], types: [podcast] };

    expect(names(created, 5)).toEqual(['Électricité', 'Podcast']);
    expect(names(created, 20)).toEqual(['Podcast']);
    expect(names(created, null, 'podcast')).toEqual(['Électricité']);
  });

  test('one that holds the category of the item has an item', () => {
    expect(names({ categories: [electricite, prises] }, 21)).toEqual([]);
    expect(names({ categories: [electricite, prises] }, 20)).toEqual(['Prises']);
  });

  test('one that left the library is not said to be there', () => {
    expect(names({ categories: [aCategory(30, 'Vélo')] }, null)).toEqual([]);
    expect(names({ types: [aContentType('radio', 'Radio')] }, null)).toEqual([]);
  });
});

test('isNameTaken reads the siblings given only, not those under them', () => {
  const tree = treeOf(maison, outils);

  expect(isNameTaken('outils', tree)).toBe(false);
  expect(isNameTaken('outils', tree[0]?.subcategories ?? [])).toBe(true);
  expect(isNameTaken('Outil', tree[0]?.subcategories ?? [])).toBe(false);
});

test('isNameTaken compares as the server does', () => {
  const siblings = [{ name: 'Ménage' }, { name: 'Java & Spring' }, { name: "Pâte d'amande" }];

  expect(isNameTaken('MENAGE', siblings)).toBe(true);
  expect(isNameTaken('java  & spring', siblings)).toBe(true);
  expect(isNameTaken('Pâte d’amande', siblings)).toBe(false);
});

describe('rootColour', () => {
  /** A root for each colour. */
  const coloured = (...colours: string[]) =>
    treeOf(
      ...colours.map((colour, index) =>
        aCategory(index + 1, `C${index}`, { color: colour, display_color: colour }),
      ),
    );
  const palette = CATEGORY_PALETTE.map(({ stored }) => stored);

  test('the first of the palette that no root has, whatever its case', () => {
    expect(rootColour([])).toBe(BLUE);
    expect(rootColour(coloured(BLUE, VIOLET))).toBe('#088187');
    expect(rootColour(coloured(VIOLET, '#3f71d3'))).toBe('#088187');
    expect(rootColour(coloured(VIOLET))).toBe(BLUE);
  });

  test('the least used once every one is, the first of those as little used', () => {
    expect(rootColour(coloured(...palette))).toBe(BLUE);
    expect(rootColour(coloured(...palette, BLUE, VIOLET))).toBe('#088187');
    expect(rootColour(coloured(...palette, ...palette.filter((each) => each !== '#32851B')))).toBe(
      '#32851B',
    );
  });

  test('a root without a colour of its own has the one it shows', () => {
    expect(rootColour(treeOf(aCategory(1, 'Santé', { display_color: BLUE })))).toBe(VIOLET);
  });

  test('neither a subcategory nor a colour outside the palette counts', () => {
    const child = aCategory(2, 'Dev', { parent_id: 1, color: BLUE, display_color: BLUE });

    expect(
      rootColour(
        treeOf(aCategory(1, 'Tech', { color: '#123456', display_color: '#123456' }), child),
      ),
    ).toBe(BLUE);
  });
});
