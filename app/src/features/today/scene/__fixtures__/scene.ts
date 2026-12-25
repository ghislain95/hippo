// What the tests of the scene of Aujourd'hui that moves have in common: the real engine of Reanimated, on
// the app's real routes. jest lays nothing out: the places are told here, those of an iPhone of
// 402 × 874 points. To import first: what is loaded after the test library has the mock of Reanimated.
import { AccessibilityInfo, AppState, Dimensions, type AppStateStatus } from 'react-native';
import * as ReactNative from 'react-native';
import * as Haptics from 'expo-haptics';

// What moves here, before the app, whose test library puts the mock of Reanimated back for what is
// loaded after it. Not the whole screen: the app's own fakes must come before the rest of it.
import '@/features/today/usePageScroll';
import '@/ui/art/InkStroke';
import '@/ui/art/InkThread';
import '@/ui/Screen';
import '../SceneStrip';
import '../TodayScene';
import { drawnStyle, givenAnimation, resetReducedMotion } from '@/testing/motion';

import { act, fireEvent } from 'expo-router/testing-library';
import { anItem } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import {
  inTab,
  renderApp,
  setHeaderHeight,
  setTabBarHeight,
  settle,
  statusBar,
  topBar,
  topBarItems,
} from '@/testing/renderApp';
import tokens from '@/ui/theme/tokens.json';

jest.unmock('react-native-reanimated');

jest.mock('expo-haptics', () => ({
  ...jest.requireActual<typeof Haptics>('expo-haptics'),
  impactAsync: jest.fn(async () => undefined),
}));

export const [INK, IVORY] = [tokens.colors.light.text, tokens.colors.dark.text];
export const DONE = "J'ai terminé";
export const hidden = { includeHiddenElements: true };
const window = Dimensions.get('window');

/** An iPhone: its window, its native bar, and what the tab bar covers. */
export const PHONE = { width: 402, height: 874, bar: 116, tabs: 83 };
/** The one the test holds. */
export let phone = PHONE;
/** Where the water begins in the scene, and where the scene ends, with a review that waits. */
export const WATER = 219;
export const END = 439;
/** How far the strip goes under the native bar: the ink line, but its first points. */
export const INK_LINE = (402 * 52) / 440;
export const PAST_BAR = INK_LINE - 8;

/** The smallest iPhone, and where the water is in its scene. */
export const SMALL = { width: 375, height: 667, bar: 74, tabs: 49 };
export const SMALL_WATER = { water: 180, end: 397 };

export const seas = ['far', 'middle', 'near'] as const;
export const today = () => inTab('today');
export const drawn = (testID: string) => today().getByTestId(testID, hidden);
export const moved = (testID: string) => drawnStyle(drawn(testID)).transform;
export const shown = (testID: string) => drawnStyle(drawn(testID)).opacity;
export const advance = (ms: number) => act(async () => jest.advanceTimersByTime(ms));

export const layOut = (testID: string, y: number, height: number) =>
  fireEvent(drawn(testID), 'layout', {
    nativeEvent: { layout: { x: 0, y, width: phone.width, height } },
  });

/** What iOS lays out: the bars, the screen, then the water of the scene. */
export async function layOutScene({ water = WATER, end = END } = {}): Promise<void> {
  await setTabBarHeight(phone.tabs, phone.height);
  await setHeaderHeight(phone.bar);
  await layOut('today-screen', 0, phone.height);
  await layOut('scene-water', water, end - water);
  await advance(50);
}

/** Scrolls the page `distance` points from its top, as iOS tells it, under a native bar. */
export async function scrollTo(distance: number): Promise<void> {
  await fireEvent.scroll(drawn('today-screen'), {
    nativeEvent: { contentOffset: { x: 0, y: distance - phone.bar } },
  });
  await advance(50);
  // React Native tells the status bar a moment after React has drawn it.
  await advance(1);
}

/** Scrolls there and stays: what moves by itself has ended. */
export async function restAt(distance: number): Promise<void> {
  await scrollTo(distance);
  await advance(250);
}

/** A finger takes the page, brings it there slowly, then lets it go. */
export async function drag(...distances: number[]): Promise<void> {
  await fireEvent(drawn('today-screen'), 'touchStart', {});
  await fireEvent(drawn('today-screen'), 'scrollBeginDrag', {});
  for (const distance of distances) {
    await scrollTo(distance);
  }
}

/** The page stops there: iOS tells JavaScript, apart from the scroll itself. */
export const stopAt = (distance: number, event = 'momentumScrollEnd') =>
  fireEvent(drawn('today-screen'), event, {
    nativeEvent: { contentOffset: { x: 0, y: distance - phone.bar } },
  });

export const appBecomes = async (state: AppStateStatus) => {
  await act(async () => {
    jest.replaceProperty(AppState, 'currentState', state);
    jest
      .mocked(AppState.addEventListener)
      .mock.calls.forEach(([type, listener]) => type === 'change' && listener(state));
  });
  await settle();
};

/** Aujourd'hui at an hour of a phone in Paris, laid out. */
export async function showAt(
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

/**
 * What moves by itself in the page, once for each view the iPhone moves at each image. Not the title of an
 * edition, that rises once at the opening (`Title`): read by `titleOpening`.
 */
export const moving = () =>
  drawn('today-screen')
    .queryAll((view) => {
      const given = givenAnimation(view);
      const opens =
        view.props.testID === 'title-opening' && given?.animationIterationCount === undefined;
      return given !== null && given.animationPlayState !== 'paused' && !opens;
    })
    .map(({ props }) => String(props.testID));
export const times = (count: number, testID: string) => Array<string>(count).fill(testID);
export const [STARS, WAVES, GLITTER, NEAR] = [
  times(3, 'scene-stars'),
  ['wave-far-drift', 'wave-middle-drift'],
  times(3, 'scene-glitter'),
  'wave-near-drift',
];
export const MASCOT = ['mascot-body', ...times(10, 'mascot-strip')];
/** All that does by day, then at dusk, once the moon is up, then by night, when the mascot sleeps. */
export const ALL = [...WAVES, ...GLITTER, ...MASCOT, NEAR, 'scene-shade'];
export const AT_DUSK = [...STARS, ...WAVES, ...GLITTER, ...MASCOT, NEAR];
export const BY_NIGHT = [...STARS, ...WAVES, ...GLITTER, 'mascot-body', NEAR];

/** The theme of the iPhone, light until a test says so. */
let scheme: 'light' | 'dark' = 'light';
export const inTheme = (given: typeof scheme) => {
  scheme = given;
};

export const hold = async (held: typeof PHONE) => {
  phone = held;
  const { width, height } = held;
  await act(async () => Dimensions.set({ window: { ...window, width, height, fontScale: 1 } }));
};

/** What this is at each image over `ms`. */
export async function film<Seen>(ms: number, read: () => Seen): Promise<Seen[]> {
  const seen: Seen[] = [];
  for (let passed = 0; passed < ms; passed += 16) {
    await advance(16);
    seen.push(read());
  }
  return seen;
}

/** How many times the iPhone has ticked under the finger. */
export const ticks = () => jest.mocked(Haptics.impactAsync).mock.calls.length;

/** How much of the water of the strip is there, by itself, then whether its line may be. */
export const strip = () => [shown('scene-strip-turn')!, shown('scene-strip-edge')!];
/** What the native bar is written in, and the clock over it. */
export const bar = () => ({
  title: topBar('today').titleColor,
  glass: topBar('today').userInterfaceStyle,
  status: statusBar(),
  icons: [...new Set(topBarItems('today').map(({ tintColor }) => tintColor))],
});

/** An iPhone of 402 points in the light theme, that neither reduces motion nor reads aloud, for each test. */
export function aroundEachTest(): void {
  beforeEach(async () => {
    inTheme('light');
    jest.spyOn(ReactNative, 'useColorScheme').mockImplementation(() => scheme);
    jest.spyOn(AppState, 'addEventListener');
    jest.mocked(Haptics.impactAsync).mockClear();
    resetReducedMotion();
    jest.mocked(AccessibilityInfo.isScreenReaderEnabled).mockResolvedValue(false);
    await hold(PHONE);
  });

  afterEach(async () => {
    await act(async () => Dimensions.set({ window }));
    jest.restoreAllMocks();
    await tearDown();
  });
}
