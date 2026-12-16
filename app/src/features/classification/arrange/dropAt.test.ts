import { aimAt, boxesOf, dropAt, liftOver, sameAim, type RowBox } from './dropAt';

const box = (
  id: number,
  parentId: number | null,
  y: number,
  height: number,
  unfolded = false,
): RowBox => ({ id, parentId, depth: parentId === null ? 0 : 1, y, height, unfolded });

/** Tech (1), unfolded on Dev (2), two lines high, and IA (3), then Plantes (4). */
const BOXES = [
  box(1, null, 0, 100, true),
  box(2, 1, 100, 200),
  box(3, 1, 300, 50),
  box(4, null, 350, 100),
];
const NONE: ReadonlySet<number> = new Set();
const between = (parentId: number | null, before: number | null) => ({
  kind: 'between',
  parentId,
  before,
});
const onto = (parentId: number) => ({ kind: 'onto', parentId });

describe('dropAt', () => {
  test.each([
    ['above every row: before the first', -20, between(null, 1)],
    ['the top of a row: before it', 27, between(null, 1)],
    ['its middle starts at 28 %', 29, onto(1)],
    ['its middle ends at 72 %', 71, onto(1)],
    ['the bottom of an unfolded category: the first inside it', 73, between(1, 2)],
    ['the top of a higher row', 155, between(1, 2)],
    ['the middle of a higher row', 157, onto(2)],
    ['the bottom of a higher row: after it', 245, between(1, 3)],
    ['the bottom of the last inside another: after it', 349, between(1, null)],
    ['the bottom of the last root: after it', 449, between(null, null)],
    ['below every row: the last root', 450, between(null, null)],
    ['far below every row', 5_000, between(null, null)],
  ])('%s', (_name, y, place) => {
    expect(dropAt(y, BOXES, NONE)).toEqual(place);
  });

  test('the dragged row and those below it are no place', () => {
    const dragged = new Set([1, 2, 3]);

    for (const y of [10, 50, 90, 200, 320]) {
      expect(dropAt(y, BOXES, dragged)).toBeNull();
    }
    expect(dropAt(400, BOXES, dragged)).toEqual(onto(4));
  });

  test('after a row means before the next one that is not dragged', () => {
    expect(dropAt(245, BOXES, new Set([3]))).toEqual(between(1, null));
    expect(dropAt(90, BOXES, new Set([2]))).toEqual(between(1, 3));
  });

  test('nothing drawn is no place', () => {
    expect(dropAt(10, [], NONE)).toBeNull();
  });
});

describe('aimAt marks the place', () => {
  test.each([
    ['a line above the row, where its level starts', 110, { kind: 'line', y: 100, depth: 1 }],
    ['a frame on the row', 200, { kind: 'frame', y: 100, height: 200 }],
    ['a line one level further under an unfolded one', 90, { kind: 'line', y: 100, depth: 1 }],
    ['a line below the last row, where the roots start', 500, { kind: 'line', y: 450, depth: 0 }],
  ])('%s', (_name, y, mark) => {
    expect(aimAt(y, BOXES, NONE)?.mark).toEqual(mark);
  });
});

describe('liftOver keeps the copy of the row above the name it is dropped on', () => {
  test.each([
    ['by the height of the row under the finger', 50, 0, 100],
    ['by that of a higher row', 200, 100, 200],
    ['never lower again in the same drag: it would jump at each row', 320, 200, 200],
    ['as it was above and below every row', 900, 100, 100],
  ])('%s', (_name, y, before, lift) => {
    expect(liftOver(y, BOXES, before)).toBe(lift);
  });

  test('wherever the finger is on a row, the copy ends above it', () => {
    for (const { y, height } of BOXES) {
      for (const part of [0, 0.5, 0.99]) {
        const finger = y + part * height;
        expect(finger - liftOver(finger, BOXES, 0)).toBeLessThanOrEqual(y);
      }
    }
  });
});

describe('sameAim', () => {
  const at = (y: number) => aimAt(y, BOXES, NONE);

  test.each([
    ['the same part of a row', at(30), at(60), true],
    ['two parts of a row', at(10), at(60), false],
    // After Dev and before IA: one place, one line.
    ['the two sides of a limit', at(290), at(305), true],
    // Last under Tech, and above Plantes: the line starts elsewhere.
    ['the last inside another and the next root', at(349), at(355), false],
    ['no place', null, null, true],
    ['a place and none', at(30), null, false],
  ])('%s', (_name, a, b, same) => {
    expect(sameAim(a, b)).toBe(same);
  });
});

describe('boxesOf', () => {
  const rows = BOXES.slice(0, 2);
  const boxes = (...layouts: [number, { y: number; height: number }][]) =>
    boxesOf(rows, new Map(layouts), 60);

  test('places the rows in the content of the list', () => {
    expect(boxes([1, { y: 0, height: 50 }], [2, { y: 50.3, height: 60 }])).toEqual([
      { ...BOXES[0], y: 60, height: 50 },
      { ...BOXES[1], y: 110.3, height: 60 },
    ]);
  });

  test('waits for every row to say where it is', () => {
    expect(boxes([1, { y: 0, height: 50 }])).toBeNull();
  });

  test('waits while a row still says its place of before', () => {
    expect(boxes([1, { y: 0, height: 50 }], [2, { y: 80, height: 50 }])).toBeNull();
  });
});
