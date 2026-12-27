// What a swimmer leaves behind it (living-dive design D5), on the real engine of Reanimated.
import { act, render, screen } from '@testing-library/react-native';
import Animated, { makeMutable, type SharedValue } from 'react-native-reanimated';

import { drawnStyle, watchWrites } from '@/testing/motion';

import { useBubble, useWake, WAKE, type Wake } from './useWake';

jest.unmock('react-native-reanimated');

const HEIGHT = 150;
/** Straight down, then to the other side. */
const LINE = [
  { y: 0, x: 300 },
  { y: 1_000, x: 300 },
  { y: 1_200, x: 80 },
];

let distance: SharedValue<number>;
let seen: SharedValue<boolean>;

function Swimmer() {
  const wake = useWake(distance, HEIGHT, { line: LINE, seen });
  return Array.from({ length: WAKE.bubbles }, (_, rank) => (
    <Bubble key={rank} wake={wake} rank={rank} />
  ));
}

function Bubble({ wake, rank }: { wake: Wake; rank: number }) {
  return <Animated.View testID="bubble" style={useBubble(wake, rank)} />;
}

const advance = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
const scrollTo = async (y: number) => {
  await act(async () => distance.set(y));
  await advance(16);
};
/** By steps of a finger that goes slowly. */
const scrollBy = async (way: number) => {
  for (let step = 0; step < Math.abs(way) / 6; step += 1) {
    await scrollTo(distance.get() + 6 * Math.sign(way));
  }
};

const read = (bubble: ReturnType<typeof screen.getByTestId>) => {
  const { opacity = 1, transform = [] } = drawnStyle(bubble);
  const { translateX, translateY } = Object.assign({}, ...transform) as Record<string, number>;
  return { opacity, x: translateX!, y: translateY! };
};
/** The bubbles seen, each with its place under the bar. */
const bubbles = () =>
  screen
    .getAllByTestId('bubble')
    .map(read)
    .filter(({ opacity }) => opacity > 0);

beforeEach(async () => {
  jest.useFakeTimers();
  distance = makeMutable(0);
  seen = makeMutable(true);
  await render(<Swimmer />);
  await advance(16);
});
afterEach(() => jest.useRealTimers());

test('nothing is left before it swims', () => {
  expect(bubbles()).toEqual([]);
});

test('going down, bubbles stay above it on the line, leave with the page and are gone in a second', async () => {
  await scrollBy(90);
  const left = bubbles();
  expect(left.length).toBeGreaterThan(1);
  for (const { x, y } of left) {
    expect(x).toBe(300);
    expect(y).toBeLessThanOrEqual(HEIGHT);
    expect(y).toBeGreaterThan(HEIGHT - 90 - 14);
  }

  // Held by the page: as it goes up, so do they, whatever they rise by themselves.
  const highest = Math.min(...left.map(({ y }) => y));
  await scrollBy(12);
  expect(Math.min(...bubbles().map(({ y }) => y))).toBeLessThan(highest - 11);

  await advance(1_000);
  expect(bubbles()).toEqual([]);
});

test('going up, they are left under it', async () => {
  await scrollBy(600);
  await advance(1_000);
  await scrollBy(-90);
  const left = bubbles();
  expect(left.length).toBeGreaterThan(1);
  // The last one has only started to rise.
  expect(Math.max(...left.map(({ y }) => y))).toBeGreaterThan(HEIGHT + 30);
  expect(left.every(({ y }) => y > HEIGHT - 14)).toBe(true);
});

test('they are on the line where it goes across', async () => {
  await scrollBy(1_000);
  const across = bubbles().map(({ x }) => x);
  expect(across.length).toBeGreaterThan(1);
  expect(across.every((x) => x < 300 && x > 80)).toBe(true);
});

test.each([6, 20, 22, 25])(
  'none is taken back while it is seen, %s points an image',
  async (step) => {
    /** Each view, seen or not, with its place in the page. */
    const each = () =>
      screen.getAllByTestId('bubble').map((bubble) => {
        const { x, y, opacity } = read(bubble);
        return { x, opacity, inPage: y + distance.get() };
      });
    let before = each();
    let takenBack = 0;
    for (let y = step; y < 900; y += step) {
      await scrollTo(y);
      const now = each();
      now.forEach(({ opacity, inPage }, index) => {
        const last = before[index]!;
        // It only rises by itself: lower in the page, it was put where the swimmer is now.
        if (opacity > 0 && inPage > last.inPage + 1 && last.opacity > 0) {
          takenBack += 1;
          expect(last.opacity).toBeLessThan(0.2);
        }
      });
      before = now;
    }
    expect(before.some(({ opacity }) => opacity > 0.5)).toBe(true);
    // It does happen, where it goes the fastest that they are left at.
    expect(takenBack > 0).toBe(step >= WAKE.every);
  },
);

test('it rises by itself, a little, and fades', async () => {
  await scrollBy(48);
  const [first] = bubbles();
  await advance(300);
  const [later] = bubbles();
  expect(first!.y - later!.y).toBeGreaterThan(3);
  expect(first!.y - later!.y).toBeLessThan(15);
  expect(later!.opacity).toBeLessThan(first!.opacity);
});

test('nothing is written for those that are gone, nor where nothing is seen', async () => {
  const written = watchWrites(screen.container);
  await scrollBy(90);
  // Those that are seen go with the page.
  expect(written()).toContain('bubble');
  await advance(1_000);
  await act(async () => seen.set(false));
  written();
  for (let image = 0; image < 20; image += 1) {
    await scrollBy(6);
    expect(written()).toEqual([]);
  }
});

test('nothing is left where nobody saw it pass, nor where the page was sent', async () => {
  await act(async () => seen.set(false));
  await scrollBy(300);
  expect(bubbles()).toEqual([]);

  await act(async () => seen.set(true));
  await scrollTo(5_000);
  expect(bubbles()).toEqual([]);
  await advance(100);
  expect(bubbles()).toEqual([]);
});
