// The spring of the app (motion-foundation design D2), on the real engine of Reanimated.
import { act, render, screen } from '@testing-library/react-native';
import { useEffect } from 'react';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { drawnStyle } from '@/testing/motion';

import { settleSpring } from './movements';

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
