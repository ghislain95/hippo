// What moves in the scene of Aujourd'hui, and when it stops (today-scene design D3, D5): on the real
// engine of Reanimated and on the app's real routes. jest lays nothing out: the places are told here,
// those of an iPhone of 402 × 874 points.
import {
  AccessibilityInfo,
  AppState,
  Dimensions,
  processColor,
  type AppStateStatus,
} from 'react-native';
import * as ReactNative from 'react-native';

// What moves here, before the app, whose test library puts the mock of Reanimated back for what is
// loaded after it. Not the whole screen: the app's own fakes must come before the rest of it.
import '@/features/today/usePageScroll';
import '@/ui/Screen';
import './SceneStrip';
import './TodayScene';
import { drawnStyle, givenAnimation } from '@/testing/motion';
import { contrast } from '@/ui/colour';
import * as movements from '@/ui/motion/movements';

import { act, fireEvent, within } from 'expo-router/testing-library';
import { showEdition, stories } from '@/features/edition/__fixtures__/edition';
import { anEdition, anItem } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import {
  goBack,
  inTab,
  press,
  renderApp,
  scrollCommands,
  setHeaderHeight,
  setTabBarHeight,
  settle,
  statusBar,
  styleOf,
  topBar,
  topBarItems,
} from '@/testing/renderApp';
import tokens from '@/ui/theme/tokens.json';

import * as moments from './moments';

jest.unmock('react-native-reanimated');

jest.mock('./moments', () => {
  const actual = jest.requireActual<typeof moments>('./moments');
  return { ...actual, lookOf: jest.fn(actual.lookOf), sunAt: jest.fn(actual.sunAt) };
});
jest.mock('@/ui/motion/movements', () => {
  const actual = jest.requireActual<typeof movements>('@/ui/motion/movements');
  return { ...actual, driftOf: jest.fn(actual.driftOf) };
});

const [INK, IVORY] = [tokens.colors.light.text, tokens.colors.dark.text];
const DONE = "J'ai terminé";
const hidden = { includeHiddenElements: true };
const window = Dimensions.get('window');

/** An iPhone: its window, its native bar, and what the tab bar covers. */
const PHONE = { width: 402, height: 874, bar: 116, tabs: 83 };
/** The one the test holds. */
let phone = PHONE;
/** Where the water begins in the scene, and where the scene ends, with a review that waits. */
const WATER = 212;
const END = 432;
/** How far the strip goes under the native bar: the ink line, but its first points. */
const INK_LINE = (402 * 52) / 440;
const PAST_BAR = INK_LINE - 8;

const seas = ['far', 'middle', 'near'] as const;
const today = () => inTab('today');
const drawn = (testID: string) => today().getByTestId(testID, hidden);
const moved = (testID: string) => drawnStyle(drawn(testID)).transform;
const shown = (testID: string) => drawnStyle(drawn(testID)).opacity;
const advance = (ms: number) => act(async () => jest.advanceTimersByTime(ms));

const layOut = (testID: string, y: number, height: number) =>
  fireEvent(drawn(testID), 'layout', {
    nativeEvent: { layout: { x: 0, y, width: phone.width, height } },
  });

/** What iOS lays out: the bars, the screen, then the water of the scene. */
async function layOutScene({ water = WATER, end = END } = {}): Promise<void> {
  await setTabBarHeight(phone.tabs, phone.height);
  await setHeaderHeight(phone.bar);
  await layOut('today-screen', 0, phone.height);
  await layOut('scene-water', water, end - water);
  await advance(50);
}

/** Scrolls the page `distance` points from its top, as iOS tells it, under a native bar. */
async function scrollTo(distance: number): Promise<void> {
  await fireEvent.scroll(drawn('today-screen'), {
    nativeEvent: { contentOffset: { x: 0, y: distance - phone.bar } },
  });
  await advance(50);
  // React Native tells the status bar a moment after React has drawn it.
  await advance(1);
}

/** Scrolls there and stays: what moves by itself has ended. */
async function restAt(distance: number): Promise<void> {
  await scrollTo(distance);
  await advance(250);
}

/** A finger takes the page, brings it there slowly, then lets it go. */
async function drag(...distances: number[]): Promise<void> {
  await fireEvent(drawn('today-screen'), 'touchStart', {});
  await fireEvent(drawn('today-screen'), 'scrollBeginDrag', {});
  for (const distance of distances) {
    await scrollTo(distance);
  }
}

/** The page stops there: iOS tells JavaScript, apart from the scroll itself. */
const stopAt = (distance: number, event = 'momentumScrollEnd') =>
  fireEvent(drawn('today-screen'), event, {
    nativeEvent: { contentOffset: { x: 0, y: distance - phone.bar } },
  });

const appBecomes = async (state: AppStateStatus) => {
  await act(async () => {
    jest.replaceProperty(AppState, 'currentState', state);
    jest
      .mocked(AppState.addEventListener)
      .mock.calls.forEach(([type, listener]) => type === 'change' && listener(state));
  });
  await settle();
};

/** Aujourd'hui at an hour of a phone in Paris, laid out. */
async function showAt(
  time: string,
  options: Parameters<typeof renderApp>[0] = {},
  places?: Parameters<typeof layOutScene>[0],
) {
  const app = await renderApp({
    content: { items: [anItem({ title: 'Tarte tatin' })] },
    now: `2026-12-07T${time}:00+01:00`,
    ...options,
  });
  await layOutScene(places);
  return app;
}

/** The waves that drift, then whether the mascot moves in its place. */
const moving = () => [
  ...seas.filter(
    (sea) => givenAnimation(drawn(`wave-${sea}-drift`))?.animationPlayState === 'running',
  ),
  ...(givenAnimation(drawn('mascot-body')) === null ? [] : ['mascot']),
];
const ALL = [...seas, 'mascot'];

let mockScheme: 'light' | 'dark' = 'light';

const hold = async (held: typeof PHONE) => {
  phone = held;
  const { width, height } = held;
  await act(async () => Dimensions.set({ window: { ...window, width, height, fontScale: 1 } }));
};

beforeEach(async () => {
  mockScheme = 'light';
  jest.spyOn(ReactNative, 'useColorScheme').mockImplementation(() => mockScheme);
  jest.spyOn(AppState, 'addEventListener');
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(false);
  jest.mocked(AccessibilityInfo.isScreenReaderEnabled).mockResolvedValue(false);
  await hold(PHONE);
});

afterEach(async () => {
  await act(async () => Dimensions.set({ window }));
  jest.restoreAllMocks();
  await tearDown();
});

describe('The mascot dives as the page is scrolled', () => {
  test('The mascot dives', async () => {
    await showAt('09:00');
    expect(moved('scene-mascot')).toEqual([{ translateY: 0 }, { rotate: '0deg' }]);

    await scrollTo(200);
    expect(moved('scene-mascot')).toEqual([{ translateY: 124 }, { rotate: '34deg' }]);
    expect(moved('scene-sun-path')).toEqual([{ translateY: 68 }]);
    expect(moved('scene-far')).toEqual([{ translateY: 40 }]);
    expect(moved('scene-middle')).toEqual([{ translateY: 20 }]);

    await scrollTo(0);
    expect(moved('scene-mascot')).toEqual([{ translateY: 0 }, { rotate: '0deg' }]);
  });

  /** How far down the mascot is, and how much it leans. */
  const dive = () => {
    // React Native types a transform as a string or any steps, each of its members optional: here they
    // are the two of `useDive`, in its order, which the test above checks whole.
    const [{ translateY }, { rotate }] = moved('scene-mascot') as unknown as [
      { translateY: number },
      { rotate: string },
    ];
    return [translateY, Number.parseFloat(rotate)] as const;
  };

  test('it goes down smoothly, no further than the end of the scene, and back the same way', async () => {
    await showAt('09:00');
    const places = Array.from({ length: 31 }, (_, step) => step * 20);
    const down = [];
    for (const place of places) {
      await scrollTo(place);
      down.push(dive());
    }

    for (const [index, [y, lean]] of down.entries()) {
      const [before, leant] = down[index - 1] ?? [0, 0];
      expect(y - before).toBeGreaterThanOrEqual(0);
      expect(y - before).toBeLessThanOrEqual(0.62 * 20 + 0.001);
      expect(lean - leant).toBeGreaterThanOrEqual(0);
      expect(lean - leant).toBeLessThanOrEqual(0.17 * 20 + 0.001);
    }
    expect(down.at(-1)).toEqual([0.62 * END, 46]);
    const up = [];
    for (const place of places.toReversed()) {
      await scrollTo(place);
      up.push(dive());
    }
    expect(up.toReversed()).toEqual(down);
  });

  test('a pull below the top moves nothing, and shows the sky', async () => {
    // Where the top of the sky is not the colour of its horizon.
    for (const [time, moment] of [
      ['06:30', 'dawn'],
      ['20:30', 'dusk'],
    ] as const) {
      await showAt(time);

      await drag(-40, -160);

      expect(dive()).toEqual([0, 0]);
      expect(moved('scene-sun-path')).toEqual([{ translateY: 0 }]);
      const { top, horizon } = moments.lookOf(moment, 'light').sky;
      expect(top).not.toBe(horizon);
      // Above the scene, not in it: the scene cuts what goes past its edges.
      expect(styleOf(drawn('scene-pull'))).toMatchObject({
        position: 'absolute',
        height: PHONE.height,
        top: -PHONE.height,
        backgroundColor: top,
      });
      expect(styleOf(drawn('scene-sky')).backgroundColor).toBe(top);
      expect(styleOf(drawn('today-scene')).overflow).toBe('hidden');
    }
  });

  test('the sea that goes down uncovers no other colour than the horizon', async () => {
    await showAt('18:30');

    const { horizon } = moments.lookOf('evening', 'light').sky;
    expect(styleOf(drawn('scene-drawing')).backgroundColor).toBe(horizon);
  });

  test('nothing moves before the scene is laid out', async () => {
    await renderApp({ content: {} });

    await scrollTo(400);

    expect(dive()).toEqual([0, 0]);
    await advance(250);
    expect([shown('scene-strip-turn'), shown('scene-strip-edge')]).toEqual([0, 0]);
  });

  test('The scroll draws nothing again', async () => {
    const { lookOf, sunAt } = jest.mocked(moments);
    const { driftOf } = jest.mocked(movements);
    /** How many times the scene, the sky and the waves were drawn since the last call. */
    const drawings = () =>
      [lookOf, sunAt, driftOf].map((given) => {
        const { length } = given.mock.calls;
        given.mockClear();
        return length;
      });
    await showAt('09:00');
    drawings();

    const inView: number[][] = [];
    for (let step = 1; step <= 20; step += 1) {
      await scrollTo((step * END) / 20);
      inView.push(drawings());
    }

    // Once, when the strip turns to water: the bar changes its colours, and the scene rests.
    const redrawn = inView.flatMap((counts, step) => (counts.some(Boolean) ? [step + 1] : []));
    expect(redrawn).toHaveLength(1);
    const [step] = redrawn;
    expect((step! * END) / 20).toBeGreaterThan(WATER);
    // Then nothing, however far.
    for (const distance of [700, 1_400, 2_800, 1_400, 700]) {
      await scrollTo(distance);
    }
    expect(drawings()).toEqual([0, 0, 0]);
  });

  test('The mascot keeps still with reduced motion', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    await showAt('09:00');

    await scrollTo(200);

    expect(dive()).toEqual([0, 0]);
    for (const layer of ['scene-sun-path', 'scene-far', 'scene-middle']) {
      expect(moved(layer)).toEqual([{ translateY: 0 }]);
    }
    expect(moving()).toEqual([]);
  });
});

describe('The sea stays at the top once the scene is passed', () => {
  /** How much of its water is there, by itself, then whether its line may be. */
  const strip = () => [shown('scene-strip-turn')!, shown('scene-strip-edge')!];
  const bar = () => ({
    title: topBar('today').titleColor,
    glass: topBar('today').userInterfaceStyle,
    status: statusBar(),
    icons: [...new Set(topBarItems('today').map(({ tintColor }) => tintColor))],
  });
  const onTheSky = {
    title: 'transparent',
    glass: 'light',
    status: 'dark',
    icons: [processColor(INK)],
  };
  const onTheStrip = {
    title: IVORY,
    glass: 'dark',
    status: 'light',
    icons: [processColor(IVORY)],
  };

  /** How far the page is scrolled when the last of the waves has passed under the bar. */
  const PASSED = WATER + 12;

  test('The strip comes when the scene is passed', async () => {
    await showEdition(
      { general: stories(6), tech: stories(4) },
      { now: '2026-12-16T09:00:00+01:00' },
    );
    await layOutScene();
    expect(strip()).toEqual([0, 0]);
    expect(bar()).toEqual(onTheSky);

    await restAt(END + 200);
    expect(strip()).toEqual([1, 1]);
    expect(topBar('today').title).toBe("Aujourd'hui");
    expect(bar()).toEqual(onTheStrip);

    await restAt(0);
    expect(strip()).toEqual([0, 0]);
    expect(bar()).toEqual(onTheSky);
  });

  test('The strip has the colour of the water it follows', async () => {
    for (const [time, moment] of [
      ['09:00', 'morning'],
      ['23:00', 'night'],
    ] as const) {
      await showAt(time);
      await restAt(END + 200);

      const { near } = moments.lookOf(moment, 'light').sea;
      expect(styleOf(drawn('scene-strip-water')).backgroundColor).toBe(near);
      expect(strip()).toEqual([1, 1]);
    }
  });

  test('The strip turns with the hour while the page stays scrolled', async () => {
    await showAt('21:29');
    await restAt(END + 200);
    const colours = () => [
      styleOf(drawn('scene-strip-sky')).backgroundColor,
      styleOf(drawn('scene-strip-water')).backgroundColor,
      styleOf(drawn('ink-line-above')).tintColor,
    ];
    const of = (moment: moments.Moment) => {
      const { sky, sea } = moments.lookOf(moment, 'light');
      return [sky.top, sea.near, sea.near];
    };
    expect(colours()).toEqual(of('dusk'));

    await advance(60_000);

    expect(colours()).toEqual(of('night'));
  });

  test('at rest the strip is the sky it is laid over, and hides nothing of the scene', async () => {
    await showAt('06:30');

    const { top } = moments.lookOf('dawn', 'light').sky;
    expect(styleOf(drawn('scene-strip-sky')).backgroundColor).toBe(top);
    expect(styleOf(drawn('scene-pull')).backgroundColor).toBe(top);
    const fade = styleOf(drawn('scene-strip-fade'));
    expect(fade.backgroundImage).toBe(`linear-gradient(to bottom, ${top}, ${top}00)`);
    // It ends with the bar: the date is written right under it.
    const heights = ['scene-strip-sky', 'scene-strip-fade'].map((testID) =>
      Number(styleOf(drawn(testID)).height),
    );
    expect(heights[0]! + heights[1]!).toBe(PHONE.bar);
  });

  /** The lowest point of an icon of the bar, from the bottom of the bar: 20 points high, in 44. */
  const ICONS_END = 12;

  /** What the clock and the icons are on, wherever the page rests: the strip, whole, in one colour. */
  const underTheBar = () => {
    const [water] = strip();
    // Nobody can stop between the two.
    expect([0, 1]).toContain(water);
    const under = drawn(water === 1 ? 'scene-strip-water' : 'scene-strip-sky');
    const { height, backgroundColor, opacity = 1 } = styleOf(under);
    expect(opacity).toBe(1);
    expect(Number(height)).toBeGreaterThanOrEqual(phone.bar - ICONS_END);
    return String(backgroundColor);
  };
  const colours = new Map<unknown, string>([
    [processColor(INK), INK],
    [processColor(IVORY), IVORY],
  ]);

  describe.each([
    ['an iPhone of 402 points', PHONE, { water: WATER, end: END }],
    ['the date alone', PHONE, { water: WATER, end: 333 }],
    [
      'the smallest iPhone',
      { width: 375, height: 667, bar: 74, tabs: 49 },
      { water: 173, end: 390 },
    ],
  ])(
    'The clock and the buttons are readable wherever the page rests: %s',
    (_name, held, places) => {
      test.each(['light', 'dark'] as const)('in the %s theme', async (scheme) => {
        mockScheme = scheme;
        await hold(held);
        const turns = places.water + 12;
        const stops = [
          ...Array.from({ length: Math.ceil((places.end + 60) / 12) }, (_, step) => step * 12),
          // Where it turns, and where its edge comes.
          ...[turns - 9, turns - 1, turns, turns + 1].flatMap((at) => [at, at]),
          ...[places.end - PAST_BAR - 1, places.end - PAST_BAR + 1, 4_000],
        ].toSorted((a, b) => a - b);
        for (const time of ['06:30', '09:00', '15:00', '18:30', '20:30', '23:00']) {
          await showAt(time, {}, places);
          const seen = new Set<string>();
          for (const distance of [-120, ...stops, ...stops.toReversed()]) {
            await restAt(distance);

            const under = underTheBar();
            seen.add(under);
            const { icons, status } = bar();
            const written = [
              status === 'light' ? IVORY : INK,
              ...icons.map((icon) => colours.get(icon)),
            ];
            for (const colour of written) {
              expect(contrast(colour!, under)).toBeGreaterThanOrEqual(4.5);
            }
          }
          expect(seen.size).toBe(2);
        }
      });
    },
  );

  test('it turns by itself, in a moment, once the last of the waves has passed', async () => {
    await showAt('09:00');
    await restAt(PASSED - 1);
    expect(strip()).toEqual([0, 0]);
    expect(bar()).toEqual(onTheSky);

    // One point more, and the page stops there.
    await scrollTo(PASSED + 1);
    expect(bar()).toEqual(onTheStrip);
    expect(strip()[0]).toBeGreaterThan(0);
    expect(strip()[0]).toBeLessThan(1);
    await advance(160);
    expect(strip()).toEqual([1, 0]);
  });

  test('it does not flicker at the border', async () => {
    await showAt('09:00');
    await restAt(PASSED + 1);

    for (const distance of [PASSED - 1, PASSED - 6, PASSED + 1, PASSED - 6]) {
      await scrollTo(distance);
      expect(strip()[0]).toBe(1);
      expect(bar()).toEqual(onTheStrip);
    }

    await restAt(PASSED - 9);
    expect(strip()[0]).toBe(0);
    expect(bar()).toEqual(onTheSky);
    await restAt(PASSED - 1);
    expect(strip()[0]).toBe(0);
  });

  test('its edge comes where the one of the scene is, in the same drawing', async () => {
    const times = ['06:30', '09:00', '15:00', '18:30', '20:30', '23:00'];
    for (const scheme of ['light', 'dark'] as const) {
      mockScheme = scheme;
      for (const time of times) {
        await showAt(time);
        const tints = (testID: string) =>
          today()
            .getAllByTestId(testID, hidden)
            .map((image) => styleOf(image).tintColor);

        const [of, above] = [styleOf(drawn('wave-near-water')), styleOf(drawn('ink-line-above'))];
        expect(above.tintColor).toBe(of.tintColor);
        expect(styleOf(drawn('scene-strip-water')).backgroundColor).toBe(of.tintColor);
        // The scene's, then the strip's.
        const [stroke, same] = tints('ink-line-stroke');
        expect(same).toBe(stroke);
      }
    }
  });

  test('at that point nothing jumps: the strip ends where the scene does', async () => {
    await showAt('09:00');
    const { top, height } = styleOf(drawn('scene-strip-edge')) as { top: number; height: number };
    expect(height).toBeCloseTo(INK_LINE);
    // No page between the water and its line.
    expect(top).toBeLessThan(Number(styleOf(drawn('scene-strip-water')).height));
    /** Where the scene ends in the window. */
    const end = (distance: number) => PHONE.bar + END - distance;
    const meets = END - PAST_BAR;
    expect(end(meets)).toBeCloseTo(top + height);

    await restAt(meets - 1);
    // The water is there already, under the bar only; its edge is still the scene's.
    expect(strip()).toEqual([1, 0]);
    await scrollTo(meets + 1);
    expect(strip()).toEqual([1, 1]);
  });

  test('thrown past the scene at once, the line comes with its water, never before it', async () => {
    await showAt('09:00');

    await scrollTo(END + 600);

    expect(strip()[0]).toBeLessThan(1);
    expect(within(drawn('scene-strip-turn')).getByTestId('scene-strip-edge', hidden)).toBeTruthy();
  });

  test('the strip takes no touch, says nothing, and comes after the page', async () => {
    await showAt('09:00');
    await restAt(END + 200);

    expect(today().queryByTestId('scene-strip')).toBeNull();
    expect(drawn('scene-strip').props.pointerEvents).toBe('none');
    const ids = today()
      .getAllByTestId(/^(today-screen|scene-strip)$/, hidden)
      .map(({ props }) => props.testID);
    expect(ids).toEqual(['today-screen', 'scene-strip']);
  });

  test('with reduced motion the strip comes at once', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    await showAt('09:00');

    const seen = new Set<number>();
    for (let distance = 0; distance <= END; distance += 4) {
      await scrollTo(distance);
      seen.add(shown('scene-strip-turn')!);
    }

    expect([...seen]).toEqual([0, 1]);
    expect(bar()).toEqual(onTheStrip);
  });

  test("« J'ai terminé » brings the scene back", async () => {
    await showEdition({ general: stories(6) }, { now: '2026-12-16T09:00:00+01:00' });
    await layOutScene();
    await drag(300, 900, 1_600);
    await advance(250);
    expect(strip()).toEqual([1, 1]);
    scrollCommands();

    await press(today().getByRole('button', { name: DONE }));
    expect(scrollCommands()).toEqual([{ y: -PHONE.bar, animated: true }]);
    for (const distance of [900, 300, 0]) {
      await restAt(distance);
    }

    expect(strip()).toEqual([0, 0]);
    expect(bar()).toEqual(onTheSky);
  });
});

describe('The scene moves only while it is seen', () => {
  test('The waves rest when they are not seen', async () => {
    await showAt('09:00', { editions: [anEdition('2026-12-07')] });
    expect(moving()).toEqual(ALL);

    await press(today().getByRole('button', { name: 'Régler ta veille' }));
    await settle();
    expect(moving()).toEqual([]);
    await goBack();
    await settle();
    expect(moving()).toEqual(ALL);

    await appBecomes('background');
    expect(moving()).toEqual([]);
    await appBecomes('active');
    expect(moving()).toEqual(ALL);

    await scrollTo(END);
    expect(moving()).toEqual([]);
    await scrollTo(100);
    expect(moving()).toEqual(ALL);
  });

  test('The waves rest after a minute', async () => {
    await showAt('09:00');
    await advance(50_000);
    expect(moving()).toEqual(ALL);

    await advance(10_000);
    expect(moving()).toEqual([]);

    // Shown again, they move again.
    await scrollTo(END);
    await scrollTo(0);
    expect(moving()).toEqual(ALL);
  });
});

describe('The blocks under the scene enter once', () => {
  /** Where the blocks are, each in the view it is in: the edition is one of the page. */
  const PLACES = {
    edition: [500, 1_500],
    'edition-morning': [0, 1_400],
    'edition-view': [0, 1_300],
    'edition-general': [90, 640],
    'edition-tech': [760, 400],
    'today-resume': [2_020, 330],
  } as const;
  const BLOCKS = ['edition-general', 'edition-tech', 'today-resume'] as const;

  /** How far the page is scrolled when the top of a block comes into view, over the tab bar. */
  const comesAt = (top: number) => top - (PHONE.height - PHONE.bar - PHONE.tabs);

  async function showLong() {
    const resumed = anItem({
      title: 'Spring Boot 4',
      read_status: 'in_progress',
      read_progress: 0.42,
      read_progress_at: '2026-12-15T20:00:00Z',
    });
    const app = await showEdition(
      { general: stories(6), tech: stories(4) },
      { content: { items: [resumed, anItem({ title: 'Tarte tatin' })] } },
    );
    await layOutScene();
    for (const [testID, [y, height]] of Object.entries(PLACES)) {
      await layOut(testID, y, height);
    }
    await advance(50);
    return app;
  }

  const waiting = () => BLOCKS.filter((testID) => shown(testID) !== 1);

  test('« Reprendre la lecture » enters when the scroll reaches it', async () => {
    await showLong();
    expect(shown('today-resume')).toBe(0);
    expect(today().getByRole('header', { name: /Spring Boot 4/ })).toBeVisible();

    const at = comesAt(2_020);
    await drag(at - 60, at - 20);
    expect(shown('today-resume')).toBe(0);
    await scrollTo(at + 10);
    await advance(60);
    expect(shown('today-resume')).toBeGreaterThan(0);
    expect(shown('today-resume')).toBeLessThan(1);
    await advance(400);
    expect(drawnStyle(drawn('today-resume'))).toMatchObject({
      opacity: 1,
      transform: [{ translateY: 0 }],
    });

    await scrollTo(0);
    await scrollTo(at - 20);
    await scrollTo(at + 10);
    expect(shown('today-resume')).toBe(1);
  });

  test('a section of the edition enters where it is in the page, not in its block', async () => {
    await showLong();
    // The first one shows at the opening, from under the scene.
    expect(waiting()).toEqual(['edition-tech', 'today-resume']);

    const at = comesAt(500 + 760);
    await drag(at - 60, at - 20);
    expect(shown('edition-tech')).toBe(0);
    await scrollTo(at + 10);
    await advance(400);
    expect(shown('edition-tech')).toBe(1);
    expect(waiting()).toEqual(['today-resume']);
  });

  test('« À lire » enters when the scroll reaches it', async () => {
    const resumed = anItem({ title: 'Spring Boot 4', read_status: 'in_progress' });
    const toRead = [anItem({ title: 'Tarte tatin' }), anItem({ title: 'Pain perdu' })];
    await showEdition({ general: stories(6) }, { content: { items: [resumed, ...toRead] } });
    expect(today().getByRole('header', { name: /Spring Boot 4/ })).toBeVisible();
    await layOutScene();
    // Card by card, each with its buttons: whole, it is taller than the screen and would never enter.
    await layOut('today-reading', 2_020, 1_130);
    await layOut('reading-cards', 56, 1_074);
    const parts = () => today().getAllByTestId('reading-part', hidden);
    const places = [
      [0, 286],
      [310, 172],
    ];
    for (const [index, [y, height]] of places.entries()) {
      await fireEvent(parts()[index]!, 'layout', {
        nativeEvent: { layout: { x: 0, y, width: PHONE.width, height } },
      });
    }
    await advance(50);
    const opacities = () => parts().map((part) => drawnStyle(part).opacity);
    expect(opacities()).toEqual([0, 0]);
    for (const part of parts()) {
      expect(within(part).getByTestId('reading-card', hidden)).toBeTruthy();
      expect(within(part).getByTestId('card-buttons', hidden)).toBeTruthy();
    }

    const at = comesAt(2_020 + 56);
    await drag(at - 60, at - 20);
    expect(opacities()).toEqual([0, 0]);
    await scrollTo(at + 10);
    await advance(400);
    expect(opacities()).toEqual([1, 0]);

    await scrollTo(at + 310 - 20);
    expect(opacities()).toEqual([1, 0]);
    await scrollTo(at + 310 + 10);
    await advance(400);
    expect(opacities()).toEqual([1, 1]);

    // Once: away, then back, they are there.
    await scrollTo(0);
    await scrollTo(at - 20);
    expect(opacities()).toEqual([1, 1]);
    await scrollTo(at + 10);
    expect(opacities()).toEqual([1, 1]);
    expect(today().getByRole('header', { name: /Spring Boot 4/ })).toBeVisible();
  });

  test('the item that comes back up enters once, with its title', async () => {
    const items = ['12-15', '12-14', '12-13', '12-12', '12-11', '10-20'].map((day) =>
      anItem({ title: `Élément du ${day}`, created_at: `2026-${day}T09:00:00Z` }),
    );
    await showEdition({ general: stories(6) }, { content: { items } });
    await layOutScene();
    await layOut('today-forgotten', 3_180, 190);
    await advance(50);
    expect(shown('today-forgotten')).toBe(0);
    const block = within(drawn('today-forgotten'));
    expect(block.getByRole('header', { name: 'Remonté à la surface' })).toBeVisible();
    expect(block.getByRole('button', { name: /^Élément du 10-20/ })).toBeVisible();

    const at = comesAt(3_180);
    await drag(at - 60, at - 20);
    expect(shown('today-forgotten')).toBe(0);
    await scrollTo(at + 10);
    await advance(400);
    expect(shown('today-forgotten')).toBe(1);

    await scrollTo(0);
    await scrollTo(at + 10);
    expect(shown('today-forgotten')).toBe(1);
  });

  test('neither a line by itself nor the scene enters', async () => {
    await showLong();

    for (const line of today().getAllByRole('button', { name: /^Actualité/ })) {
      expect(drawnStyle(line).opacity ?? 1).toBe(1);
      expect(givenAnimation(line)).toBeNull();
    }
    expect(givenAnimation(drawn('scene-water'))).toBeNull();
    expect(shown('scene-water')).toBeUndefined();
  });

  test('The return to the top hides nothing', async () => {
    await showLong();
    await drag(200, 400);
    expect(waiting()).toContain('today-resume');

    await press(today().getByRole('button', { name: DONE }));

    expect(shown('today-resume')).toBe(1);
    for (const distance of [300, 100, 0]) {
      await scrollTo(distance);
      expect(shown('today-resume')).toBe(1);
    }
  });

  test('an edition finished on the other iPhone, which brings the page up, hides nothing', async () => {
    const app = await showLong();
    await drag(200, 400);
    expect(waiting()).toContain('today-resume');

    app.server.editions.kept = app.server.editions.kept.map((edition) => ({
      ...edition,
      read_at: '2026-12-16T05:50:00Z',
    }));
    await app.syncs({});
    await advance(50);

    expect(today().queryByRole('button', { name: DONE })).toBeNull();
    expect(shown('today-resume')).toBe(1);
  });

  test.each(['scrollEndDrag', 'momentumScrollEnd'])(
    'what the user passed is there, even if iOS told nothing of the scroll but its end: %s',
    async (event) => {
      await showLong();
      const at = comesAt(2_020);
      await fireEvent(drawn('today-screen'), 'scrollBeginDrag', {});

      await stopAt(at - 20, event);
      await advance(400);
      expect(shown('today-resume')).toBe(0);

      await stopAt(at + 10, event);
      await advance(400);
      expect(shown('today-resume')).toBe(1);
    },
  );

  test('a scroll that VoiceOver makes finds everything in its place', async () => {
    jest.mocked(AccessibilityInfo.isScreenReaderEnabled).mockResolvedValue(true);
    await showLong();
    expect(waiting()).toEqual([]);

    // Its own scroll, without a finger: the scene follows, and the strip comes.
    await scrollTo(1_900);
    expect(waiting()).toEqual([]);
    expect(shown('scene-strip-edge')).toBe(1);
  });
});

describe('The mascot greets the end of the edition', () => {
  /** How high over its place the mascot is, at each image of a second. */
  async function heights(): Promise<number[]> {
    const seen: number[] = [];
    for (let image = 0; image < 60; image += 1) {
      await advance(16);
      seen.push(-Number(moved('scene-mascot')![0]!.translateY) || 0);
    }
    return seen;
  }

  async function finishFromTheEnd() {
    await layOutScene();
    await drag(400, 1_600);
    await press(today().getByRole('button', { name: DONE }));
  }

  test('The mascot hops once', async () => {
    await showEdition({ general: stories(3) });
    await finishFromTheEnd();
    // Not before the scene is back: nobody would see it.
    await scrollTo(300);
    expect(Math.max(...(await heights()))).toBeLessThanOrEqual(0);

    await scrollTo(0);
    const hop = await heights();

    const top = hop.indexOf(Math.max(...hop));
    expect(hop[top]).toBeCloseTo(6, 0);
    // Up, then down: once.
    expect(hop.slice(0, top + 1)).toEqual(hop.slice(0, top + 1).toSorted((a, b) => a - b));
    expect(hop.slice(top)).toEqual(hop.slice(top).toSorted((a, b) => b - a));
    expect(hop.at(-1)).toBe(0);
    // Back to the top by a finger, later: it has greeted.
    await drag(200, 0);
    expect(Math.max(...(await heights()))).toBe(0);
  });

  test('The mascot does not hop once the page is taken back by a finger', async () => {
    await showEdition({ general: stories(3) });
    await finishFromTheEnd();

    await scrollTo(600);
    await drag(400, 0);

    expect(Math.max(...(await heights()))).toBe(0);
  });

  test('stopped on its way back, by a touch or not, the page does not greet later', async () => {
    const stops = {
      // iOS may say nothing of a scroll that a touch ends without dragging it.
      'a touch': () => fireEvent(drawn('today-screen'), 'touchStart', {}),
      'its end alone': () => stopAt(600),
    };
    for (const stop of Object.values(stops)) {
      await showEdition({ general: stories(3) });
      await finishFromTheEnd();
      await scrollTo(600);

      await stop();
      await advance(30 * 60_000);
      // Then the top, without a finger: a touch on the clock.
      await scrollTo(0);

      expect(Math.max(...(await heights()))).toBe(0);
    }
  });

  test('its own arrival at the top, which iOS tells too, takes nothing away', async () => {
    await showEdition({ general: stories(3) });
    await finishFromTheEnd();
    await scrollTo(300);

    await stopAt(0);
    await scrollTo(0);

    expect(Math.max(...(await heights()))).toBeCloseTo(6, 0);
  });

  test('nor at the opening', async () => {
    await showEdition({ general: stories(3) });
    await layOutScene();

    expect(Math.max(...(await heights()))).toBe(0);
  });

  test('The mascot does not hop for an edition read elsewhere', async () => {
    const app = await showEdition({ general: stories(3) });
    await layOutScene();
    await scrollTo(600);

    app.server.editions.kept = app.server.editions.kept.map((edition) => ({
      ...edition,
      read_at: '2026-12-16T05:50:00Z',
    }));
    await app.syncs({});
    expect(today().queryByRole('button', { name: DONE })).toBeNull();
    await scrollTo(0);

    expect(Math.max(...(await heights()))).toBe(0);
  });

  test('The mascot does not hop with reduced motion', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    await showEdition({ general: stories(3) });
    await finishFromTheEnd();

    await scrollTo(0);

    expect(Math.max(...(await heights()))).toBe(0);
  });
});
