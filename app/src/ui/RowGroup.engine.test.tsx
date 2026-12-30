// The rows, the error and the note of a group that come and leave, with the real engine (fluid-changes
// design D3, D4).
import { act, render, screen, within } from '@testing-library/react-native';
import { Text, View } from 'react-native';

import { drawnStyle, resetReducedMotion } from '@/testing/motion';
import type { FakeView } from '@/testing/press';

import { FormSection } from './FormSection';
import { movements } from './motion/movements';
import { RowGroup } from './RowGroup';

jest.unmock('react-native-reanimated');

beforeEach(() => {
  jest.useFakeTimers();
  resetReducedMotion();
  jest
    .spyOn((View as unknown as { prototype: FakeView }).prototype, 'getBoundingClientRect')
    .mockReturnValue({ x: 0, y: 0, width: 300, height: 44 } as never);
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const pass = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
const over = async () => {
  await pass(movements.unfold.duration);
  await pass(50);
};
const hidden = { includeHiddenElements: true };
const group = (...names: string[]) => (
  <RowGroup title="Groupe">
    {names.map((name) => (
      <Text key={name}>{name}</Text>
    ))}
  </RowGroup>
);
const heightOf = (view: ReturnType<typeof screen.getByTestId>) =>
  (drawnStyle(view) as { height?: number | string }).height;
const rows = () => screen.queryAllByTestId('fold-row', hidden);
/** The hairline above each row. */
const lines = () => rows().map((row) => within(row).queryAllByTestId('row-line', hidden).length);

test('a row that leaves folds with its hairline; the first one that stays has none', async () => {
  await render(group('a', 'b', 'c'));
  expect(lines()).toEqual([0, 1, 1]);

  await screen.rerender(group('a', 'c'));
  await pass(80);
  expect(rows().map(heightOf)).toEqual(['auto', expect.any(Number), 'auto']);
  expect(lines()).toEqual([0, 1, 1]);
  expect(screen.queryByText('b')).toBeNull();
  await over();
  expect(lines()).toEqual([0, 1]);

  await screen.rerender(group('c'));
  await over();
  expect(lines()).toEqual([0]);
});

test('the only row takes the whole group with it, and brings it back', async () => {
  const surface = () => screen.queryByTestId('group-fold', hidden);
  await render(group('a'));
  await screen.rerender(group());
  await pass(80);
  expect(heightOf(surface()!)).toEqual(expect.any(Number));
  expect(screen.queryByText('a')).toBeNull();
  await over();
  expect(surface()).toBeNull();

  await screen.rerender(group('a'));
  await pass(80);
  expect(heightOf(surface()!)).toEqual(expect.any(Number));
  expect(screen.getByText('a')).toBeOnTheScreen();
});

test('several rows that come at once, as a first read brings them, are simply there', async () => {
  await render(group());
  await screen.rerender(group('a', 'b'));

  expect(heightOf(screen.getByTestId('group-fold'))).toBe('auto');
  expect(rows().map(heightOf)).toEqual(['auto', 'auto']);
});

test('an error unfolds under its group, then folds with what it said', async () => {
  const section = (error: string | null) => (
    <FormSection error={error}>
      <Text>Nom</Text>
    </FormSection>
  );
  await render(section(null));
  expect(screen.queryByTestId('fold')).toBeNull();

  await screen.rerender(section('Ce nom est déjà pris.'));
  await pass(80);
  expect(heightOf(screen.getByTestId('fold'))).toEqual(expect.any(Number));
  expect(screen.getByText('Ce nom est déjà pris.')).toBeOnTheScreen();
  await over();

  await screen.rerender(section(null));
  await pass(80);
  expect(screen.queryByText('Ce nom est déjà pris.')).toBeNull();
  expect(screen.getByText('Ce nom est déjà pris.', hidden)).toBeOnTheScreen();
  await over();
  expect(screen.queryByTestId('fold', hidden)).toBeNull();
});
