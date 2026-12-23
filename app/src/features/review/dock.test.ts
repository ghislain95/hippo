import type { ReviewEntry } from '@/features/offline/queries';

import type { DeckCard } from './deck';
import { dockOf, goalIn, rootOf, type DockRoot } from './dock';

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

/** What the row shows: each root with its count. */
const shown = (
  [cards, entries]: [DeckCard[], Map<string, ReviewEntry>],
  front: number,
  library = LIBRARY,
  most = 6,
) => dockOf(cards, front, entries, library, most).map(({ id, passed }) => [id, passed]);

describe('the row of the root categories of a review', () => {
  const helm = [TECH, 7];
  const tatin = [CUISINE];
  const note: number[] = [];

  test.each([
    ['nothing passed', [note, helm, tatin], 0, [0, 0]],
    ['an item of À trier passed counts nowhere', [note, helm, tatin], 1, [0, 0]],
    ['an item counts for its root', [note, helm, tatin], 2, [1, 0]],
    ['every card passed', [note, helm, tatin], 3, [1, 1]],
    ['two items of a root', [helm, [TECH], tatin], 2, [2, 0]],
    ['the deepest category too', [[TECH, 7, 12], tatin], 1, [1, 0]],
  ])('%s', (_, paths, front, [tech, cuisine]) => {
    expect(shown(review(...paths), front)).toEqual([
      [TECH, tech],
      [CUISINE, cuisine],
    ]);
  });

  test('follows the order of the library, not the one of the cards', () => {
    expect(shown(review([JARDIN], tatin, helm), 1)).toEqual([
      [TECH, 0],
      [CUISINE, 0],
      [JARDIN, 1],
    ]);
  });

  test('a corrected item counts for its new root', () => {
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
  });

  test('keeps those that receive most cards when there are too many, in the same order', () => {
    const library = [1, 2, 3, 4].map(root);
    const cards = review([1], [2], [2], [3], [4], [4]);

    expect(shown(cards, 0, library, 2)).toEqual([
      [2, 0],
      [4, 0],
    ]);
    // As many: the first of the library.
    expect(shown(review([1], [2], [3]), 0, library, 2).map(([id]) => id)).toEqual([1, 2]);
    expect(shown(cards, 0, library, 0)).toEqual([]);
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
    expect(goal.scale * box.width).toBe(28);
    // From the top of the cards to the middle of the row.
    expect(200 + goal.y + (goal.scale * box.height) / 2).toBeCloseTo(700 + 28);
  });
});
