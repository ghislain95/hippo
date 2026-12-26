// What settles when it is told (news-cards design D10), on the real engine of Reanimated. How it does, and
// the card that a screen comes back into: `Landing.test.tsx`.
import { act, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { givenAnimation } from '@/testing/motion';

import { movements } from './movements';
import { Settling } from './Settling';

jest.unmock('react-native-reanimated');

const hidden = { includeHiddenElements: true };
const line = (count: number) => (
  <Settling count={count}>
    <Text>Les marées</Text>
  </Settling>
);

const wait = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
/** Whether the line gives way, and how many outlines leave it. */
const now = () => [
  givenAnimation(screen.getByTestId('landing-card', hidden)) !== null,
  screen.queryAllByTestId('landing-ring', hidden).length,
];
const REST = [false, 0];
const SETTLES = [true, 1];

beforeEach(() => jest.useFakeTimers());

afterEach(() => jest.useRealTimers());

test('a line drawn again, as its section unfolds, does not settle for what came back before', async () => {
  const { rerender } = await render(line(2));
  expect(now()).toEqual(REST);
  await rerender(line(2));
  await wait(1_000);
  expect(now()).toEqual(REST);

  await rerender(line(3));
  expect(now()).toEqual(SETTLES);
});

test('it settles once each time its count changes', async () => {
  const { rerender } = await render(line(0));
  for (const count of [1, 2]) {
    await rerender(line(count));
    expect(now()).toEqual(SETTLES);
    // Drawn again for something else, it does not start again.
    await wait(movements.ring.duration - 100);
    await rerender(line(count));
    await wait(100);
    expect(now()).toEqual(REST);
    await wait(5_000);
    expect(now()).toEqual(REST);
  }
});

test('it is at rest as soon as its count is 0', async () => {
  const { rerender } = await render(line(0));
  await rerender(line(1));
  expect(now()).toEqual(SETTLES);

  await rerender(line(0));
  expect(now()).toEqual(REST);
});
