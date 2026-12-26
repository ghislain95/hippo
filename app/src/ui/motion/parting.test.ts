// Which way each neighbour of a tile that opens goes, and how far (cards-that-open design D6), pure. What
// tells it: `useParting.test.tsx`; what plays it on the shelves: `features/library/shelves/parting.test.tsx`.
import { partingOf, placeOf } from './parting';

/** The left tile of the third line, and the right one. */
const LEFT = { line: 2, column: 0 };
const RIGHT = { line: 2, column: 1 };

test('the tile beside goes to its own side, and the one touched nowhere', () => {
  expect(partingOf({ line: 2, column: 1 }, LEFT)).toEqual({ x: 28, y: 0 });
  expect(partingOf({ line: 2, column: 0 }, RIGHT)).toEqual({ x: -28, y: 0 });
  for (const touched of [LEFT, RIGHT]) {
    expect(partingOf(touched, touched)).toBeNull();
    // Nor its line, which would take it along.
    expect(partingOf({ line: 2 }, touched)).toBeNull();
  }
});

test('the lines above go up and those below down, a quarter less for each line further', () => {
  const ways = [0, 1, 2, 3, 4, 5].map((line) => partingOf({ line }, LEFT));

  expect(ways).toEqual([
    { x: 0, y: -25.5 },
    { x: 0, y: -34 },
    null,
    { x: 0, y: 34 },
    { x: 0, y: 25.5 },
    { x: 0, y: 34 * 0.75 ** 2 },
  ]);
  // The same whichever tile of the line is touched.
  expect([0, 1, 2, 3, 4, 5].map((line) => partingOf({ line }, RIGHT))).toEqual(ways);
});

test('a tile of another line goes with its line, never twice', () => {
  for (const line of [0, 1, 3, 4]) {
    expect([0, 1].map((column) => partingOf({ line, column }, LEFT))).toEqual([null, null]);
  }
});

test('what a line unfolds goes with it, and down under the line touched', () => {
  const under = [0, 1, 2, 3, 4].map((line) => partingOf({ line, under: true }, LEFT));

  expect(under).toEqual([
    ...[0, 1].map((line) => partingOf({ line }, LEFT)),
    { x: 0, y: 34 },
    ...[3, 4].map((line) => partingOf({ line }, LEFT)),
  ]);
});

test('alone on its line, a tile parts the lines only', () => {
  const parts = [0, 1, 2].map((line) => [
    partingOf({ line }, { line: 1, column: 0 }),
    partingOf({ line, column: 0 }, { line: 1, column: 0 }),
  ]);

  expect(parts).toEqual([
    [{ x: 0, y: -34 }, null],
    [null, null],
    [{ x: 0, y: 34 }, null],
  ]);
});

test('a tile is found by its category, wherever it is now, and nowhere once it has gone', () => {
  const lines = [[9, 5], [3, 7], [4]];

  expect([9, 7, 4].map((id) => placeOf(lines, id))).toEqual([
    { line: 0, column: 0 },
    { line: 1, column: 1 },
    { line: 2, column: 0 },
  ]);
  expect([placeOf(lines, 12), placeOf(lines, null), placeOf([], 9)]).toEqual([null, null, null]);
});
