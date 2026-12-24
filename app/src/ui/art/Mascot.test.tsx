// The mascot (art-direction design D6), on the real engine of Reanimated and on real routes. jest
// plays no CSS animation: what is checked is the movement the engine is given, and taken away.
import { AccessibilityInfo, AppState, StyleSheet, View, type AppStateStatus } from 'react-native';
import * as ReactNative from 'react-native';

import { givenAnimation, swingAt } from '@/testing/motion';
import { AMBIENT_MS } from '@/ui/motion/movements';
import { useScrollPosition } from '@/ui/motion/scroll';
import { Screen } from '@/ui/Screen';

import manifest from '../../../art/manifest.json';

import { Mascot } from './Mascot';
import { EYELID, mascotPoses, type Pose } from './mascotPoses';

// After what is above, which has the real engine by then: this library puts the mock back for what
// is loaded after it.
import { router, Stack } from 'expo-router';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';

jest.unmock('react-native-reanimated');

const hidden = { includeHiddenElements: true };
const HEIGHT = 268;
/** Where the mascot is in the window, at the top of the screen, and the height of the window. */
const TOP = 100;
const { height: WINDOW } = ReactNative.Dimensions.get('window');

function Scrolled({ pose }: { pose: Pose }) {
  const position = useScrollPosition();
  return (
    <Screen testID="screen" position={position}>
      <Mascot pose={pose} height={HEIGHT} scroll={position} />
      <View style={{ height: 3 * WINDOW }} />
    </Screen>
  );
}

/** The mascot on the screen shown, on real routes: another screen can be opened above it. */
async function show(
  pose: Pose,
  { scrolls = false, ground }: { scrolls?: boolean; ground?: 'light' | 'dark' } = {},
) {
  await renderRouter({
    _layout: () => <Stack />,
    index: () =>
      scrolls ? <Scrolled pose={pose} /> : <Mascot pose={pose} height={HEIGHT} ground={ground} />,
    other: () => <View />,
  });
  await advance(0);
}

const advance = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
const body = () => screen.getByTestId('mascot-body', hidden);
const styleOf = (testID: string) =>
  StyleSheet.flatten(screen.getByTestId(testID, hidden).props.style);
const isMoving = () => givenAnimation(body()) !== null;
/** Whether the eyelid is drawn, over the eye. */
const isClosed = () =>
  screen.queryByTestId('mascot-eyelid', hidden) !== null && styleOf('mascot-eyelid').opacity !== 0;

/** At rest: no movement, in the place and at the size it has without one, its eye open. */
function expectAtRest() {
  expect(isMoving()).toBe(false);
  expect(styleOf('mascot-body').transform).toBeUndefined();
  expect(isClosed()).toBe(false);
}

/** How long the eye was closed, each time, over `ms` from now. */
async function blinksOver(ms: number): Promise<number[]> {
  const step = 10;
  const blinks: number[] = [];
  let before = isClosed();
  for (let passed = 0; passed < ms; passed += step) {
    await advance(step);
    const closed = isClosed();
    if (closed) {
      blinks.push((before ? (blinks.pop() ?? 0) : 0) + step);
    }
    before = closed;
  }
  return blinks;
}

const appBecomes = (state: AppStateStatus) =>
  act(async () => {
    jest.replaceProperty(AppState, 'currentState', state);
    jest
      .mocked(AppState.addEventListener)
      .mock.calls.forEach(([type, listener]) => type === 'change' && listener(state));
  });

/** Where the screen is scrolled, and where the mascot is laid out in it. */
let scrolled = 0;
let laidAt = TOP;

/** iOS lays the mascot out `top` points down the window, were the screen at its top. */
const layOutAt = async (top: number) => {
  laidAt = top;
  await fireEvent(screen.getByTestId('mascot', hidden), 'layout', {
    nativeEvent: { layout: { x: 16, y: top, width: 158, height: HEIGHT } },
  });
  await advance(50);
};

const scrollTo = async (y: number) => {
  scrolled = y;
  await fireEvent.scroll(screen.getByTestId('screen', hidden), {
    nativeEvent: { contentOffset: { x: 0, y } },
  });
  await advance(50);
};

beforeEach(() => {
  jest.useFakeTimers();
  scrolled = 0;
  // React Native's jest setup gives a View a `measureInWindow` that never answers.
  jest
    .spyOn(
      (View as unknown as { prototype: { measureInWindow: jest.Mock } }).prototype,
      'measureInWindow',
    )
    .mockImplementation((tell: (...box: number[]) => void) =>
      tell(16, laidAt - scrolled, 158, HEIGHT),
    );
  jest.spyOn(AppState, 'addEventListener');
  jest.spyOn(ReactNative, 'useColorScheme').mockReturnValue('light');
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(false);
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('The mascot has four poses and says nothing', () => {
  const poses = ['awake', 'asleep', 'reading', 'diving'] as const;

  test('Each pose has its drawing in each theme', async () => {
    const seen = new Set<string>();
    for (const scheme of ['light', 'dark'] as const) {
      jest.spyOn(ReactNative, 'useColorScheme').mockReturnValue(scheme);
      for (const pose of poses) {
        await show(pose);
        const { source } = screen.getByTestId('mascot-drawing', hidden).props;
        seen.add(JSON.stringify(source));
        const night = scheme === 'dark' ? '-night' : '';
        const { width, height } = manifest.images[`art/mascot-${pose}${night}.png`];
        const frame = styleOf('mascot');
        expect(frame.height).toBe(HEIGHT);
        expect(Number(frame.width) / HEIGHT).toBeCloseTo(width / height, 2);
        await screen.unmount();
      }
    }

    expect(seen.size).toBe(8);
  });

  test('VoiceOver does not meet the mascot', async () => {
    for (const pose of poses) {
      await show(pose);

      expect(screen.queryByTestId('mascot')).toBeNull();
      expect(screen.queryByTestId('mascot-drawing')).toBeNull();
      expect(screen.getByTestId('mascot', hidden)).toHaveProp('accessibilityElementsHidden', true);
      await screen.unmount();
    }
  });

  test('The mascot keeps its edge under a night sky', async () => {
    const drawn = () => screen.getByTestId('mascot-drawing', hidden).props.source;
    for (const pose of poses) {
      const { light, dark } = mascotPoses[pose].images;
      expect(light).not.toEqual(dark);

      // In the light theme, under the sky of the morning, then of the night.
      await show(pose, { ground: 'light' });
      expect(drawn()).toEqual(light);
      await screen.unmount();
      await show(pose, { ground: 'dark' });
      expect(drawn()).toEqual(dark);
      await screen.unmount();
    }
  });

  // Where the eye is in the images themselves: `app/art/eye.test.js`.
  test.each(['awake', 'reading', 'diving'] as const)(
    'the eyelid of the %s mascot is on its eye, at any height',
    async (pose) => {
      await show(pose);
      const { box, eye } = mascotPoses[pose];
      const [frame, lid] = [styleOf('mascot'), styleOf('mascot-eyelid')];
      const middle = (start: unknown, size: unknown) => Number(start) + Number(size) / 2;

      expect(middle(lid.left, lid.width) / Number(frame.width)).toBeCloseTo(eye!.x / box.width);
      expect(middle(lid.top, lid.height) / HEIGHT).toBeCloseTo(eye!.y / box.height);
      expect(Number(lid.width) / HEIGHT).toBeCloseTo(EYELID / box.height);
      expect(lid.height).toBe(lid.width);
    },
  );
});

describe('The mascot moves only while it is seen', () => {
  test('The awake mascot moves and blinks', async () => {
    await show('awake');
    expect(givenAnimation(body())).toMatchObject({
      animationName: {
        from: { transform: [{ translateY: 4 }] },
        to: { transform: [{ translateY: -4 }] },
      },
      animationDuration: 3_500,
      animationDirection: 'alternate',
    });

    const blinks = await blinksOver(6_000);

    expect(isMoving()).toBe(true);
    expect(blinks).toHaveLength(1);
    expect(blinks[0]).toBeLessThanOrEqual(200);
    expect(blinks[0]).toBeGreaterThanOrEqual(100);
  });

  test('The asleep mascot breathes without blinking', async () => {
    await show('asleep');
    expect(givenAnimation(body())).toMatchObject({
      animationName: {
        from: { transform: [{ scale: 1 }] },
        to: { transform: [{ scale: 1.03 }] },
      },
      animationDuration: 4_500,
      animationDirection: 'alternate',
    });

    expect(await blinksOver(10_000)).toEqual([]);

    expect(isMoving()).toBe(true);
    expect(screen.queryByTestId('mascot-eyelid', hidden)).toBeNull();
  });

  test('the reading mascot sways, the diving one is moved by its screen alone', async () => {
    await show('reading');
    expect(givenAnimation(body())).toMatchObject({
      animationName: {
        from: { transform: [{ rotate: '-2deg' }] },
        to: { transform: [{ rotate: '2deg' }] },
      },
      animationDuration: 3_000,
    });
    expect(await blinksOver(6_000)).toHaveLength(1);
    await screen.unmount();

    await show('diving');
    expect(isMoving()).toBe(false);
    expect(await blinksOver(6_000)).toHaveLength(1);
  });

  test('The mascot rests when another screen is shown', async () => {
    await show('awake');
    expect(isMoving()).toBe(true);

    await act(async () => router.push('/other'));
    expectAtRest();
    expect(await blinksOver(6_000)).toEqual([]);

    await act(async () => router.back());
    expect(isMoving()).toBe(true);
    expect(await blinksOver(6_000)).toHaveLength(1);
  });

  test('The mascot rests while the app is in the background', async () => {
    await show('awake');
    // Its eye closed, at the moment the app leaves.
    await advance(5_450);
    expect(isClosed()).toBe(true);

    await appBecomes('background');
    expectAtRest();
    expect(await blinksOver(6_000)).toEqual([]);

    await appBecomes('active');
    expect(isMoving()).toBe(true);
    expect(await blinksOver(6_000)).toHaveLength(1);
  });

  test('The mascot rests once scrolled out of sight', async () => {
    await show('awake', { scrolls: true });
    await layOutAt(TOP);
    expect(isMoving()).toBe(true);

    // Its last points still show, then none.
    await scrollTo(TOP + HEIGHT - 10);
    expect(isMoving()).toBe(true);
    await scrollTo(TOP + HEIGHT + 10);
    expectAtRest();
    expect(await blinksOver(6_000)).toEqual([]);

    await scrollTo(0);
    expect(isMoving()).toBe(true);
    expect(await blinksOver(6_000)).toHaveLength(1);
  });

  test('the mascot rests under the bottom of the window, until it is scrolled into it', async () => {
    await show('awake', { scrolls: true });
    await layOutAt(WINDOW + 50);
    expectAtRest();

    await scrollTo(40);
    expectAtRest();
    await scrollTo(60);
    expect(isMoving()).toBe(true);
  });

  test('the mascot laid out on a screen already scrolled is where it is seen', async () => {
    await show('awake', { scrolls: true });
    await scrollTo(1_000);

    await layOutAt(1_000 + TOP);
    expect(isMoving()).toBe(true);

    await scrollTo(1_000 + TOP + HEIGHT + 10);
    expectAtRest();
    // Something above it grew: it is laid out again, lower, and in sight.
    await layOutAt(1_000 + TOP + HEIGHT + 200);
    expect(isMoving()).toBe(true);
  });

  test('The mascot rests after a minute', async () => {
    await show('awake');
    await advance(59_000);
    expect(isMoving()).toBe(true);
    await advance(1_000);

    expectAtRest();
    expect(await blinksOver(12_000)).toEqual([]);

    // Shown again, it moves again, for another minute.
    await appBecomes('background');
    await appBecomes('active');
    expect(isMoving()).toBe(true);
    await advance(60_000);
    expectAtRest();
  });

  test('the minute starts again each time the mascot is shown', async () => {
    await show('awake');
    await advance(30_000);
    await appBecomes('background');
    await advance(10_000);
    await appBecomes('active');

    await advance(59_000);
    expect(isMoving()).toBe(true);
    await advance(1_000);
    expectAtRest();
  });

  test.each(['awake', 'asleep', 'reading'] as const)(
    'the %s mascot starts and ends its minute in its place, without a jump',
    async (pose) => {
      await show(pose);
      const given = givenAnimation(body())!;
      const { from, to } = given.animationName as Record<
        'from' | 'to',
        { transform: Record<string, number | string>[] }
      >;
      const [[step, start]] = Object.entries(from.transform[0]!) as [[string, number | string]];
      const [low, high] = [start, to.transform[0]![step]].map((end) => parseFloat(String(end)));
      const placeAt = (ms: number) => low! + (high! - low!) * swingAt(given, ms);

      const inItsPlace = step === 'scale' ? 1 : 0;
      expect(placeAt(0)).toBeCloseTo(inItsPlace);
      expect(placeAt(60_000)).toBeCloseTo(inItsPlace);
      expect(placeAt(1_000)).not.toBeCloseTo(inItsPlace);
    },
  );

  test('The mascot is still with reduced motion', async () => {
    await show('awake');
    expect(isMoving()).toBe(true);

    await act(async () => {
      jest.mocked(AccessibilityInfo.addEventListener).mock.calls.forEach(([type, listener]) => {
        if (type === 'reduceMotionChanged') {
          (listener as (reduced: boolean) => void)(true);
        }
      });
    });

    expectAtRest();
    expect(await blinksOver(6_000)).toEqual([]);
  });

  test('in a scene, the mascot moves by the answer of the scene, and follows nothing itself', async () => {
    const showMoved = async (moves: boolean) => {
      jest.mocked(AppState.addEventListener).mockClear();
      await renderRouter({
        _layout: () => <Stack />,
        index: () => <Mascot pose="awake" height={HEIGHT} moves={moves} />,
      });
    };
    const followers = () =>
      jest.mocked(AppState.addEventListener).mock.calls.filter(([type]) => type === 'change');

    await showMoved(true);
    expect(followers()).toEqual([]);
    await advance(AMBIENT_MS + 1_000);
    expect(isMoving()).toBe(true);
    await screen.unmount();

    await showMoved(false);
    expectAtRest();
  });
});
