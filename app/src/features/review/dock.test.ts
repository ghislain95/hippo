import type { ReviewEntry } from '@/features/offline/queries';

import type { DeckCard } from './deck';
import { acrossOf, dockOf, goalIn, rootOf, type DockRoot } from './dock';

const root = (id: number): DockRoot => ({ id, display_icon: 'folder', display_color: '#3A5BC7' });
const TECH = 3;
const CUISINE = 9;
const JARDIN = 5;
/** The library, in the order of the user. */
const LIBRARY = [TECH, CUISINE, JARDIN].map(root);

/** An item filed there, its root first; none: in À trier. */
function entry(...path: number[]): ReviewEntry {
  const names = path.map((id) => ({ id, name: `Catégorie ${id}` }));
  const last = names.at(-1);
  return {
    category:
      last === undefined
        ? null
        : { ...last, color: '#3A5BC7', icon: 'folder', parents: names.slice(0, -1) },
  } as ReviewEntry;
}

/** The items of a review, a card each in the order given: where they are filed. */
function review(...paths: number[][]): [DeckCard[], Map<string, ReviewEntry>] {
  const ids = paths.map((_, index) => `item-${index}`);
  return [
    ids.map((id) => ({ kind: 'item', key: `item:${id}`, id })),
    new Map(paths.map((path, index) => [ids[index]!, entry(...path)])),
  ];
}

/** What the row shows: each root with its count. `coming`: the place of the card that aims at it. */
const shown = (
  [cards, entries]: [DeckCard[], Map<string, ReviewEntry>],
  front: number,
  { library = LIBRARY, most = 6, coming }: Partial<Options> = {},
) =>
  dockOf(
    cards,
    front,
    entries,
    library,
    most,
    coming === undefined ? undefined : cards[coming],
  ).map(({ id, passed }) => [id, passed]);
type Options = { library: DockRoot[]; most: number; coming: number };

describe('the row of the root categories that received a card', () => {
  const helm = [TECH, 7];
  const tatin = [CUISINE];
  const note: number[] = [];

  test.each<[string, number[][], number, number[][]]>([
    ['nothing passed', [note, helm, tatin], 0, []],
    ['an item of À trier passed counts nowhere', [note, helm, tatin], 1, []],
    ['an item counts for its root', [note, helm, tatin], 2, [[TECH, 1]]],
    [
      'every card passed',
      [note, helm, tatin],
      3,
      [
        [TECH, 1],
        [CUISINE, 1],
      ],
    ],
    ['two items of a root', [helm, [TECH], tatin], 2, [[TECH, 2]]],
    ['the deepest category too', [[TECH, 7, 12], tatin], 1, [[TECH, 1]]],
  ])('%s', (_, paths, front, row) => {
    expect(shown(review(...paths), front)).toEqual(row);
  });

  test('follows the order of the library, not the one of the cards', () => {
    expect(shown(review([JARDIN], tatin, helm), 3)).toEqual([
      [TECH, 1],
      [CUISINE, 1],
      [JARDIN, 1],
    ]);
  });

  test('a corrected item counts for its new root alone', () => {
    const [cards, entries] = review(helm, tatin);
    entries.set('item-0', entry(CUISINE));

    expect(shown([cards, entries], 1)).toEqual([[CUISINE, 1]]);
  });

  test('has no tile for the proposals, À trier alone, nor an item the copy cannot name', () => {
    const [cards, entries] = review(note);
    const all: DeckCard[] = [
      { kind: 'proposal', key: 'category:7' },
      ...cards,
      { kind: 'item', key: 'item:gone', id: 'gone' },
    ];

    expect(shown([all, entries], 3)).toEqual([]);
    for (const coming of [0, 1, 2]) {
      expect(shown([all, entries], 0, { coming })).toEqual([]);
    }
  });

  test('the one a card aims at is there too, at zero until it received it', () => {
    const cards = review(tatin, helm, [TECH]);

    expect(shown(cards, 1, { coming: 1 })).toEqual([
      [TECH, 0],
      [CUISINE, 1],
    ]);
    // On its way: counted, and still aimed at.
    expect(shown(cards, 2, { coming: 1 })).toEqual([
      [TECH, 1],
      [CUISINE, 1],
    ]);
    expect(shown(cards, 2, { coming: 2 })).toEqual([
      [TECH, 1],
      [CUISINE, 1],
    ]);
  });

  test('keeps the last ones that received a card when there are too many, in the same order', () => {
    const library = [1, 2, 3, 4].map(root);
    const cards = review([3], [1], [4], [3], [2]);
    const last = (front: number, most = 2) =>
      shown(cards, front, { library, most }).map(([id]) => id);

    expect(last(3)).toEqual([1, 4]);
    // 3 received one again: 1 received its own before.
    expect(last(4)).toEqual([3, 4]);
    expect(last(5)).toEqual([2, 3]);
    expect(last(5, 0)).toEqual([]);
  });

  test('the one aimed at takes the place of the one that received its card first', () => {
    const library = [1, 2, 3].map(root);
    const cards = review([2], [3], [1], [2]);

    expect(shown(cards, 2, { library, most: 2, coming: 2 })).toEqual([
      [1, 0],
      [3, 1],
    ]);
    // The row it is in once passed, without anything moving in between.
    expect(shown(cards, 3, { library, most: 2 })).toEqual([
      [1, 1],
      [3, 1],
    ]);
    // Left out before, with what it received.
    expect(shown(cards, 3, { library, most: 2, coming: 3 })).toEqual([
      [1, 1],
      [2, 1],
    ]);
  });

  test('the root of an item is the highest category above it', () => {
    expect([entry(TECH, 7, 12), entry(CUISINE), entry()].map(rootOf)).toEqual([
      TECH,
      CUISINE,
      null,
    ]);
  });
});

describe('where a card ends in its tile', () => {
  const row = { count: 3, size: 56, rowTop: 700 };
  const box = { width: 350, height: 500 };

  test.each([
    [0, -56],
    [1, 0],
    [2, 56],
  ])('its centre is the one of the tile %i', (index, x) => {
    const goal = goalIn(index, row, box, 200);

    expect(goal.x).toBe(x);
    // Where the tile itself is drawn.
    expect(acrossOf(index, row)).toBe(x);
    expect(goal.scale * box.width).toBe(28);
    // From the top of the cards to the middle of the row.
    expect(200 + goal.y + (goal.scale * box.height) / 2).toBeCloseTo(700 + 28);
  });
});
