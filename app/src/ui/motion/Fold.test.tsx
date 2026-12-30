// What unfolds and folds in place, with the real engine (fluid-changes design D1).
import { act, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Text, View } from 'react-native';

import type { FakeView } from '@/testing/press';
import { drawnStyle, resetReducedMotion } from '@/testing/motion';

import { Fold } from './Fold';
import { FoldRows } from './FoldRows';
import { movements } from './movements';

jest.unmock('react-native-reanimated');

const HEIGHT = 200;

beforeEach(() => {
  jest.useFakeTimers();
  resetReducedMotion();
  jest
    .spyOn((View as unknown as { prototype: FakeView }).prototype, 'getBoundingClientRect')
    .mockReturnValue({ x: 0, y: 0, width: 300, height: HEIGHT } as never);
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const pass = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
/** Until it is over, and the image after, which React then draws. */
const over = async (ms: number) => {
  await pass(ms);
  await pass(50);
};
type Drawn = { height?: number | string; marginTop?: number; marginBottom?: number };
const fold = (name = 'fold') => {
  const view = screen.queryByTestId(name, { includeHiddenElements: true });
  return view === null ? null : (drawnStyle(view) as Drawn);
};
const height = () => fold()?.height;
/** What it holds, which fades and slides as it moves. */
const inside = () => drawnStyle(screen.getByText('Dev', { includeHiddenElements: true }).parent!);

const { unfold, fold: folds } = movements;
const shown = (open: boolean, props: object = {}) => (
  <Fold open={open} {...props}>
    <Text>Dev</Text>
  </Fold>
);

test('What is open at the opening is simply there', async () => {
  await render(shown(true));
  expect(height()).toBe('auto');
});

test('What unfolds grows to its height', async () => {
  const { rerender } = await render(shown(false));
  expect(fold()).toBeNull();

  await rerender(shown(true));
  expect(height()).toBe(0);
  // There for VoiceOver from its first image.
  expect(screen.getByText('Dev')).toBeOnTheScreen();
  await pass(unfold.duration / 3);
  expect(height()).toBeGreaterThan(HEIGHT / 2);
  expect(height()).toBeLessThan(HEIGHT);
  await over(unfold.duration);
  expect(height()).toBe('auto');
});

test('What folds leaves with what it held', async () => {
  const onSettled = jest.fn();
  const { rerender } = await render(shown(true, { onSettled }));
  onSettled.mockClear();

  await rerender(
    <Fold open={false} onSettled={onSettled}>
      {null}
    </Fold>,
  );
  await pass(folds.duration / 3);

  expect(height()).toBeLessThan(HEIGHT / 2);
  expect(height()).toBeGreaterThan(0);
  expect(screen.queryByText('Dev')).toBeNull();
  expect(screen.getByText('Dev', { includeHiddenElements: true })).toBeTruthy();
  expect(onSettled).not.toHaveBeenCalled();
  await over(folds.duration);
  expect(fold()).toBeNull();
  expect(onSettled.mock.calls).toEqual([[false]]);
});

test('A touch halfway takes it back from where it is', async () => {
  const onSettled = jest.fn();
  const { rerender } = await render(shown(false, { onSettled }));
  await rerender(shown(true, { onSettled }));
  await pass(60);
  const halfway = Number(height());
  onSettled.mockClear();

  await rerender(shown(false, { onSettled }));
  expect(Number(height())).toBeCloseTo(halfway, 0);
  await pass(32);
  expect(Number(height())).toBeLessThan(halfway);
  await over(folds.duration);

  expect(fold()).toBeNull();
  expect(onSettled.mock.calls).toEqual([[false]]);
});

test('the gap of its parent comes with it, and the room of a shadow takes none', async () => {
  const { rerender } = await render(shown(false, { gap: 12, bleed: 16 }));
  await rerender(shown(true, { gap: 12, bleed: 16 }));
  expect(fold()).toMatchObject({ marginTop: -12 });
  await over(unfold.duration);
  expect(Math.abs(Number(fold()!.marginTop))).toBe(0);
  expect(fold()!.marginBottom).toBe(-16);
});

test.each([
  'What is unfolded with reduced motion is there at once',
  'What is told to be still is there at once',
])('%s', async (why) => {
  const isStill = why.includes('still');
  if (!isStill) {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
  }
  const props = { still: isStill };
  const { rerender } = await render(shown(false, props));
  await act(async () => undefined);
  await rerender(shown(true, props));
  expect(height()).toBe('auto');
  await rerender(shown(false, props));
  expect(fold()).toBeNull();
});

test('told to be there at once while it closes, it is whole and stays so', async () => {
  const { rerender } = await render(shown(true));
  await rerender(shown(false));
  await pass(80);
  await rerender(shown(true, { still: true }));
  await over(folds.duration);

  expect(height()).toBe('auto');
  expect(inside().opacity).toBe(1);
});

test('the surface it is a part of is drawn under it only while it moves', async () => {
  const card = { ground: { backgroundColor: 'white' } };
  const ground = () => screen.queryByTestId('fold-ground', { includeHiddenElements: true });
  const { rerender } = await render(shown(true, card));
  expect(ground()).toBeNull();

  await rerender(shown(false, card));
  await pass(80);
  expect(ground()).toHaveStyle({ backgroundColor: 'white' });
});

describe('rows', () => {
  const list = (...names: string[]) => (
    <FoldRows>
      {names.map((name) => (
        <Text key={name}>{name}</Text>
      ))}
    </FoldRows>
  );
  const names = () =>
    screen
      .getAllByText(/./, { includeHiddenElements: true })
      .map(({ props }) => String(props.children));
  const heights = () =>
    screen
      .getAllByTestId('fold-row', { includeHiddenElements: true })
      .map((row) => (drawnStyle(row) as Drawn).height);

  test('the first ones are simply there', async () => {
    await render(list('a', 'b'));
    expect(heights()).toEqual(['auto', 'auto']);
  });

  test('A row that leaves folds in its place', async () => {
    const { rerender } = await render(list('a', 'b', 'c'));
    await rerender(list('a', 'c'));
    await pass(80);
    expect(names()).toEqual(['a', 'b', 'c']);
    expect(heights()).toEqual(['auto', expect.any(Number), 'auto']);
    expect(screen.queryByText('b')).toBeNull();
    await over(folds.duration);
    expect(names()).toEqual(['a', 'c']);
  });

  test('A row that comes unfolds in its place', async () => {
    const { rerender } = await render(list('a', 'c'));
    await rerender(list('a', 'b', 'c'));
    await pass(80);
    expect(heights()).toEqual(['auto', expect.any(Number), 'auto']);
    await over(unfold.duration);
    expect(heights()).toEqual(['auto', 'auto', 'auto']);
  });

  test('A row that comes back while it leaves stays', async () => {
    const { rerender } = await render(list('a', 'b'));
    await rerender(list('a'));
    await pass(80);
    await rerender(list('a', 'b'));
    await over(unfold.duration);
    expect(names()).toEqual(['a', 'b']);
    expect(heights()).toEqual(['auto', 'auto']);
  });

  test('Another list is there at once', async () => {
    const { rerender } = await render(list('a', 'b'));
    await rerender(list('c', 'd', 'e'));
    expect(names()).toEqual(['c', 'd', 'e']);
    expect(heights()).toEqual(['auto', 'auto', 'auto']);
  });
});
