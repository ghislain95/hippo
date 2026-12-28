// The rows that take another order (category-card design D3), on the real engine of Reanimated.
import { act, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Text } from 'react-native';

import { givenAnimation, resetReducedMotion } from '@/testing/motion';

import { MakesWay, type WayMade } from './MakesWay';
import { movements } from './movements';

jest.unmock('react-native-reanimated');

const row = (way: WayMade | null, pace: 'sheet' | 'makeWay' = 'makeWay') => (
  <MakesWay testID="row" way={way} pace={pace}>
    <Text>Maison</Text>
  </MakesWay>
);
const wait = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
/** Where the row comes from, and how long it takes; null at rest. */
const coming = () => {
  const given = givenAnimation(screen.getByTestId('row'));
  return given === null
    ? null
    : { from: Object.values(given.animationName as object)[0], ms: given.animationDuration };
};
const from = (translateY: number) => ({ transform: [{ translateY }] });

beforeEach(() => {
  resetReducedMotion();
  jest.useFakeTimers();
});
afterEach(() => jest.useRealTimers());

test('drawn for the first time, a row is at its place', async () => {
  await render(row({ from: 50 }));

  expect(coming()).toBeNull();
});

test('a row goes from its old place to the new one, then is at rest', async () => {
  const { rerender } = await render(row(null));
  await rerender(row({ from: -52 }));
  expect(coming()).toEqual({ from: from(-52), ms: 300 });

  await wait(movements.makeWay.duration);
  expect(coming()).toBeNull();
});

test('the same way asked twice plays twice', async () => {
  const { rerender } = await render(row(null, 'sheet'));
  for (let time = 0; time < 2; time += 1) {
    await rerender(row({ from: 52 }, 'sheet'));
    expect(coming()).toEqual({ from: from(52), ms: 420 });
    await wait(movements.sheet.duration);
    expect(coming()).toBeNull();
  }
});

test('a row that keeps its place finishes what it was doing', async () => {
  const { rerender } = await render(row(null));
  await rerender(row({ from: 52 }));
  await wait(100);
  await rerender(row(null));

  expect(coming()).toMatchObject({ from: from(52) });
});

test('with reduced motion it is at its new place at once', async () => {
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
  const { rerender } = await render(row(null));
  await wait(0);
  await rerender(row({ from: 52 }));

  expect(coming()).toBeNull();
});
