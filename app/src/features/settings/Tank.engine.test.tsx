// The water of a tank, with the real engine (bare-screens design D5).
import { act, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Dimensions, Text } from 'react-native';

import { drawnStyle, resetReducedMotion } from '@/testing/motion';
import { waveUnit } from '@/ui/art/Wave';
import { movements } from '@/ui/motion/movements';

import { Tank } from './Tank';
import { FULL, waterAt } from './tankWater';

jest.unmock('react-native-reanimated');

beforeEach(() => {
  jest.useFakeTimers();
  resetReducedMotion();
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const pass = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
const tank = (level: number) => (
  <Tank
    testID="tank"
    figure={<Text>7</Text>}
    caption="à ranger cette nuit"
    label="File de la nuit : 7 éléments"
    level={level}
    water="night"
    sea="middle"
    moves={false}
  />
);
/** Where its water is drawn. */
const water = () => drawnStyle(screen.getByTestId('tank-water')).transform;
const at = (filled: number) => {
  const { percent, points } = waterAt(filled, waveUnit(Dimensions.get('window')));
  return [{ translateY: `${percent}%` }, { translateY: points }];
};
const points = () => Number(water()![1]!.translateY);

test('The water rises to its level, then goes to the next from where it is', async () => {
  const { rerender } = await render(tank(0.5));
  expect(water()).toEqual(at(0));

  await pass(movements.swell.duration / 2);
  expect(points()).toBeLessThan(at(0)[1]!.translateY as number);
  expect(points()).toBeGreaterThan(at(0.5)[1]!.translateY as number);
  await pass(movements.swell.duration);
  expect(water()).toEqual(at(0.5));

  await rerender(tank(1));
  expect(water()).toEqual(at(0.5));
  await pass(movements.swell.duration + 50);
  expect(water()).toEqual(at(FULL));
});

test('With reduced motion, the water is at its level at once', async () => {
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
  const { rerender } = await render(tank(0.5));
  await pass(20);
  expect(water()).toEqual(at(0.5));

  await rerender(tank(0.25));
  await pass(20);
  expect(water()).toEqual(at(0.25));
});
