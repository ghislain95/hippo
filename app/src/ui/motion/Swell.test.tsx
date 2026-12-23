import { act, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Text } from 'react-native';

import { drawnStyle } from '@/testing/motion';
import { useReducedMotion } from '@/ui/useReducedMotion';

import { movements } from './movements';
import { Swell } from './Swell';

jest.unmock('react-native-reanimated');

function Tile({ count }: { count: number }) {
  // As the screen it is in, which read the setting of iOS before.
  useReducedMotion();
  return (
    <Swell testID="tile" count={count}>
      <Text>{count}</Text>
    </Swell>
  );
}

const advance = (ms: number) => act(async () => jest.advanceTimersByTime(ms));

/** The sizes of the tile, 16 ms apart, once `count` became `to`. */
async function sizes(from: number, to: number): Promise<number[]> {
  const { rerender } = await render(<Tile count={from} />);
  await advance(100);
  await rerender(<Tile count={to} />);
  const seen: number[] = [];
  for (let frame = 0; frame < 45; frame += 1) {
    await advance(16);
    seen.push(Number(drawnStyle(screen.getByTestId('tile')).transform?.[0]?.scale));
  }
  return seen;
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(false);
});

afterEach(() => jest.useRealTimers());

test('what receives a card grows once it is there, a little and once', async () => {
  const seen = await sizes(0, 1);
  const top = Math.max(...seen);
  const at = seen.indexOf(top);

  // What it receives gets there in 280 ms (`leave`): it is at its largest as it lands.
  expect(seen.slice(0, 6)).toEqual([1, 1, 1, 1, 1, 1]);
  expect(Math.abs((at + 1) * 16 - movements.leave.duration)).toBeLessThanOrEqual(32);
  expect(top).toBeGreaterThan(1.05);
  expect(top).toBeLessThanOrEqual(1.12);
  expect(seen.slice(0, at)).toEqual(seen.slice(0, at).toSorted((a, b) => a - b));
  expect(seen.slice(at)).toEqual(seen.slice(at).toSorted((a, b) => b - a));
  expect(seen.at(-1)).toBe(1);
});

test('a card taken back moves nothing, nor does anything with reduced motion', async () => {
  expect(new Set(await sizes(1, 0))).toEqual(new Set([1]));
  await screen.unmount();

  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
  expect(new Set(await sizes(0, 1))).toEqual(new Set([1]));
});
