import { aCategory } from '@/features/offline/__fixtures__/builders';
import {
  categoryTree,
  flattenTree,
  pathOf,
  type CategoryRow,
} from '@/features/offline/categoryTree';

import {
  arrangementOf,
  drafted,
  droppedMoves,
  EMPTY_DRAFT,
  nameTaken,
  placed,
  type Draft,
} from './draft';

/** A category of the copy: its id, its name, where it is, its position. */
function row(
  id: number,
  name: string,
  parentId: number | null = null,
  position: number | null = null,
): CategoryRow {
  const category = aCategory(id, name, { parent_id: parentId, position });
  return {
    id,
    parent_id: parentId,
    name,
    color: null,
    display_color: category.display_color,
    row: JSON.stringify(category),
  };
}

const onto = (parentId: number | null) => ({ kind: 'onto', parentId }) as const;
const between = (parentId: number | null, before: number | null) =>
  ({ kind: 'between', parentId, before }) as const;

type Step = [number, ReturnType<typeof onto> | ReturnType<typeof between>];

/** The draft once each category went to its place, in order. */
const after = (rows: CategoryRow[], ...steps: Step[]): Draft =>
  steps.reduce((draft, [id, place]) => placed(rows, draft, id, place) ?? draft, EMPTY_DRAFT);
/** What the screen draws of a draft: the paths, in order. */
const shown = (rows: CategoryRow[], draft: Draft) =>
  flattenTree(categoryTree(drafted(rows, draft))).map(({ category, parents }) =>
    pathOf(category, parents),
  );

const CUISINE = row(2, 'Cuisine');
const MAISON = row(4, 'Maison');
const PLANTES = row(5, 'Plantes');
const TECH = row(9, 'Tech');
const DEV = row(1, 'Dev', 9);
const IA = row(3, 'IA', 9);

describe('placed', () => {
  test.each<[string, CategoryRow[], Step[], string[], ReturnType<typeof arrangementOf>]>([
    [
      'between two others',
      [CUISINE, PLANTES, TECH],
      [[9, between(null, 2)]],
      ['Tech', 'Cuisine', 'Plantes'],
      { orders: [{ parent_id: null, category_ids: [9, 2, 5] }] },
    ],
    [
      'between two others of another level',
      [PLANTES, TECH, DEV, IA],
      [[5, between(9, 3)]],
      ['Tech', 'Tech › Dev', 'Tech › Plantes', 'Tech › IA'],
      {
        moves: [{ category_id: 5, parent_id: 9 }],
        orders: [{ parent_id: 9, category_ids: [1, 5, 3] }],
      },
    ],
    [
      'first inside another',
      [PLANTES, TECH, DEV, IA],
      [[5, between(9, 1)]],
      ['Tech', 'Tech › Plantes', 'Tech › Dev', 'Tech › IA'],
      {
        moves: [{ category_id: 5, parent_id: 9 }],
        orders: [{ parent_id: 9, category_ids: [5, 1, 3] }],
      },
    ],
    [
      'onto one whose siblings were never arranged: by name',
      [CUISINE, MAISON, row(6, 'Bricolage', 4), row(7, 'Ménage', 4)],
      [[2, onto(4)]],
      ['Maison', 'Maison › Bricolage', 'Maison › Cuisine', 'Maison › Ménage'],
      { moves: [{ category_id: 2, parent_id: 4 }] },
    ],
    [
      'onto one whose siblings are arranged: last',
      [row(6, 'Actus', null, 4), TECH, row(1, 'Dev', 9, 2), row(3, 'IA', 9, 1)],
      [[6, onto(9)]],
      ['Tech', 'Tech › IA', 'Tech › Dev', 'Tech › Actus'],
      { moves: [{ category_id: 6, parent_id: 9 }] },
    ],
    [
      'last of the roots',
      [CUISINE, TECH, DEV],
      [
        [2, between(null, null)],
        [1, between(null, null)],
      ],
      ['Tech', 'Cuisine', 'Dev'],
      {
        moves: [{ category_id: 1, parent_id: null }],
        orders: [{ parent_id: null, category_ids: [9, 2, 1] }],
      },
    ],
    [
      'a category moved twice: its last place only',
      [CUISINE, MAISON, PLANTES, TECH],
      [
        [5, onto(4)],
        [5, onto(9)],
      ],
      ['Cuisine', 'Maison', 'Tech', 'Tech › Plantes'],
      { moves: [{ category_id: 5, parent_id: 9 }] },
    ],
    [
      'siblings arranged, then one of them leaves',
      [CUISINE, MAISON, PLANTES, TECH],
      [
        [9, between(null, 2)],
        [5, onto(4)],
      ],
      ['Tech', 'Cuisine', 'Maison', 'Maison › Plantes'],
      {
        moves: [{ category_id: 5, parent_id: 4 }],
        orders: [{ parent_id: null, category_ids: [9, 2, 4] }],
      },
    ],
    [
      'a category and the one above it swap their places',
      [TECH, DEV, row(6, 'Java', 1)],
      [
        [1, between(null, null)],
        [9, onto(1)],
      ],
      ['Dev', 'Dev › Java', 'Dev › Tech'],
      {
        moves: [
          { category_id: 9, parent_id: 1 },
          { category_id: 1, parent_id: null },
        ],
      },
    ],
  ])('%s', (_name, rows, steps, tree, arrangement) => {
    const draft = after(rows, ...steps);

    expect(shown(rows, draft)).toEqual(tree);
    expect(arrangementOf(rows, draft)).toEqual(arrangement);
  });

  test.each<[string, CategoryRow[], Step[]]>([
    [
      'above another, then back below it',
      [CUISINE, TECH],
      [
        [9, between(null, 2)],
        [9, between(null, null)],
      ],
    ],
    [
      'under another, then back among the roots never arranged',
      [CUISINE, MAISON, TECH],
      [
        [2, onto(4)],
        [2, onto(null)],
      ],
    ],
    [
      'out of arranged siblings, then back to its place',
      [TECH, row(3, 'IA', 9, 1), row(1, 'Dev', 9, 2)],
      [
        [3, onto(null)],
        [3, between(9, 1)],
      ],
    ],
    ['onto the one it is already under', [TECH, DEV, IA], [[1, onto(9)]]],
    ['between its own neighbours', [CUISINE, MAISON, TECH], [[4, between(null, 9)]]],
    ['onto itself', [TECH, DEV], [[9, onto(9)]]],
    ['onto one below it', [TECH, DEV, row(6, 'Java', 1)], [[9, onto(6)]]],
    ['between those below it', [TECH, DEV], [[9, between(9, 1)]]],
    ['onto one that is gone', [TECH, DEV], [[1, onto(40)]]],
  ])('what changes nothing, or was put back, is no change: %s', (_name, rows, steps) => {
    const draft = after(rows, ...steps);

    expect(shown(rows, draft)).toEqual(shown(rows, EMPTY_DRAFT));
    expect(arrangementOf(rows, draft)).toBeNull();
  });
});

test.each<[string, number, ReturnType<typeof onto> | ReturnType<typeof between>]>([
  ['itself', 9, onto(9)],
  ['below itself', 9, onto(6)],
  ['between those below it', 9, between(9, 1)],
  ['under a category that is gone', 1, onto(40)],
  ['a category that is gone, anywhere', 40, onto(null)],
])('there is no such place: %s', (_name, id, place) => {
  expect(placed([TECH, DEV, row(6, 'Java', 1)], EMPTY_DRAFT, id, place)).toBeNull();
});

describe('a move that the copy now makes a loop is dropped', () => {
  // Plantes dropped onto Maison, while another phone put Maison under Plantes.
  test.each([
    ['the moved one first', 5, 4],
    ['the moved one last', 4, 5],
  ])('%s', (_name, moved, into) => {
    const before = [row(moved, 'Plantes'), row(into, 'Maison'), CUISINE, TECH];
    const draft = after(before, [moved, onto(into)], [9, between(null, 2)]);
    const now = [row(moved, 'Plantes'), row(into, 'Maison', moved), CUISINE, TECH];

    expect(shown(now, draft)).toEqual(['Tech', 'Cuisine', 'Plantes', 'Plantes › Maison']);
    expect(droppedMoves(now, draft)).toEqual([moved]);
    expect(arrangementOf(now, draft)).toEqual({
      orders: [{ parent_id: null, category_ids: [9, 2] }],
    });
  });

  test('of two moves in the loop, the last made is dropped, and it alone', () => {
    const before = [CUISINE, MAISON, PLANTES, TECH];
    // Maison moved first, then again last.
    const draft = after(before, [4, onto(9)], [2, onto(4)], [4, onto(5)]);
    const now = [CUISINE, MAISON, row(5, 'Plantes', 2), TECH];

    expect(droppedMoves(now, draft)).toEqual([4]);
    expect(shown(now, draft)).toEqual([
      'Maison',
      'Maison › Cuisine',
      'Maison › Cuisine › Plantes',
      'Tech',
    ]);
  });

  test('a loop of the copy alone drops no move', () => {
    const draft = after([CUISINE, MAISON, TECH], [2, onto(4)]);
    const now = [CUISINE, row(4, 'Maison', 9), row(9, 'Tech', 4)];

    expect(droppedMoves(now, draft)).toEqual([]);
    expect(arrangementOf(now, draft)).toEqual({ moves: [{ category_id: 2, parent_id: 4 }] });
  });

  test('the next change forgets it: it does not come back by itself', () => {
    const draft = after([MAISON, PLANTES, TECH], [5, onto(4)]);
    const now = [row(4, 'Maison', 5), PLANTES, TECH];
    const next = placed(now, draft, 4, onto(9));

    expect(next && shown(now, next)).toEqual(['Plantes', 'Tech', 'Tech › Maison']);
  });
});

describe('the draft over a copy that changed', () => {
  const rows = [CUISINE, MAISON, PLANTES, TECH];
  const draft = after(rows, [9, between(null, 2)], [5, onto(4)]);

  test('a newcomer comes last where the user arranged, and is not sent', () => {
    const now = [...rows, row(7, 'Actus')];

    expect(shown(now, draft)).toEqual(['Tech', 'Cuisine', 'Maison', 'Maison › Plantes', 'Actus']);
    expect(arrangementOf(now, draft)?.orders).toEqual([
      { parent_id: null, category_ids: [9, 2, 4] },
    ]);
  });

  test('a category gone leaves the rest', () => {
    const now = [CUISINE, MAISON, TECH];

    expect(shown(now, draft)).toEqual(['Tech', 'Cuisine', 'Maison']);
    expect(droppedMoves(now, draft)).toEqual([5]);
    expect(arrangementOf(now, draft)).toEqual({
      orders: [{ parent_id: null, category_ids: [9, 2, 4] }],
    });
  });

  test('a move towards a parent that is gone is dropped', () => {
    const now = [CUISINE, PLANTES, TECH];

    expect(shown(now, draft)).toEqual(['Tech', 'Cuisine', 'Plantes']);
    expect(droppedMoves(now, draft)).toEqual([5]);
    expect(arrangementOf(now, draft)).toEqual({
      orders: [{ parent_id: null, category_ids: [9, 2] }],
    });
  });

  test('an order under a parent that is gone is dropped', () => {
    const under = [TECH, DEV, IA];
    const swapped = after(under, [3, between(9, 1)]);

    expect(arrangementOf([DEV, IA], swapped)).toBeNull();
  });

  test('a category listed that another phone moved elsewhere stays there', () => {
    const now = [row(2, 'Cuisine', 9), MAISON, PLANTES, TECH];

    expect(shown(now, draft)).toEqual(['Tech', 'Tech › Cuisine', 'Maison', 'Maison › Plantes']);
  });

  test('what the copy now holds is no change', () => {
    const now = [
      row(2, 'Cuisine', null, 2),
      row(4, 'Maison', null, 3),
      row(5, 'Plantes', 4),
      row(9, 'Tech', null, 1),
    ];

    expect(shown(now, draft)).toEqual(shown(rows, draft));
    expect(droppedMoves(now, draft)).toEqual([]);
    expect(arrangementOf(now, draft)).toBeNull();
  });
});

describe('nameTaken', () => {
  const rows = [
    row(1, 'Dev'),
    row(6, 'Outils', 1),
    MAISON,
    row(7, ' outils', 4),
    PLANTES,
    row(8, 'Outils'),
  ];

  test.each<[string, Step[], number, number | null, boolean]>([
    ['a name already there, accents, case and spaces aside', [], 6, 4, true],
    ['among the roots', [], 6, null, true],
    ['no one of that name there', [], 6, 5, false],
    ['the siblings it has already', [], 6, 1, false],
    ['the other one left', [[7, onto(5)]], 6, 4, false],
    ['the other one arrived', [[7, onto(5)]], 6, 5, true],
  ])('%s', (_name, steps, id, parentId, taken) => {
    expect(nameTaken(rows, after(rows, ...steps), id, parentId)).toBe(taken);
  });
});
