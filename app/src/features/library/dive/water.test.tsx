// What lives in the water of « Plonger »: the rays of the first metres and the dust (living-dive delta,
// design D2, D3), on the app's real routes and on the real engine of Reanimated.
import { AccessibilityInfo, useColorScheme } from 'react-native';

import { drawnStyle, givenAnimation } from '@/testing/motion';
import { followNativeScroll } from '@/testing/nativeScroll';

import '@/ui/motion/scroll';
import '@/ui/motion/useCarried';

import './DiveScene';
import './DiveWater';
import './Rays';
import './useArrived';
import './useJump';
import './useLight';

// After what is above, which has the real engine by then: `renderApp` loads a library that puts the
// mock back for what is loaded after it.
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { fireEvent } from 'expo-router/testing-library';
import { inTop, scrollCommands, settle, styleOf, within } from '@/testing/renderApp';

import { BAR, scrollDive, setWindow, several, showDive, WINDOW } from './__fixtures__/dive';
import { RAYS, waterOf } from './light';

jest.unmock('react-native-reanimated');

/** React Native's own reading of a gradient: one it does not understand is dropped, with no error. */
const { default: readGradient } = jest.requireActual<{
  default: (value: string) => {
    type: string;
    position: { left: string; top: string };
    size: { x: string; y: string };
    colorStops: { color: unknown }[];
  }[];
}>('react-native/Libraries/StyleSheet/processBackgroundImage');

const hidden = { includeHiddenElements: true };
const page = () => inTop('library');
const allDrawn = (testID: string) => page().getAllByTestId(testID, hidden);

/** Twelve stops of three cards, one a month: deeper than any ray. */
const YEAR = Array.from({ length: 12 }, (_, month) =>
  several(3, `2025-${String(12 - month).padStart(2, '0')}-10T10:00:00`),
).flat();

let scrollNative: (y: number, ms?: number) => Promise<void>;

const show = async (size?: { width?: number; fontScale?: number }) => {
  scrollNative = followNativeScroll();
  return showDive({ content: { items: YEAR } }, size);
};

/** Scrolls as iOS does, slowly: what follows it on the UI thread, then the list. */
const scrollTo = async (y: number) => {
  await scrollNative(y, 1_000);
  await scrollDive(y);
};

/**
 * Chooses a far period in the menu, and gives what `read` tells at each image of the second that follows:
 * iOS says that the list is there an image after it was sent.
 */
const leapTo = async <Seen,>(
  period: string,
  { from, to }: { from: number; to: number },
  read: () => Seen,
): Promise<Seen[]> => {
  scrollCommands();
  await fireEvent.press(page().getByRole('button', { name: period }));
  const seen = [read()];
  let at = from;
  for (let image = 0; image < 60; image += 1) {
    await scrollNative(at);
    seen.push(read());
    at = scrollCommands().length > 0 ? to : at;
  }
  expect(at).toBe(to);
  return seen;
};

const reduceMotion = () =>
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);

/**
 * How much of the rays is seen through their veil, and how far they are moved. Those under the bar and
 * those of the page are one drawing, with one style: jest tells it of the last one only.
 */
const raysDrawn = () => ({
  left: 1 - drawnStyle(allDrawn('dive-veil').at(-1)!).opacity!,
  up: Object.assign({}, ...(drawnStyle(allDrawn('dive-rays').at(-1)!).transform ?? []))
    .translateY as number,
});

beforeEach(() => {
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(false);
  jest.mocked(useColorScheme).mockReturnValue('light');
});

afterEach(async () => {
  jest.restoreAllMocks();
  await setWindow();
  await tearDown();
});

describe('Rays of light cross the first metres', () => {
  test('The rays fade on the way down', async () => {
    await show();
    const steps = Array.from({ length: 18 }, (_, step) => step * 100);
    const down: ReturnType<typeof raysDrawn>[] = [];
    for (const y of steps) {
      await scrollTo(y);
      down.push(raysDrawn());
    }

    expect(down[0]).toEqual({ left: 1, up: -0 });
    expect(down.at(-1)!.left).toBe(0);
    down.slice(1).forEach(({ left, up }, step) => {
      const before = down[step]!;
      if (before.left === 0) {
        return;
      }
      expect(left).toBeLessThan(before.left);
      expect(up).toBeLessThan(before.up);
      // Slower than the page, that went up by 100.
      expect(before.up - up).toBeLessThan(50);
    });

    for (const y of steps.toReversed()) {
      await scrollTo(y);
    }
    expect(raysDrawn()).toEqual(down[0]);
  });

  test('the same five are drawn behind the page and under the bar, each cut at its edges', async () => {
    await show();

    const drawings = ['dive-water', 'dive-strip'].map((testID) =>
      within(allDrawn(testID)[0]!).getAllByTestId('dive-ray', hidden).map(styleOf),
    );
    expect(drawings[0]).toHaveLength(5);
    expect(drawings[1]).toEqual(drawings[0]);
    expect(styleOf(allDrawn('dive-strip')[0]!)).toMatchObject({ height: BAR, overflow: 'hidden' });
    // As the screen comes in from the side, they would be drawn over the one it covers.
    expect(styleOf(allDrawn('dive-water')[0]!).overflow).toBe('hidden');
  });

  test('a ray is gone on its sides and at its foot by its own ink, and is only ever moved', async () => {
    await show();
    const surface = waterOf('light');
    for (const ray of allDrawn('dive-ray')) {
      const [gradient, ...others] = readGradient(String(styleOf(ray).backgroundImage));
      expect(others).toEqual([]);
      expect(gradient).toMatchObject({
        type: 'radial-gradient',
        position: { left: '50%', top: '0%' },
        size: { x: '50%', y: '100%' },
      });
    }
    await scrollTo(400);
    // iOS draws a gradient again at each change of its opacity: what makes them paler is over them, of the
    // colour of the water, and under the night.
    for (const water of [...allDrawn('dive-water'), ...allDrawn('dive-strip')]) {
      const layers = (water.children as (typeof water)[]).map(({ props }) => String(props.testID));
      expect(layers.slice(1, 4)).toEqual(['dive-rays', 'dive-veil', 'dive-night']);
    }
    for (const testID of ['dive-ray', 'dive-rays']) {
      allDrawn(testID).forEach((drawn) => expect(drawnStyle(drawn).opacity).toBeUndefined());
    }
    allDrawn('dive-veil').forEach((veil) => {
      expect(styleOf(veil).backgroundColor).toBe(surface);
      expect(styleOf(veil).backgroundImage).toBeUndefined();
    });
  });

  // Straight down from where they start, they only go away from each other: the top is the worst.
  test.each([320, 393, 440])(
    'two rays never add up to more than one, %s points wide',
    async (width) => {
      await show({ width });
      const rays = within(allDrawn('dive-water')[0]!)
        .getAllByTestId('dive-ray', hidden)
        .map((ray) => styleOf(ray) as { left: number; width: number; transform: object[] });
      rays.slice(1).forEach((ray, index) => {
        const before = rays[index]!;
        const apart = ray.left + ray.width / 2 - (before.left + before.width / 2);
        expect(apart * Math.cos((18 * Math.PI) / 180)).toBeGreaterThanOrEqual(ray.width / 2);
      });
      const turns = rays.map(({ transform }) =>
        parseFloat((transform[0] as { rotate: string }).rotate),
      );
      expect(turns).toEqual(turns.toSorted((a, b) => b - a));
    },
  );

  test('they sway about where they start, none in step with another', async () => {
    await show();
    const swaying = allDrawn('dive-ray').map((ray) => ({
      place: styleOf(ray) as { transform: { rotate: string }[]; transformOrigin: string },
      sway: givenAnimation(ray)!,
    }));

    expect(new Set(swaying.map(({ sway }) => sway.animationDuration)).size).toBe(5);
    for (const { place, sway } of swaying) {
      const { from, to } = sway.animationName as Record<
        'from' | 'to',
        { transform: { rotate: string }[] }
      >;
      const [low, high] = [from, to].map(({ transform }) => parseFloat(transform[0]!.rotate));
      expect(place.transformOrigin).toBe('top');
      expect(Math.abs(high! - low!)).toBe(7);
      // It starts at its place.
      expect((low! + high!) / 2).toBe(parseFloat(place.transform[0]!.rotate));
      expect(-Number(sway.animationDelay)).toBe(Number(sway.animationDuration) / 2);
      expect(sway.animationPlayState).toBe('running');
    }
  });

  test('The rays are still with reduced motion', async () => {
    reduceMotion();
    await show();
    expect(raysDrawn()).toEqual({ left: 1, up: 0 });

    await scrollTo(WINDOW.height / 2);
    const { left, up } = raysDrawn();
    expect(up).toBe(0);
    expect(left).toBeCloseTo(1 - WINDOW.height / 2 / RAYS.reach);
    allDrawn('dive-ray').forEach((ray) => expect(givenAnimation(ray)).toBeNull());
  });

  test('a leap away from the surface takes them as the light, without a jump', async () => {
    await show();
    const seen = await leapTo('Janvier 2025', { from: 0, to: 8_000 }, raysDrawn);

    expect(seen[0]!.left).toBe(1);
    expect(seen.at(-1)!.left).toBe(0);
    seen.slice(1).forEach(({ left, up }, image) => {
      expect(seen[image]!.left - left).toBeLessThan(0.2);
      expect(seen[image]!.up - up).toBeLessThan(30);
    });
  });

  test('once they are gone, they no longer sway, and do again on the way up', async () => {
    await show();
    // Stopped where they are: put back at their place, they would be seen to jump.
    const swaying = () =>
      allDrawn('dive-ray').filter((ray) => givenAnimation(ray)!.animationPlayState === 'running')
        .length;
    expect(swaying()).toBe(10);
    await scrollTo(RAYS.reach + 100);
    expect(swaying()).toBe(0);
    await scrollTo(RAYS.reach - 100);
    expect(swaying()).toBe(10);
  });

  test('there is none at an accessibility size', async () => {
    await show({ fontScale: 1.786 });
    await settle();
    expect(page().queryByTestId('dive-rays', hidden)).toBeNull();
  });
});

describe('Dust drifts at several depths', () => {
  const PERIOD = WINDOW.height + 40;
  /** How far each depth is moved, from the farthest to the nearest. */
  const depths = () =>
    allDrawn('dive-dust').map(
      (layer) => Object.assign({}, ...(drawnStyle(layer).transform ?? [])).translateY as number,
    );
  /** How far each went from one time to another: a depth comes back to itself every period. */
  const gone = (from: number[], to: number[]) =>
    to.map((y, depth) => {
      const way = (((y - from[depth]!) % PERIOD) + PERIOD) % PERIOD;
      return way > PERIOD / 2 ? way - PERIOD : way;
    });
  const grainsOf = (layer: ReturnType<typeof allDrawn>[number]) =>
    within(layer)
      .getAllByTestId('dive-grain', hidden)
      .map((grain) => styleOf(grain) as { left: number; top: number; width: number });

  test('The nearer the dust, the faster it goes', async () => {
    await show();
    const from = depths();
    // As a finger does: some 40 points an image.
    for (let y = 40; y <= 400; y += 40) {
      await scrollNative(y);
    }

    const [far, middle, near] = gone(from, depths()) as [number, number, number];
    expect(far).toBeLessThan(0);
    expect(middle).toBeLessThan(far);
    expect(near).toBeLessThan(middle);
    expect(near).toBeGreaterThan(-400);
    const sizes = allDrawn('dive-dust').map((layer) => grainsOf(layer)[0]!.width);
    expect(sizes).toEqual(sizes.toSorted((a, b) => a - b));
    expect(new Set(sizes).size).toBe(3);
  });

  /** No empty band, at either end of the screen nor between two grains, at any depth. */
  const expectWhole = () =>
    depths().forEach((way, depth) => {
      const tops = grainsOf(allDrawn('dive-dust')[depth]!)
        .map(({ top }) => top + way)
        .toSorted((a, b) => a - b);
      const gaps = tops.slice(1).map((top, index) => top - tops[index]!);
      expect(tops[0]).toBeLessThan(WINDOW.height / 4);
      expect(tops.at(-1)).toBeGreaterThan((3 * WINDOW.height) / 4);
      expect(Math.max(...gaps)).toBeLessThan(WINDOW.height / 3);
    });
  /** A finger that goes from one place to another, fast: 50 points an image. */
  const dragDust = async (from: number, to: number) => {
    for (let image = 1; image <= Math.abs(to - from) / 50; image += 1) {
      await scrollNative(from + image * 50 * Math.sign(to - from));
      expectWhole();
    }
  };

  test('The dust never runs out', async () => {
    await show();
    // The farthest one goes by a fifth of the way: more than its whole height, then back.
    expect((5_000 * 1) / 5).toBeGreaterThan(PERIOD);
    await dragDust(0, 5_000);
    await dragDust(5_000, 0);
  });

  test('it does not either above where a period was reached at once', async () => {
    await show();
    await leapTo('Janvier 2025', { from: 0, to: 7_900 }, depths);
    const before = depths();
    await dragDust(7_900, 7_800);
    // It goes down with the page, at each depth, and is not only there.
    gone(before, depths()).forEach((way) => expect(way).toBeGreaterThan(0));
    await dragDust(7_800, 2_900);
  });

  test('its grains are spread over the width, drawn twice, without anything apart for iOS', async () => {
    await show();
    const layers = allDrawn('dive-dust');
    expect(layers.map((layer) => grainsOf(layer).length)).toEqual([24, 18, 12]);
    for (const layer of layers) {
      const grains = grainsOf(layer);
      const half = grains.length / 2;
      grains.slice(half).forEach((grain, index) => {
        expect(grain.top - grains[index]!.top).toBeCloseTo(PERIOD);
        expect(grain.left).toBe(grains[index]!.left);
      });
      const thirds = grains.map(({ left }) => Math.floor((3 * left) / WINDOW.width));
      expect(new Set(thirds)).toEqual(new Set([0, 1, 2]));
      expect(drawnStyle(layer).opacity).toBeUndefined();
    }
    // Behind the clock, a grain would be a dead pixel.
    expect(within(allDrawn('dive-strip')[0]!).queryAllByTestId('dive-grain', hidden)).toEqual([]);
  });

  test('A jump does not shake the dust', async () => {
    await show();
    await scrollTo(8_000);
    const seen = await leapTo('Décembre 2025', { from: 8_000, to: 0 }, depths);

    seen
      .slice(1)
      .forEach((now, image) =>
        gone(seen[image]!, now).forEach((way) =>
          expect(Math.abs(way)).toBeLessThan(0.72 * 60 + 0.1),
        ),
      );
  });

  test('Without dust with reduced motion', async () => {
    reduceMotion();
    await show();
    expect(page().queryByTestId('dive-dust', hidden)).toBeNull();
  });
});
