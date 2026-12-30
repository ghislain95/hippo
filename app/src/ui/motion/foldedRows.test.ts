import { movedBetween, rowsAfter, type FoldedRow } from './foldedRows';

const after = (before: FoldedRow<string>[], items: string, still = false) =>
  rowsAfter(before, [...items], (item) => item, still);
const first = (items: string) => after([], items, true);
/** `b-` leaves, `b+` comes. */
const told = (rows: FoldedRow<string>[]) =>
  rows.map(({ key, open, appears }) => `${key}${open ? (appears ? '+' : '') : '-'}`).join(' ');

test('a row that leaves stays after the one it followed, the first one included', () => {
  expect(told(after(first('abcd'), 'ac'))).toBe('a b- c d-');
  expect(told(after(first('abc'), 'bc'))).toBe('a- b c');
});

test('a row that comes unfolds, and one that leaves meanwhile still folds', () => {
  const left = after(first('abc'), 'ac');
  expect(told(after(left, 'acd'))).toBe('a b- c d+');
});

test('a row that comes back is there again', () => {
  expect(told(after(after(first('abc'), 'ac'), 'abc'))).toBe('a b c');
});

test('rows in another order are drawn in that order', () => {
  expect(told(after(first('abc'), 'cab'))).toBe('c a b');
  expect(told(after(first('abcd'), 'cad'))).toBe('c a b- d');
});

test('the first row and the last one move; a list read at once does not', () => {
  expect(told(after([], 'a'))).toBe('a+');
  expect(told(after(first('a'), ''))).toBe('a-');
  expect(told(after([], 'abc'))).toBe('a b c');
});

test('another list, or a still one, is there at once', () => {
  expect(told(after(first('abc'), 'xyz'))).toBe('x y z');
  expect(told(after(first('abc'), 'ab', true))).toBe('a b');
});

test('the rows moved are those one list has and not the other', () => {
  const moved = (before: string, now: string) =>
    movedBetween([...before], [...now], (item) => item);
  expect(moved('ab', 'bcd')).toBe(3);
  expect(moved('ab', 'ba')).toBe(0);
});
