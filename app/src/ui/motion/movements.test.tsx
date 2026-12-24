// The spring of the app (motion-foundation design D2), on the real engine of Reanimated, and what a
// decoration does in its place (art-direction design D6).
import { act, render, screen } from '@testing-library/react-native';
import { useEffect } from 'react';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { drawnStyle, swingAt } from '@/testing/motion';

import { ambientOf, settleSpring } from './movements';

jest.unmock('react-native-reanimated');

/** Let go at 100 points of its place, thrown towards it. */
function Thrown({ velocity }: { velocity: number }) {
  const offset = useSharedValue(100);
  useEffect(() => offset.set(withSpring(0, { ...settleSpring, velocity })), [offset, velocity]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: offset.get() }] }));
  return <Animated.View testID="thrown" style={style} />;
}

afterEach(() => jest.useRealTimers());

test.each([0, -3_000])(
  'thrown at %d points a second, it settles without a bounce',
  async (velocity) => {
    jest.useFakeTimers();
    await render(<Thrown velocity={velocity} />);
    const places: number[] = [];
    for (let frame = 0; frame < 60; frame += 1) {
      await act(async () => jest.advanceTimersByTime(16));
      places.push(drawnStyle(screen.getByTestId('thrown')).transform?.[0]?.translateX ?? NaN);
    }

    expect(places[0]).toBeGreaterThan(0);
    expect(Math.min(...places)).toBeGreaterThanOrEqual(0);
    expect(places.at(-1)).toBe(0);
  },
);

test.each([
  ['halfway between its two ends', 0.5, 3_500],
  ['at one of them', 0, 4_500],
  ['halfway, a whole number of times in a minute', 0.5, 3_000],
] as const)('a decoration at rest %s starts and ends there', (_, rest, duration) => {
  const movement = ambientOf({ from: { scale: 1 }, to: { scale: 2 }, duration, rest });
  expect(movement.animationDirection).toBe('alternate');
  expect(swingAt(movement, 0)).toBe(rest);
  expect(swingAt(movement, 60_000)).toBe(rest);

  // It ends a second before the minute at least: the timer that takes it away never cuts it.
  const { animationDelay: delay, animationIterationCount: count } = movement;
  const over = Number(count) * duration + Number(delay);
  expect(over).toBeLessThanOrEqual(59_000);
  expect(over).toBeGreaterThan(50_000);
});
