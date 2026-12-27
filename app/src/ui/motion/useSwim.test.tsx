// Where the wave of a body that swims is (living-dive design D5), on the real engine of Reanimated.
import { act, render, screen } from '@testing-library/react-native';
import Animated, { makeMutable, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

import { drawnStyle } from '@/testing/motion';

import { AT_REST } from './sway';
import { useSwim } from './useSwim';

jest.unmock('react-native-reanimated');

let way: SharedValue<number>;

function Swimmer({ moves }: { moves: boolean }) {
  const phase = useSwim(way, { beat: 100, moves });
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: phase.get() }] }));
  return <Animated.View testID="swimmer" style={style} />;
}

const phase = () => drawnStyle(screen.getByTestId('swimmer')).transform![0]!.translateY! - AT_REST;
const advance = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
const goTo = async (y: number) => {
  await act(async () => way.set(y));
  await advance(16);
};

beforeEach(() => {
  jest.useFakeTimers();
  way = makeMutable(0);
});
afterEach(() => jest.useRealTimers());

test('one stroke by so many points, and back the same way', async () => {
  await render(<Swimmer moves={false} />);
  await goTo(25);
  expect(phase()).toBeCloseTo(Math.PI / 2);
  await goTo(100);
  expect(phase()).toBeCloseTo(2 * Math.PI);
  await goTo(25);
  expect(phase()).toBeCloseTo(Math.PI / 2);
  await advance(3_000);
  expect(phase()).toBeCloseTo(Math.PI / 2);
});

test('it swims in its place while it moves, stops as it is, and goes on from there', async () => {
  await render(<Swimmer moves />);
  await advance(1_200);
  const half = phase();
  expect(half).toBeCloseTo(Math.PI, 0);
  // The scroll adds up with it.
  await act(async () => way.set(50));
  await advance(16);
  expect(phase() - half).toBeCloseTo(Math.PI, 0);

  const before = phase();
  await screen.rerender(<Swimmer moves={false} />);
  await advance(2_000);
  const stopped = phase();
  // Neither on, nor back to a shape of its own.
  expect(Math.abs(stopped - before)).toBeLessThan(0.1);

  await screen.rerender(<Swimmer moves />);
  await advance(16);
  expect(Math.abs(phase() - stopped)).toBeLessThan(0.1);
  await advance(400);
  expect(phase()).toBeGreaterThan(stopped);
});
