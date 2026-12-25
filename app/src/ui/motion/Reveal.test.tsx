// What is further down enters once, when it first comes into view (fiche-redesign design D6), on the
// real engine of Reanimated.
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useRef } from 'react';
import {
  AccessibilityInfo,
  AppState,
  Text,
  type AppStateStatus,
  type ScrollViewInstance,
} from 'react-native';
import Animated from 'react-native-reanimated';

import { drawnStyle } from '@/testing/motion';
import { followNativeScroll } from '@/testing/nativeScroll';

import {
  Reveal,
  RevealColumn,
  RevealScope,
  useReveals,
  type Reveals,
  type VisibleArea,
} from './Reveal';
import { useFollowedScroll } from './scroll';

jest.unmock('react-native-reanimated');

const AREA: VisibleArea = { top: 0, height: 800, under: 90 };
/** Under a native bar 100 points high. */
const REST = -100;

let reveals: Reveals;
let scroll: ReturnType<typeof followNativeScroll>;

type SceneProps = {
  names: string[];
  plays?: boolean;
  area?: VisibleArea | null;
  /** Two views, one in the other, around the parts. */
  inBlock?: boolean;
};

function Scene({ names, plays = true, area = AREA, inBlock = false }: SceneProps) {
  const own = useRef<ScrollViewInstance | null>(null);
  const { ref, position } = useFollowedScroll(own, REST);
  const scope = useReveals(position);
  const parts = names.map((name) => (
    <Reveal key={name} testID={name}>
      <Text>{name}</Text>
    </Reveal>
  ));
  return (
    <RevealScope value={plays ? scope : null}>
      <Animated.ScrollView
        ref={ref}
        testID="screen"
        onLayout={() => {
          reveals = scope;
          if (area !== null) {
            scope.measure(area);
          }
        }}
      >
        {inBlock ? (
          <RevealColumn testID="block">
            <RevealColumn testID="column">{parts}</RevealColumn>
          </RevealColumn>
        ) : (
          parts
        )}
      </Animated.ScrollView>
    </RevealScope>
  );
}

const HIDDEN = { opacity: 0, transform: [{ translateY: 24 }] };
const SHOWN = { opacity: 1, transform: [{ translateY: 0 }] };
const part = (name: string) => drawnStyle(screen.getByTestId(name));
const advance = (ms: number) => act(async () => jest.advanceTimersByTime(ms));

/** Lays a part out as iOS tells it, 300 points high unless said. */
const layOut = async (name: string, y: number, height = 300) => {
  await fireEvent(screen.getByTestId(name), 'layout', {
    nativeEvent: { layout: { x: 0, y, width: 400, height } },
  });
  await advance(20);
};

/** A screen with parts at these tops, opened. */
async function open(tops: Record<string, number>, props: Partial<SceneProps> = {}) {
  const view = await render(<Scene names={Object.keys(tops)} {...props} />);
  await fireEvent(screen.getByTestId('screen'), 'layout', {});
  for (const [name, y] of Object.entries(tops)) {
    await layOut(name, y);
  }
  return view;
}

/** A finger takes the screen `y` points further than its top, then goes on slowly. */
async function drag(...ys: number[]) {
  await act(async () => reveals.touch());
  for (const y of ys) {
    await scroll(REST + y);
  }
}

/** The screen goes, for another one. */
const tearDownScene = () => screen.unmount();

/** What `AppState` tells while the test runs. */
const appBecomes = (state: AppStateStatus) =>
  act(async () => {
    jest
      .mocked(AppState.addEventListener)
      .mock.calls.forEach(([type, listener]) => type === 'change' && listener(state));
  });

beforeEach(() => {
  jest.useFakeTimers();
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(false);
  jest.mocked(AccessibilityInfo.isScreenReaderEnabled).mockResolvedValue(false);
  jest.spyOn(AppState, 'addEventListener');
  scroll = followNativeScroll();
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('What is further down enters once, when it first comes into view', () => {
  test('A part enters when the scroll reaches it', async () => {
    await open({ a: 0, b: 400, c: 900 });
    expect(part('c')).toEqual(HIDDEN);

    // Its top is 900 points down: ten points short of it, then past it.
    await drag(70, 90);
    expect(part('c')).toEqual(HIDDEN);
    await scroll(REST + 110);
    await advance(60);
    const { opacity = 0, transform } = part('c');
    expect(opacity).toBeGreaterThan(0);
    expect(opacity).toBeLessThan(1);
    expect(transform?.[0]?.translateY).toBeCloseTo((1 - opacity) * 24);
    // 400 ms in all.
    await advance(300);
    expect(part('c').opacity).toBeLessThan(1);
    await advance(60);
    expect(part('c')).toEqual(SHOWN);

    // Away, then back: there at once.
    await scroll(REST, 500);
    await scroll(REST + 110, 500);
    expect(part('c')).toEqual(SHOWN);
  });

  test('What was visible at the opening does not move', async () => {
    await open({ a: 0, b: 799, c: 900 });
    for (const name of ['a', 'b']) {
      expect(part(name)).toEqual(SHOWN);
    }

    await drag(30, 60, 90);
    for (const name of ['a', 'b']) {
      expect(part(name)).toEqual(SHOWN);
    }
  });

  test('what already shows through the bar at the bottom does not go away', async () => {
    await open({ a: 0, b: 889, c: 890 });

    expect(part('b')).toEqual(SHOWN);
    expect(part('c')).toEqual(HIDDEN);
  });

  test('A part taller than the screen is simply there', async () => {
    const view = await open({ a: 0 });
    await view.rerender(<Scene names={['a', 'long']} />);
    await layOut('long', 900, 2_000);
    expect(part('long')).toEqual(SHOWN);

    await drag(90, 110);
    expect(part('long')).toEqual(SHOWN);
  });

  test('A scroll made by the app plays nothing', async () => {
    const tops = { a: 0, b: 900, c: 1_300, d: 1_700, e: 2_100, f: 2_500 };
    const below = Object.keys(tops).slice(1);
    await open(tops);
    for (const name of below) {
      expect(part(name)).toEqual(HIDDEN);
    }

    await act(async () => reveals.settle());
    await advance(1);
    // Before the first event of the scroll, then all along.
    for (const y of [0, 20, 700, 1_400, 1_750, 1_760]) {
      await scroll(REST + y);
      for (const name of below) {
        expect(part(name)).toEqual(SHOWN);
      }
    }
  });

  test('With reduced motion or VoiceOver nothing waits to be seen', async () => {
    const setting = { reduceMotion: 'isReduceMotionEnabled', voiceOver: 'isScreenReaderEnabled' };
    for (const asked of Object.values(setting) as (keyof typeof AccessibilityInfo)[]) {
      jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(false);
      jest.mocked(AccessibilityInfo.isScreenReaderEnabled).mockResolvedValue(false);
      jest.mocked(AccessibilityInfo[asked] as () => Promise<boolean>).mockResolvedValue(true);
      const view = await open({ a: 0, b: 900, c: 1_300 });
      for (const name of ['a', 'b', 'c']) {
        expect(part(name)).toEqual(SHOWN);
      }

      await drag(90, 110);
      expect(part('b')).toEqual(SHOWN);
      await view.unmount();
    }
  });

  test('A part not laid out is visible', async () => {
    const view = await open({ a: 0 });
    await view.rerender(<Scene names={['a', 'unknown']} />);
    await advance(300);

    expect(part('unknown')).toEqual(SHOWN);
  });
});

describe('A part is hidden only when it can enter', () => {
  test('a scroll faster than its entrance finds it there', async () => {
    await open({ a: 0, b: 900 });

    // 200 points in a frame.
    await drag(0, 200);

    expect(part('b')).toEqual(SHOWN);
  });

  test('a slow scroll plays it whatever the pace of the screen', async () => {
    await open({ a: 0, b: 900 });

    // Just under 1 500 points a second, told every 16 ms, then every 8.
    await drag(85);
    await scroll(REST + 85 + 24, 16);
    expect(part('b').opacity).toBeLessThan(1);
    await tearDownScene();

    await open({ a: 0, b: 900 });
    await drag(90);
    await scroll(REST + 90 + 12, 8);
    expect(part('b').opacity).toBeLessThan(1);
  });

  test('over 1 500 points a second it is there, whatever the pace of the screen', async () => {
    await open({ a: 0, b: 900 });
    await drag(85);
    await scroll(REST + 85 + 28, 16);
    expect(part('b')).toEqual(SHOWN);
    await tearDownScene();

    await open({ a: 0, b: 900 });
    await drag(90);
    await scroll(REST + 90 + 15, 8);
    expect(part('b')).toEqual(SHOWN);
  });

  test('a scroll that becomes fast does not cut an entrance that has begun', async () => {
    await open({ a: 0, b: 900 });
    await drag(90, 110);
    await advance(32);
    const { opacity: before = 0 } = part('b');
    expect(before).toBeGreaterThan(0);

    // 290 points in a frame.
    await scroll(REST + 400);

    const { opacity = 0 } = part('b');
    expect(opacity).toBeGreaterThan(before);
    expect(opacity).toBeLessThan(1);
  });

  test('it goes on entering while the scroll goes on', async () => {
    await open({ a: 0, b: 900 });

    await drag(...Array.from({ length: 27 }, (_, frame) => 90 + 11 * (frame + 1)));

    // 26 frames since it started: more than the 400 ms it takes.
    expect(part('b')).toEqual(SHOWN);
  });

  test('a part that the user already reached when it is laid out is there', async () => {
    const view = await open({ a: 0 });
    await view.rerender(<Scene names={['a', 'b']} />);
    // The finger is faster than JavaScript, which does not know of it yet.
    await scroll(REST + 200);

    await layOut('b', 900);

    expect(part('b')).toEqual(SHOWN);
  });

  test('a part seen at the opening is not hidden by a new layout', async () => {
    await open({ a: 0, b: 700 });

    // What is above it grew: it is now below the visible area.
    await layOut('b', 900);

    expect(part('b')).toEqual(SHOWN);
  });

  test('a part laid out once the user scrolls is there', async () => {
    const view = await open({ a: 0 });
    await drag(10);
    await view.rerender(<Scene names={['a', 'late']} />);
    await layOut('late', 900);

    expect(part('late')).toEqual(SHOWN);
  });

  test('nothing waits on a screen that plays no entrance', async () => {
    await open({ a: 0, b: 900 }, { plays: false });

    expect(part('b')).toEqual({});
  });

  test('nothing waits before iOS says whether VoiceOver runs', async () => {
    let answer: (running: boolean) => void = () => undefined;
    jest
      .mocked(AccessibilityInfo.isScreenReaderEnabled)
      .mockReturnValue(new Promise((resolve) => (answer = resolve)));
    await open({ a: 0, b: 900 });
    expect(part('b')).toEqual(SHOWN);

    await act(async () => answer(false));
    await advance(20);
    expect(part('b')).toEqual(HIDDEN);
  });

  test('nothing waits before the screen is laid out', async () => {
    await open({ a: 0, b: 900 }, { area: null });
    expect(part('b')).toEqual(SHOWN);

    await act(async () => reveals.measure(AREA));
    await advance(20);
    expect(part('b')).toEqual(HIDDEN);
  });

  test('a part that a new layout brings into view is not left hidden', async () => {
    await open({ a: 0, b: 900 });

    // The texts are smaller: nothing scrolled.
    await layOut('b', 700);
    await advance(420);

    expect(part('b')).toEqual(SHOWN);
  });

  test('a part that a new layout pushes away waits where it is', async () => {
    await open({ a: 0, b: 900 });
    await drag(10);
    await layOut('b', 1_000);

    await scroll(REST + 110, 200);
    expect(part('b')).toEqual(HIDDEN);
    await scroll(REST + 210, 200);
    await advance(420);
    expect(part('b')).toEqual(SHOWN);
  });
});

describe('A part in a block of the screen is where it is in the page', () => {
  /** Cards of 280 points, in a column 60 points down its block, the block `top` points down the page. */
  async function openCards(top: number | null, names = ['a', 'b', 'c', 'd', 'e']) {
    const view = await open(Object.fromEntries(names.map((name, index) => [name, index * 300])), {
      inBlock: true,
    });
    await layOut('column', 60);
    if (top !== null) {
      await layOut('block', top, 1_600);
    }
    return view;
  }
  const hiddenOnes = () => ['a', 'b', 'c', 'd', 'e'].filter((name) => part(name).opacity === 0);

  test('each card of a block taller than the screen enters, once, when it is reached', async () => {
    await openCards(500);
    // Their tops: 560, 860, 1 160, 1 460, 1 760; the screen shows 800 points, and 90 under a bar.
    expect(hiddenOnes()).toEqual(['c', 'd', 'e']);

    await drag(340);
    expect(hiddenOnes()).toEqual(['c', 'd', 'e']);
    await scroll(REST + 365);
    await advance(60);
    expect(part('c').opacity).toBeGreaterThan(0);
    expect(part('c').opacity).toBeLessThan(1);
    expect(hiddenOnes()).toEqual(['d', 'e']);
    await advance(400);
    await scroll(REST, 500);
    await scroll(REST + 365, 500);
    expect(part('c')).toEqual(SHOWN);
  });

  test('a card waits further down when something comes above its block, and enters there', async () => {
    await openCards(500);
    await layOut('block', 700, 1_600);

    await drag(365, 555);
    expect(hiddenOnes()).toEqual(['c', 'd', 'e']);
    await scroll(REST + 565);
    await advance(420);
    expect(part('c')).toEqual(SHOWN);
  });

  test('cards that go up when one leaves are never left hidden in view', async () => {
    const view = await openCards(500);
    await drag(100);
    await view.rerender(<Scene names={['b', 'c', 'd', 'e']} inBlock />);
    // The finger does not move: `c` now begins at 860 points, 100 points above the lower edge.
    for (const [index, name] of ['b', 'c', 'd', 'e'].entries()) {
      await layOut(name, index * 300);
    }

    expect(part('c')).toEqual(SHOWN);
    expect(part('d')).toEqual(HIDDEN);
  });

  test('a card whose block was never laid out is visible', async () => {
    await openCards(null);

    expect(hiddenOnes()).toEqual([]);
  });

  test('a column keeps its content to itself: what moves elsewhere on the page does not look into it', async () => {
    await open({ a: 0, b: 400 }, { inBlock: true });
    for (const column of ['block', 'column']) {
      expect(screen.getByTestId(column).props.collapsable).toBe(false);
    }
  });

  test('outside a screen that reveals, a column is a simple view', async () => {
    await open({ a: 0, b: 900 }, { plays: false, inBlock: true });
    await layOut('column', 60);

    expect(part('b')).toEqual({});
  });
});

describe('Nothing passed stays hidden when Reanimated is told nothing of the scroll', () => {
  const tops = { a: 0, b: 900, c: 1_300, d: 1_499, e: 1_501, f: 2_500 };

  /** The finger is let go, or the screen stops: JavaScript alone is told, `y` points from the top. */
  const stops = async (y: number) => {
    await act(async () => reveals.stopped(y));
    await advance(1);
  };

  test('A scroll that only JavaScript is told of leaves nothing hidden behind it', async () => {
    await open(tops);
    await act(async () => reveals.touch());
    // 700 points, told to JavaScript only.
    for (const y of [200, 450, 700]) {
      await fireEvent.scroll(screen.getByTestId('screen'), {
        nativeEvent: { contentOffset: { x: 0, y: REST + y } },
      });
    }
    await advance(1_000);
    expect(part('b')).toEqual(HIDDEN);

    await stops(700);

    // 1 500 points down is the lower edge of what shows.
    for (const name of ['a', 'b', 'c', 'd']) {
      expect(part(name)).toEqual(SHOWN);
    }
    for (const name of ['e', 'f']) {
      expect(part(name)).toEqual(HIDDEN);
    }
  });

  test('the momentum that follows is caught up where it stops', async () => {
    await open(tops);
    await act(async () => reveals.touch());

    await stops(150);
    expect(part('b')).toEqual(SHOWN);
    expect(part('c')).toEqual(HIDDEN);
    await stops(1_800);

    for (const name of ['c', 'd', 'e', 'f']) {
      expect(part(name)).toEqual(SHOWN);
    }
  });

  test('back at the top by the status bar, what was passed stays, and nothing hidden shows', async () => {
    await open(tops);
    await act(async () => reveals.touch());
    await stops(550);

    // iOS tells neither the end of a drag nor the end of a momentum.
    await advance(500);
    for (const name of ['a', 'b', 'c']) {
      expect(part(name)).toEqual(SHOWN);
    }

    // The next gesture goes on from there.
    await stops(700);
    expect(part('d')).toEqual(SHOWN);
  });

  test('the end of a gesture does not cut an entrance that has begun', async () => {
    await open(tops);
    await drag(90, 110);
    await advance(32);
    expect(part('b').opacity).toBeGreaterThan(0);

    await stops(110);

    expect(part('b').opacity).toBeLessThan(1);
    // Nor does it bring what the scroll did not reach.
    expect(part('c')).toEqual(HIDDEN);
    await advance(420);
    expect(part('b')).toEqual(SHOWN);
  });

  test('told of the scroll again, Reanimated brings in the next ones', async () => {
    await open(tops);
    await act(async () => reveals.touch());
    await stops(450);

    await scroll(REST + 495, 200);
    expect(part('d')).toEqual(HIDDEN);
    await scroll(REST + 705, 200);
    await advance(60);

    expect(part('d').opacity).toBeGreaterThan(0);
    expect(part('d').opacity).toBeLessThan(1);
  });
});

describe('Nothing stays hidden when the screen is left or read aloud', () => {
  test.each(['inactive', 'background'] as const)('the app becomes %s', async (state) => {
    await open({ a: 0, b: 900 });

    await appBecomes(state);
    await advance(1);

    expect(part('b')).toEqual(SHOWN);
  });

  test('coming to the front hides nothing and shows nothing', async () => {
    await open({ a: 0, b: 900 });

    await appBecomes('active');
    await advance(20);

    expect(part('b')).toEqual(HIDDEN);
  });

  test('VoiceOver starts', async () => {
    const listen = jest.spyOn(AccessibilityInfo, 'addEventListener');
    await open({ a: 0, b: 900 });

    await act(async () => {
      listen.mock.calls.forEach(
        ([type, tell]) => type === 'screenReaderChanged' && (tell as (on: boolean) => void)(true),
      );
    });
    await advance(1);

    expect(part('b')).toEqual(SHOWN);
  });
});

test('without a scope, a part is simply there', async () => {
  await render(
    <Reveal testID="alone">
      <Text>Seule</Text>
    </Reveal>,
  );

  expect(part('alone')).toEqual({});
});
