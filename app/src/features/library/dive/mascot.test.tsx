// The mascot that swims down « Plonger », its halo and its wake, and when all that lives there rests
// (living-dive delta, design D4, D5, D7), on the app's real routes and on the real engine of Reanimated.
import { AccessibilityInfo, AppState, useColorScheme, type AppStateStatus } from 'react-native';

import { drawnStyle, givenAnimation, watchWrites } from '@/testing/motion';
import { followNativeScroll } from '@/testing/nativeScroll';

import '@/ui/motion/scroll';
import '@/ui/motion/useCarried';

import './DiveScene';
import './DiveWater';
import './useArrived';
import './useJump';
import './useLight';

// After what is above, which has the real engine by then: `renderApp` loads a library that puts the
// mock back for what is loaded after it.
import { act } from 'expo-router/testing-library';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { goBack, inTop, press, settle, styleOf, within } from '@/testing/renderApp';

import {
  BAR,
  cardNamed,
  lineDrawnAt,
  scrollDive,
  setWindow,
  several,
  showDive,
  WINDOW,
} from './__fixtures__/dive';
import { HALO } from './light';

jest.unmock('react-native-reanimated');

/** React Native's own reading of a gradient: one it does not understand is dropped, with no error. */
const { default: readGradient } = jest.requireActual<{
  default: (
    value: string,
  ) => { type: string; colorStops: { color: unknown; position: string }[] }[];
}>('react-native/Libraries/StyleSheet/processBackgroundImage');

const hidden = { includeHiddenElements: true };
const page = () => inTop('library');
const drawn = (testID: string) => page().getByTestId(testID, hidden);
const allDrawn = (testID: string) => page().queryAllByTestId(testID, hidden);

/** Three cards a month for two years: 24 stops of 720 points, then the bottom. */
const STOP = 720;
const MONTHS = Array.from({ length: 24 }, (_, back) => {
  const month = 11 - (back % 12);
  return `${2026 - Math.floor(back / 12)}-${String(month + 1).padStart(2, '0')}-08T10:00:00`;
});
const LIBRARY = MONTHS.flatMap((day) => several(3, day)).map((item, index) =>
  index === 0 ? { ...item, title: 'Dernier' } : item,
);
const BOTTOM = MONTHS.length * STOP;
/** The middle of the mascot, under the bar. */
const MIDDLE = 186;

let scrollNative: (y: number, ms?: number) => Promise<void>;
/** How far the screen is, for `swimBy`. */
let at = 0;

const show = async () => {
  scrollNative = followNativeScroll();
  at = 0;
  return showDive({ content: { items: LIBRARY } });
};

/** Scrolls as iOS does, slowly, then stays: what turns by itself has ended. */
const restAt = async (y: number) => {
  await scrollNative(y, 1_000);
  await scrollDive(y);
  await settle(400);
  at = y;
};

/** A finger that goes slowly: 8 points an image. `each` reads what is drawn at each of them. */
const swimBy = async (way: number, each?: () => void) => {
  for (let step = 0; step < Math.abs(way) / 8; step += 1) {
    at += 8 * Math.sign(way);
    await scrollNative(at);
    each?.();
  }
};

type Host = ReturnType<typeof drawn>;
const moved = (host: Host) =>
  Object.assign({}, ...(drawnStyle(host).transform ?? [])) as Record<string, number>;

const tail = () => moved(allDrawn('mascot-strip').at(-1)!).translateY!;
const body = () => JSON.stringify(allDrawn('mascot-strip').map(moved));

/** The middle of the halo in the window, and how strong it is. */
const halo = () => {
  const frame = drawn('dive-halo');
  return {
    x: moved(frame).translateX!,
    y: Number(styleOf(frame).top) + moved(frame).translateY!,
    strength: drawnStyle(frame).opacity!,
  };
};

/** Where the bubbles that are seen are, from the top of the page. */
const bubbles = () =>
  allDrawn('dive-bubble')
    .filter((bubble) => drawnStyle(bubble).opacity! > 0)
    .map(moved)
    .map(({ translateX, translateY }) => ({ x: translateX!, y: translateY! + at }));

const appBecomes = (state: AppStateStatus) =>
  act(async () => {
    jest.replaceProperty(AppState, 'currentState', state);
    jest
      .mocked(AppState.addEventListener)
      .mock.calls.forEach(([type, tell]) => type === 'change' && tell(state));
  });

const reduceMotion = () =>
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);

beforeEach(() => {
  jest.spyOn(AppState, 'addEventListener');
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(false);
  jest.mocked(useColorScheme).mockReturnValue('light');
});

afterEach(async () => {
  jest.restoreAllMocks();
  await setWindow();
  await tearDown();
});

describe('The mascot swims and leaves a wake', () => {
  test('The scroll makes the mascot swim', async () => {
    await show();
    // Once it no longer swims by itself.
    await settle(60_000);
    const down: { tail: number; body: string }[] = [];
    const read = () => ({ tail: tail(), body: body() });
    await swimBy(424, () => down.push(read()));

    const sides = down.map((shape) => shape.tail);
    expect(Math.max(...sides) * scaleDrawn()).toBeGreaterThan(3);
    expect(Math.min(...sides) * scaleDrawn()).toBeLessThan(-3);
    const up: typeof down = [];
    await swimBy(-416, () => up.push(read()));
    expect(up.slice(0, 40).map((shape) => shape.body)).toEqual(
      down
        .slice(-41, -1)
        .toReversed()
        .map((shape) => shape.body),
    );

    // On its line the body stops as it is.
    const stopped = body();
    await settle(5_000);
    expect(body()).toBe(stopped);
  });

  /** The strips are drawn at the size of their images, then brought to that of the mascot. */
  const scaleDrawn = () => moved(allDrawn('mascot-strip')[0]!.parent!).scale!;

  test('On a line the body stops as it is', async () => {
    await show();
    /** The tail at each image, for so long. */
    const film = async (ms: number) => {
      const tails = [tail()];
      for (let past = 0; past < ms; past += 17) {
        await settle(17);
        tails.push(tail());
      }
      return tails;
    };
    const fastest = (tails: number[]) =>
      Math.max(...tails.slice(1).map((now, image) => Math.abs(now - tails[image]!)));
    // By itself, one whole stroke: the pace that is no jump.
    const alone = await film(2_500);
    const pace = fastest(alone);
    expect(Math.max(...alone) - Math.min(...alone)).toBeGreaterThan(10);

    // Left alone by the finger, it goes on from the shape that the scroll gave it.
    await swimBy(200);
    expect(fastest(await film(500))).toBeLessThan(1.2 * pace);

    // To the end of the minute, and past it: it slows nowhere to another shape, and keeps the last one.
    await settle(50_000);
    const end = await film(12_000);
    expect(fastest(end)).toBeLessThan(1.2 * pace);
    const last = body();
    expect(end[0]).not.toBe(end.at(-1));
    expect(new Set(end.slice(-60)).size).toBe(1);
    await settle(5_000);
    expect(body()).toBe(last);
  });

  test('The wake stays behind', async () => {
    await show();
    await restAt(1_000);
    expect(bubbles()).toEqual([]);

    await swimBy(96);
    const left = bubbles();
    expect(left.length).toBeGreaterThan(1);
    for (const { x, y } of left) {
      // On the line, above the mascot: where it was, and a little higher.
      expect(y).toBeLessThanOrEqual(at + MIDDLE);
      expect(y).toBeGreaterThan(1_000 + MIDDLE - 14);
      expect(Math.abs(x - lineDrawnAt(y)!)).toBeLessThan(15);
    }
    expect(styleOf(drawn('dive-wake')).top).toBe(BAR);

    await settle(1_000);
    expect(bubbles()).toEqual([]);
  });

  test('The wake is on the other side on the way up', async () => {
    await show();
    await restAt(1_000);
    await swimBy(-96);
    const left = bubbles();
    expect(left.length).toBeGreaterThan(1);
    left.forEach(({ y }) => expect(y).toBeGreaterThan(at + MIDDLE - 14));
    expect(Math.max(...left.map(({ y }) => y))).toBeGreaterThan(at + MIDDLE + 30);
  });

  test('No wake where the eye does not follow', async () => {
    await show();
    await restAt(1_000);
    // Three thousand points a second: once it is lost from sight, nothing more is left.
    for (let y = 1_048; y <= 3_400; y += 48) {
      await scrollNative(y);
      at = y;
    }
    expect(bubbles()).toEqual([]);

    await restAt(3_400);
    await press(page().getByRole('button', { name: 'Janvier 2025' }));
    for (let image = 0; image < 40; image += 1) {
      await scrollNative(image < 8 ? 3_400 : 16_560);
      expect(bubbles()).toEqual([]);
    }
  });
});

describe('A halo is around the mascot', () => {
  test('The halo grows with the dark', async () => {
    await show();
    const seen = [];
    for (const y of [...MONTHS.map((_, stop) => stop * STOP), BOTTOM - 41, BOTTOM - 40, BOTTOM]) {
      await restAt(y);
      const { x, y: middle, strength } = halo();
      seen.push(strength);
      expect(middle).toBe(BAR + MIDDLE);
      // That of the mascot, on its line; at the end of it, that of the one that sleeps.
      expect([y, x]).toEqual([y, expect.closeTo(lineDrawnAt(y + MIDDLE) ?? WINDOW.width / 2, 1)]);
      expect(x).toBeCloseTo(moved(drawn('dive-mascot')).translateX!, 5);
    }

    expect(seen[0]).toBe(0);
    expect(seen.at(-1)).toBe(1);
    expect(seen).toEqual(seen.toSorted((a, b) => a - b));
  });

  test('it goes up with the one that sleeps, when the page is pulled past its end', async () => {
    await show();
    await restAt(BOTTOM);
    await scrollNative(BOTTOM + 50, 1_000);
    expect(halo().y).toBe(BAR + MIDDLE - 50);
    await scrollNative(BOTTOM, 1_000);
    expect(halo().y).toBe(BAR + MIDDLE);
  });

  test('it is under the line and the mascot, a circle that is gone before the bar', async () => {
    await show();
    const light = styleOf(drawn('dive-halo-light')) as Record<string, number>;
    expect([light.width, light.height]).toEqual([2 * MIDDLE, 2 * MIDDLE]);
    expect([light.left, light.top]).toEqual([-MIDDLE, -MIDDLE]);
    const [gradient, ...others] = readGradient(String(light.backgroundImage));
    expect(others).toEqual([]);
    expect(gradient!.type).toBe('radial-gradient');
    expect(gradient!.colorStops).toHaveLength(3);
    expect(String(light.backgroundImage)).toContain(`${HALO.colour}00 100%`);
    // iOS draws a gradient again at each change of its opacity: that is on a view around it.
    await restAt(5_000);
    expect(drawnStyle(drawn('dive-halo-light')).opacity).toBeUndefined();

    const order = (drawn('dive-page').children as Host[]).map(
      ({ props }) => props.testID as string,
    );
    expect(order.indexOf('dive-halo')).toBeLessThan(order.indexOf('dive-line'));
    expect(order.indexOf('dive-line')).toBeLessThan(order.indexOf('dive-wake'));
    expect(order.indexOf('dive-wake')).toBeLessThan(order.indexOf('dive-mascot'));
    expect(order.indexOf('dive-mascot')).toBeLessThan(order.indexOf('dive-list'));
  });

  test('The halo leaves with the mascot', async () => {
    await show();
    await restAt(5_000);
    const { strength } = halo();
    expect(strength).toBeGreaterThan(0.3);
    for (let y = 5_048; y <= 6_200; y += 48) {
      await scrollNative(y);
    }
    expect(halo().strength).toBe(0);
    expect(drawnStyle(drawn('dive-mascot')).opacity).toBe(0);

    await settle(400);
    expect(halo().strength).toBeGreaterThanOrEqual(strength);
    expect(drawnStyle(drawn('dive-mascot')).opacity).toBe(1);
  });

  test('With reduced motion the halo waits with the mascot', async () => {
    reduceMotion();
    await show();
    const around = () => within(drawn('dive-sleeper')).getByTestId('dive-halo-light', hidden);
    for (const y of [0, 5_000, BOTTOM]) {
      await restAt(y);
      // One alone, in the list, with the one that sleeps.
      expect(allDrawn('dive-halo-light')).toEqual([around()]);
      expect(givenAnimation(around())).toBeNull();
      expect(allDrawn('dive-wake')).toEqual([]);
    }
    const asleep = within(drawn('dive-sleeper')).getByTestId('mascot', hidden);
    expect(styleOf(drawn('dive-halo')).top).toBe(Number(styleOf(asleep).height) / 2);
  });
});

describe('What lives in « Plonger » rests when it is not seen', () => {
  const isPlayed = (node: Host) => {
    const given = typeof node.type === 'string' ? givenAnimation(node) : null;
    return given !== null && given.animationPlayState !== 'paused';
  };
  /** What moves by itself: what Reanimated plays alone, by name, and the body that swims. */
  const moving = async () => {
    const played = page()
      .getByTestId('dive-water', hidden)
      .parent!.queryAll(isPlayed)
      .map(({ props, parent }) => String(props.testID ?? parent?.props.testID));
    const before = body();
    await settle(100);
    return { played: played.toSorted(), swims: body() !== before };
  };
  const RAYS = Array<string>(10).fill('dive-ray');
  const DUST = Array<string>(3).fill('dive-dust');
  const ALL = { played: [...DUST, 'dive-halo-light', ...RAYS], swims: true };
  const NOTHING = { played: [], swims: false };

  test('Everything rests after a minute', async () => {
    await show();
    // What the iPhone moves at each image, by itself: as many as Aujourd'hui, the five strips with it.
    expect(await moving()).toEqual(ALL);
    expect(ALL.played.length + allDrawn('mascot-strip').length).toBeLessThanOrEqual(20);

    await settle(60_000);
    expect(await moving()).toEqual(NOTHING);
  });

  test('the scroll writes few views, and none for what is not seen', async () => {
    await show();
    await settle(60_000);
    const written = watchWrites(page().getByTestId('dive-water', hidden).parent!);
    const count = async (from: number, step: number) => {
      await restAt(from);
      written();
      await scrollNative(from + step);
      // The dust is an image late: it adds up what the scroll made.
      await scrollNative(from + 2 * step);
      const names = written();
      return Object.fromEntries(
        [...new Set(names)]
          .toSorted()
          .map((name) => [name, names.filter((one) => one === name).length]),
      );
    };
    const MOVED = {
      'dive-dust': 3,
      'dive-halo': 1,
      'dive-line': 1,
      'dive-mascot': 1,
      'dive-night': 1,
      'mascot-strip': 5,
    };
    // In the first metres, as the line crosses, before the first bubble; what is drawn twice has one style.
    expect(await count(320, 8)).toEqual({
      ...MOVED,
      'dive-rays': 1,
      'dive-veil': 1,
    });
    // A year down: neither the rays, nor a bubble that is gone.
    expect(await count(14 * STOP + 474, 8)).toEqual(MOVED);
  });

  test('What is no longer seen costs nothing', async () => {
    await show();
    await restAt(1_000);
    expect(await moving()).toEqual({ played: [...DUST, 'dive-halo-light'], swims: true });

    await restAt(BOTTOM);
    const asleep = await moving();
    expect(asleep.swims).toBe(false);
    expect(asleep.played).toContain('mascot-body');

    await restAt(0);
    expect(await moving()).toEqual(ALL);
  });

  test('Everything rests behind a fiche and in the background', async () => {
    await show();
    const water = page().getByTestId('dive-water', hidden).parent!;
    const behind = () => water.queryAll(isPlayed);
    expect(behind()).toHaveLength(14);

    await press(cardNamed('Dernier'));
    await settle();
    expect(behind()).toEqual([]);
    await goBack();
    await settle();
    expect(await moving()).toEqual(ALL);

    await appBecomes('background');
    expect(await moving()).toEqual(NOTHING);
    await appBecomes('active');
    expect(await moving()).toEqual(ALL);
  });

  test('With reduced motion nothing moves by itself', async () => {
    reduceMotion();
    await show();
    const water = page().getByTestId('dive-water', hidden).parent!;
    expect(
      water.queryAll((node) => typeof node.type === 'string' && givenAnimation(node) !== null),
    ).toEqual([]);
  });

  test('VoiceOver meets none of it', async () => {
    await show();
    for (const testID of ['dive-water', 'dive-halo', 'dive-wake', 'dive-mascot']) {
      expect(page().queryByTestId(testID)).toBeNull();
      expect(drawn(testID).props.pointerEvents).toBe('none');
    }
  });
});
