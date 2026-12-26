// The icon of an action that was done, on the real engine of Reanimated (news-cards design D7, D13).
import { act, render, screen } from '@testing-library/react-native';
import { impactAsync } from 'expo-haptics';
import { AccessibilityInfo } from 'react-native';

import { drawnStyle, resetReducedMotion } from '@/testing/motion';
import { wait } from '@/testing/press';

import { aRun, Bar, setFontScale, touch } from './__fixtures__/actionBar';

jest.unmock('react-native-reanimated');
jest.mock('expo-haptics', () => ({
  ...jest.requireActual<typeof import('expo-haptics')>('expo-haptics'),
  impactAsync: jest.fn(async () => undefined),
}));

beforeEach(async () => {
  jest.useFakeTimers();
  jest.mocked(impactAsync).mockClear();
  resetReducedMotion();
  await setFontScale(1);
});

afterEach(async () => {
  await setFontScale();
  jest.useRealTimers();
});

const sizes = () =>
  screen
    .getAllByTestId('bar-action-icon', { includeHiddenElements: true })
    .map((icon) => Number(drawnStyle(icon).transform?.[0]?.scale));

/** The sizes of the four icons, 16 ms apart. */
async function filmed(frames = 40): Promise<number[][]> {
  const seen: number[][] = [];
  for (let frame = 0; frame < frames; frame += 1) {
    await wait(16);
    seen.push(sizes());
  }
  return seen;
}

test('An action done is felt once: its icon alone swells at once, and is back at its size', async () => {
  await render(<Bar run={aRun()} />);
  await wait(500);
  await touch('Garder, Arvenel');

  const seen = await filmed();

  const kept = seen.map(([first]) => first!);
  expect(Math.max(...kept)).toBeGreaterThan(1.05);
  expect(Math.max(...kept)).toBeLessThanOrEqual(1.12);
  // It waits for nothing that lands in it.
  expect(kept.slice(0, 3).some((size) => size > 1)).toBe(true);
  expect(kept.at(-1)).toBe(1);
  expect(new Set(seen.flatMap(([, ...others]) => others))).toEqual(new Set([1]));
  expect(impactAsync).toHaveBeenCalledTimes(1);
});

test('nor does it swell with reduced motion: the vibration alone', async () => {
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
  await render(<Bar run={aRun()} />);
  await wait(500);
  await touch('Garder, Arvenel');

  expect(new Set((await filmed()).flat())).toEqual(new Set([1]));
  expect(impactAsync).toHaveBeenCalledTimes(1);
});

test('done once another event is in front, it moves nothing there', async () => {
  let done: (value: boolean) => void = () => undefined;
  const run = aRun(() => new Promise((resolve) => (done = resolve)));
  const { rerender } = await render(<Bar run={run} storyKey="a" />);
  await wait(500);
  await touch('Garder, Arvenel');
  await rerender(<Bar run={run} storyKey="b" />);
  await act(async () => done(true));

  expect(new Set((await filmed()).flat())).toEqual(new Set([1]));
});
