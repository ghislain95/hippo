import { aCategory } from '@/features/offline/__fixtures__/builders';
import { categoryTree } from '@/features/offline/categoryTree';
import type { Filing } from '@/features/offline/itemCategories';

import { carriedOver, isFull, makeMain, moveTo, openFiling, sameFiling, toggle } from './filing';

const IA = 7;
const DEV = 1;
const MAISON = 5;
const CUISINE = 3;

const filed = (main: number | null, ...others: number[]): Filing => ({ main, others });
const named = (id: number) => ({ id, name: `C${id}` });
const entry = (main: number | null, ...others: number[]) => ({
  category:
    main === null
      ? null
      : { ...named(main), color: '#3A5BC7', icon: 'folder' as const, parents: [] },
  otherCategories: others.map(named),
});
/** Checks and unchecks categories, in order. */
const after = (filing: Filing, ...ids: number[]) => ids.reduce(toggle, filing);

describe('openFiling', () => {
  test('the main one, then the others in the order the copy gives them, the one of the tree', () => {
    expect(openFiling(entry(IA, DEV, MAISON))).toEqual(filed(IA, DEV, MAISON));
  });

  test('an item without category is in none', () => {
    expect(openFiling(entry(null))).toEqual(filed(null));
  });

  test('a main one the copy no longer holds gives its place to the first of the others', () => {
    expect(openFiling(entry(null, DEV, MAISON))).toEqual(filed(DEV, MAISON));
  });
});

describe('toggle', () => {
  test('the first one checked is the main one, each other one comes last', () => {
    expect(after(filed(null), IA, DEV, CUISINE)).toEqual(filed(IA, DEV, CUISINE));
  });

  test('unchecking another one leaves the main one', () => {
    expect(after(filed(IA, DEV, MAISON), DEV)).toEqual(filed(IA, MAISON));
  });

  test('unchecking the main one gives its place to the first of the others', () => {
    const opened = filed(IA, MAISON);
    const checked = after(opened, DEV, CUISINE);

    expect(after(checked, IA)).toEqual(filed(MAISON, DEV, CUISINE));
    expect(after(checked, IA, MAISON)).toEqual(filed(DEV, CUISINE));
    expect(after(checked, IA, MAISON, DEV)).toEqual(filed(CUISINE));
  });

  test('unchecking the last one leaves À trier', () => {
    expect(after(filed(IA), IA)).toEqual(filed(null));
  });

  test('a category checked again comes last', () => {
    expect(after(filed(IA, DEV, MAISON), DEV, DEV)).toEqual(filed(IA, MAISON, DEV));
  });
});

describe('makeMain', () => {
  test('exchanges the two, the former main one first among the others', () => {
    expect(makeMain(filed(IA, DEV, MAISON), MAISON)).toEqual(filed(MAISON, IA, DEV));
  });

  test('unchecking the new main one brings the former one back', () => {
    expect(after(makeMain(filed(IA, DEV), DEV), DEV)).toEqual(filed(IA));
  });

  test('one that is not among the others changes nothing', () => {
    expect(makeMain(filed(IA, DEV), CUISINE)).toEqual(filed(IA, DEV));
    expect(makeMain(filed(IA, DEV), IA)).toEqual(filed(IA, DEV));
  });
});

describe('moveTo', () => {
  test('takes the place of the main one, which leaves; the others stay', () => {
    expect(moveTo(filed(IA, DEV, MAISON), CUISINE)).toEqual(filed(CUISINE, DEV, MAISON));
    expect(moveTo(filed(IA), CUISINE)).toEqual(filed(CUISINE));
  });

  test('exchanged with the main one when the item was already in it: none leaves', () => {
    expect(moveTo(filed(IA, DEV, MAISON), MAISON)).toEqual(filed(MAISON, IA, DEV));
  });

  test('the main one touched again changes nothing', () => {
    expect(moveTo(filed(IA, DEV), IA)).toEqual(filed(IA, DEV));
  });

  test('an item in À trier goes there', () => {
    expect(moveTo(filed(null), CUISINE)).toEqual(filed(CUISINE));
  });

  test('an item in as many categories as the server takes still moves', () => {
    const others = Array.from({ length: 50 }, (_, index) => 100 + index);

    expect(moveTo(filed(IA, ...others), CUISINE)).toEqual(filed(CUISINE, ...others));
  });
});

test('fifty others are the most the server takes', () => {
  const others = Array.from({ length: 50 }, (_, index) => 100 + index);

  expect(isFull(filed(IA, ...others.slice(1)))).toBe(false);
  expect(isFull(filed(IA, ...others))).toBe(true);
});

test('sameFiling: the others are a set, whatever their order', () => {
  expect(sameFiling(filed(IA, DEV, MAISON), filed(IA, MAISON, DEV))).toBe(true);
  expect(sameFiling(filed(IA, DEV), filed(DEV, IA))).toBe(false);
  expect(sameFiling(filed(IA, DEV), filed(IA))).toBe(false);
  expect(sameFiling(filed(null), filed(null))).toBe(true);
});

describe('carriedOver', () => {
  const treeOf = (...ids: number[]) =>
    categoryTree(
      ids.map((id) => {
        const category = aCategory(id, `C${id}`);
        return { ...category, row: JSON.stringify(category) };
      }),
    );

  test('everything stays while the copy holds it, at any level', () => {
    const child = { ...aCategory(DEV, 'Dev', { parent_id: IA }) };
    const tree = categoryTree(
      [aCategory(IA, 'IA'), child, aCategory(MAISON, 'Maison')].map((category) => ({
        ...category,
        row: JSON.stringify(category),
      })),
    );
    const filing = filed(DEV, MAISON);

    expect(carriedOver(filing, { before: filed(IA), now: filed(IA), tree })).toEqual(filing);
    expect(carriedOver(filed(null), { before: filed(IA), now: filed(IA), tree })).toEqual(
      filed(null),
    );
  });

  test('one checked since and deleted leaves alone, the main one giving its place', () => {
    const item = { before: filed(IA), now: filed(IA) };

    expect(carriedOver(filed(DEV, MAISON, IA), { ...item, tree: treeOf(IA, MAISON) })).toEqual(
      filed(MAISON, IA),
    );
    expect(carriedOver(filed(IA, DEV, MAISON), { ...item, tree: treeOf(IA, MAISON) })).toEqual(
      filed(IA, MAISON),
    );
  });

  test('a filing left without any goes back to that of the item, unless it was emptied by hand', () => {
    const item = { before: filed(IA), now: filed(IA, MAISON) };

    expect(carriedOver(filed(DEV), { ...item, tree: treeOf(IA, MAISON) })).toEqual(
      filed(IA, MAISON),
    );
    expect(carriedOver(filed(DEV, CUISINE), { ...item, tree: treeOf(IA, MAISON) })).toEqual(
      filed(IA, MAISON),
    );
    expect(carriedOver(filed(null), { ...item, tree: treeOf(IA, MAISON) })).toEqual(filed(null));
  });

  test('the main one of the item merged elsewhere gives its place to the one it went into', () => {
    const tree = treeOf(DEV, MAISON, CUISINE);

    // Into one it was not in, then into one of its others.
    expect(carriedOver(filed(IA, MAISON), { before: filed(IA), now: filed(DEV), tree })).toEqual(
      filed(DEV, MAISON),
    );
    expect(
      carriedOver(filed(CUISINE, IA, MAISON), {
        before: filed(IA, MAISON),
        now: filed(MAISON),
        tree,
      }),
    ).toEqual(filed(CUISINE, MAISON));
  });

  test('another one merged elsewhere too, while it is the only one', () => {
    const tree = treeOf(IA, MAISON, CUISINE);

    expect(
      carriedOver(filed(IA, DEV), { before: filed(IA, DEV), now: filed(IA, MAISON), tree }),
    ).toEqual(filed(IA, MAISON));
    // Two gone and two come: which is which is not known.
    expect(
      carriedOver(filed(IA, DEV, 8), {
        before: filed(IA, DEV, 8),
        now: filed(IA, MAISON, CUISINE),
        tree,
      }),
    ).toEqual(filed(IA));
  });

  test('one unchecked before it was merged does not come back', () => {
    const tree = treeOf(DEV, MAISON);

    expect(carriedOver(filed(MAISON), { before: filed(IA), now: filed(DEV), tree })).toEqual(
      filed(MAISON),
    );
  });
});
