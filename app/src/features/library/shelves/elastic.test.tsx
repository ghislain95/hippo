// The shelves that a fast scroll stretches (living-library design D2), on the app's real routes, with the
// real engine of Reanimated.
import { AccessibilityInfo } from 'react-native';

import { drawnStyle, resetReducedMotion } from '@/testing/motion';
import '@/ui/motion/elastic';
// What Aujourd'hui, mounted under the library, gives to the bricks of the shelves.
import '@/features/today/usePageScroll';
import '@/ui/art/InkThread';
import '@/ui/motion/ElasticReveal';
import '@/ui/motion/Parted';
import '@/ui/motion/scroll';
import './Shore';

// After what is above, which has the real engine by then: `renderApp` loads a library that puts the
// mock back for what is loaded after it.
import { act } from 'expo-router/testing-library';
import { aCategory, anItem } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import {
  inLibraryList,
  press,
  pressTab,
  renderApp,
  scrollCommands,
  scrollTo as tellScroll,
  settle,
  typeSearch,
} from '@/testing/renderApp';

import {
  blocks,
  followShelves,
  HEADER,
  layOutShelves,
  lowerBy,
  resetWindow,
  setWindow,
  WINDOW,
} from './__fixtures__/laidOut';

jest.unmock('react-native-reanimated');

let scrollTo: ReturnType<typeof followShelves>;

/** Twelve roots on six lines, the first one with something under it, and a sea at the end. */
async function showShelves({ unfolded = false } = {}) {
  await setWindow();
  scrollTo = followShelves();
  await renderApp({
    content: {
      categories: [
        ...Array.from({ length: 12 }, (_, i) =>
          aCategory(i + 1, `Racine ${i + 1}`, { position: i }),
        ),
        aCategory(20, 'Dessous', { parent_id: 1 }),
      ],
      items: Array.from({ length: 30 }, (_, i) => anItem({ title: `Tarte ${i}`, category_id: 2 })),
    },
  });
  await pressTab('library');
  if (unfolded) {
    await press(tile('Racine 1'));
  }
  return layOutShelves();
}

const tile = (name: string) =>
  inLibraryList().getByRole('button', { name: new RegExp(`^${name}, `) });
const moves = () => blocks().map(lowerBy);
const pass = (ms: number) => act(async () => jest.advanceTimersByTime(ms));

/** Scrolls from a place to another at a speed, in points a second, an event of iOS every 16 ms. */
async function throwList(from: number, to: number, speed: number, each = () => {}) {
  const step = (speed * 16) / 1_000;
  const events = Math.floor(Math.abs(to - from) / step);
  for (let event = 0; event <= events; event += 1) {
    await scrollTo(from + Math.sign(to - from) * step * event);
    each();
  }
}

beforeEach(resetReducedMotion);

afterEach(async () => {
  jest.restoreAllMocks();
  await resetWindow();
  await tearDown();
});

describe('The shelves are stretched by a fast scroll', () => {
  test('The blocks spread and never overlap', async () => {
    const laid = await showShelves({ unfolded: true });
    expect(laid.map(({ block }) => String(block.props.testID))).toEqual([
      ...['shelves-top', 'shelf-part', 'tiles-heading', 'tile-line', 'tile-panel'],
      ...Array.from({ length: 5 }, () => 'tile-line'),
      // « Nouvelle catégorie », the help, the sea.
      ...['shelf-part', 'shelf-part', 'shore'],
    ]);

    let distance = 0;
    let furthest = 0;
    const expectSpread = () => {
      const inSight = laid.flatMap(({ block, top, height }) => {
        const place = HEADER + top - distance;
        return place < WINDOW.height && place + height > 0 ? [lowerBy(block)] : [];
      });
      expect(inSight.length).toBeGreaterThan(2);
      inSight
        .slice(1)
        .forEach((move, index) => expect(move).toBeGreaterThanOrEqual(inSight[index]!));
      inSight.forEach((move) => expect(Math.abs(move)).toBeLessThanOrEqual(34));
      furthest = Math.max(furthest, ...inSight.map(Math.abs));
    };
    const end = 1_100;
    for (const [from, to] of [
      [0, end],
      [end, 0],
    ] as const) {
      furthest = 0;
      const step = Math.sign(to - from) * 48;
      for (distance = from; (to - distance) * step >= 0; distance += step) {
        await scrollTo(distance);
        expectSpread();
      }
      // Seen, and not a hair.
      expect(furthest).toBeGreaterThan(20);
      await pass(500);
    }
  });

  test('The blocks are back once the scroll stops', async () => {
    await showShelves();
    await throwList(0, 900, 3_000);
    expect(Math.max(...moves().map(Math.abs))).toBeGreaterThan(15);

    await pass(500);

    expect(new Set(moves())).toEqual(new Set([0]));
    const written = () =>
      blocks().map((block) => (block.props.jestAnimatedStyle as { value: object }).value);
    const before = written();
    await pass(1_000);
    written().forEach((style, index) => expect(style).toBe(before[index]));
  });

  test('A slow scroll does not spread them', async () => {
    await showShelves();
    await throwList(0, 60, 60, () =>
      moves().forEach((move) => expect(Math.abs(move)).toBeLessThanOrEqual(1)),
    );
  });

  test('A jump of the list does not spread them', async () => {
    await showShelves();
    await typeSearch('tarte');
    await settle();
    await throwList(0, 2_000, 1_000);
    await tellScroll(2_000 - HEADER);
    await pass(700);
    scrollCommands();

    await typeSearch('');
    await settle();
    // Sent to its top at once, which iOS then tells.
    expect(scrollCommands().length).toBeGreaterThan(0);
    await layOutShelves();
    await scrollTo(0);

    for (let ms = 0; ms < 300; ms += 20) {
      expect(new Set(moves())).toEqual(new Set([0]));
      await pass(20);
    }
  });

  test('The results of a search are not stretched', async () => {
    await showShelves();
    await typeSearch('tarte');
    await settle();

    // Back to the line of the sync, still over the results.
    await throwList(1_200, 0, 3_000, () => expect(new Set(moves())).toEqual(new Set([0])));
    expect(blocks().map((block) => String(block.props.testID))).toEqual(['shelves-top']);
  });

  test('A line spreads and makes room at once', async () => {
    await showShelves();
    await throwList(0, 500, 3_000);
    await pass(60);
    const lines = () => inLibraryListLines().map((line) => drawnStyle(line));
    expect(lines().some((line) => lineMove(line) !== 0)).toBe(true);

    await press(tile('Racine 5'));
    await pass(600);

    // Its line stays, the ones beside go 34 points away, each further a quarter less.
    expect(lines().map(lineMove)).toEqual([-25.5, -34, 0, 34, 25.5, 19.125]);
  });

  test('The shelves are one block with reduced motion', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    await showShelves();
    await throwList(0, 900, 3_000, () => expect(new Set(moves())).toEqual(new Set([0])));
  });

  test('pulled below its top, the list spreads nothing', async () => {
    await showShelves();
    await throwList(0, -200, 3_000, () => expect(new Set(moves())).toEqual(new Set([0])));
  });
});

const inLibraryListLines = () => blocks().filter((block) => block.props.testID === 'tile-line');
const lineMove = ({ transform = [] }: ReturnType<typeof drawnStyle>) =>
  (Object.assign({}, ...transform) as { translateY: number }).translateY + 0;
