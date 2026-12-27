// What a scroll carries without ever jumping (living-dive design D3), on the real engine of Reanimated.
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import Animated, { makeMutable, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

import { drawnStyle } from '@/testing/motion';

import { useCarried } from './useCarried';

jest.unmock('react-native-reanimated');

let distance: SharedValue<number>;

/** Streams by -900 once touched. */
function Carried() {
  const { way: carried, stream } = useCarried(distance);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: carried.get() }] }));
  return <Animated.View testID="carried" style={style} onTouchEnd={() => stream(-900)} />;
}

const way = () => drawnStyle(screen.getByTestId('carried')).transform![0]!.translateY!;
const frames = (count: number) => act(async () => jest.advanceTimersByTime(16 * count));
const scrollTo = async (y: number) => {
  await act(async () => distance.set(y));
  await frames(1);
};

beforeEach(async () => {
  jest.useFakeTimers();
  distance = makeMutable(300);
  await render(<Carried />);
  await frames(1);
});
afterEach(() => jest.useRealTimers());

test('it goes as the scroll does, and is at 0 wherever it starts', async () => {
  expect(way()).toBe(0);
  await scrollTo(340);
  expect(way()).toBe(40);
  await scrollTo(290);
  expect(way()).toBe(-10);
  await frames(60);
  expect(way()).toBe(-10);
});

test('a list sent elsewhere moves it by what a fast finger does, no more', async () => {
  await scrollTo(9_000);
  expect(way()).toBe(60);
  await scrollTo(0);
  expect(way()).toBe(0);
});

test('a stream moves it with the scroll still, and adds up with it', async () => {
  await fireEvent(screen.getByTestId('carried'), 'touchEnd', {});
  await frames(10);
  const [some, before] = [way(), distance.get()];
  expect(some).toBeLessThan(0);
  expect(some).toBeGreaterThan(-900);

  await scrollTo(before + 20);
  await frames(80);
  expect(way()).toBe(-880);
});
