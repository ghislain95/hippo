// Which rows of a list fold and unfold (fluid-changes): one thing done moves, another list does not.
import { act, renderHook } from '@testing-library/react-native';

import type { LibraryEntry } from '@/features/offline/queries';
import { MOST_MOVED } from '@/ui/motion/foldedRows';

import type { ListRow } from './useList';
import { useShownRows } from './useShownRows';

const row = (key: string): ListRow => ({
  key,
  band: null,
  entry: {} as LibraryEntry,
  first: false,
  last: false,
});
const rowsOf = (...keys: string[]) => keys.map(row);
const many = (count: number, from = 0) => Array.from({ length: count }, (_, i) => String(from + i));

const show = (...keys: string[]) =>
  renderHook((list: { rows: ListRow[]; asked: string }) => useShownRows(list), {
    initialProps: { rows: rowsOf(...keys), asked: 'all' },
  });
type Shown = Awaited<ReturnType<typeof show>>['result'];
const told = (result: Shown) =>
  result.current.rows.map(
    ({ key, open, appears }) => `${key}${open ? '' : ' leaves'}${appears ? ' comes' : ''}`,
  );

test('the rows of a list just opened are simply there', async () => {
  const { result } = await show('a', 'b');
  expect(told(result)).toEqual(['a', 'b']);
});

test('one that leaves folds where it was, and is then gone', async () => {
  const { result, rerender } = await show('a', 'b', 'c');
  await rerender({ rows: rowsOf('a', 'c'), asked: 'all' });
  expect(told(result)).toEqual(['a', 'b leaves', 'c']);

  await act(async () => result.current.onSettled('b', false));
  expect(told(result)).toEqual(['a', 'c']);
});

test('one given back before it is gone takes its place again, and nothing removes it', async () => {
  const { result, rerender } = await show('a', 'b');
  await rerender({ rows: rowsOf('a'), asked: 'all' });
  await rerender({ rows: rowsOf('a', 'b'), asked: 'all' });
  // The end of the movement that was turned back.
  await act(async () => result.current.onSettled('b', false));

  expect(told(result)).toEqual(['a', 'b']);
});

test('the last row folds with the title of its band, and what comes after unfolds', async () => {
  const { result, rerender } = await show('band', 'a');
  await rerender({ rows: [], asked: 'all' });
  expect(told(result)).toEqual(['band leaves', 'a leaves']);

  await act(async () => {
    result.current.onSettled('band', false);
    result.current.onSettled('a', false);
  });
  await rerender({ rows: rowsOf('band', 'b'), asked: 'all' });
  expect(told(result)).toEqual(['band comes', 'b comes']);
});

test('another filter is there at once', async () => {
  const { result, rerender } = await show('a', 'b');
  await rerender({ rows: rowsOf('b', 'c'), asked: 'pinned' });
  expect(told(result)).toEqual(['b', 'c']);
});

test('A sync that brings a lot does not move', async () => {
  const { result, rerender } = await show('a', 'b', 'c');
  await rerender({ rows: rowsOf('a', 'b', 'c', ...many(MOST_MOVED + 1)), asked: 'all' });
  expect(told(result)).toEqual(['a', 'b', 'c', ...many(MOST_MOVED + 1)]);
});

test('a row that settles as the list changes does not bring the rows of before back', async () => {
  const { result, rerender } = await show('a', 'b', 'c');
  await rerender({ rows: rowsOf('a', 'c'), asked: 'all' });
  await act(async () => {
    result.current.onSettled('b', false);
    void rerender({ rows: rowsOf('a', 'c', 'd'), asked: 'all' });
  });

  expect(told(result)).toEqual(['a', 'c', 'd comes']);
});
