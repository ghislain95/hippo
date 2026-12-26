// The scroll position a screen shares (motion-foundation design D5), on the real engine of
// Reanimated.
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useRef } from 'react';
import {
  AccessibilityInfo,
  Text,
  View,
  type FlatList,
  type ScrollViewInstance,
} from 'react-native';
import Animated from 'react-native-reanimated';

import { drawnStyle } from '@/testing/motion';
import { followNativeScroll } from '@/testing/nativeScroll';
import { Screen } from '@/ui/Screen';

import {
  useFollowedList,
  useFollowedScroll,
  useGlide,
  useLaidOut,
  useParallax,
  useScrollPosition,
  useStretch,
  type FollowedList,
} from './scroll';

jest.unmock('react-native-reanimated');

/** A screen, and a drawing outside it that follows it by a quarter. */
function Scene({ from }: { from?: number }) {
  const position = useScrollPosition();
  const follows = useParallax(position, 0.25, from);
  return (
    <>
      <Animated.View testID="follower" style={follows} />
      <Screen testID="screen" position={position}>
        <Text>Contenu</Text>
      </Screen>
    </>
  );
}

const onScroll = jest.fn();
let list: FollowedList | null = null;
let rows: FlatList<string> | null = null;

/** A list under a bar 200 points high, which keeps its own `onScroll`. */
function Listed() {
  const own = useRef<FlatList<string> | null>(null);
  const { ref, followed } = useFollowedList(own);
  return (
    <Animated.FlatList
      ref={ref}
      testID="list"
      data={['Contenu']}
      renderItem={({ item }) => <Text>{item}</Text>}
      onScroll={onScroll}
      onLayout={() => {
        rows = own.current;
        list = followed;
        followed.bar.set(200);
      }}
    />
  );
}

/** A list under a bar 200 points high, and in its header a line whose drawing glides. */
function Gliding() {
  const { ref, followed } = useFollowedList(useRef<FlatList<string> | null>(null));
  const line = useLaidOut(followed.bar);
  const glide = useGlide(followed.distance, line, { share: 0.02, most: 24 });
  return (
    <Animated.FlatList
      ref={ref}
      testID="list"
      data={[]}
      renderItem={() => null}
      onLayout={() => followed.bar.set(200)}
      ListHeaderComponent={
        <View testID="line" onLayout={line.onLayout}>
          <Animated.View testID="drawing" style={glide} />
        </View>
      }
    />
  );
}

let view: ScrollViewInstance | null = null;
let take: () => void;

/** A screen that keeps its own `onScroll`, and a picture 200 points high that stretches. */
function Followed({ from = -100 }: { from?: number }) {
  const own = useRef<ScrollViewInstance | null>(null);
  const { ref, position, take: taken } = useFollowedScroll(own, from);
  const stretch = useStretch(position, 200);
  const slower = useParallax(position, 0.25);
  return (
    <Animated.ScrollView
      ref={ref}
      testID="followed"
      onScroll={onScroll}
      onLayout={() => {
        view = own.current;
        take = taken;
      }}
    >
      <Animated.View testID="picture" style={stretch} />
      <Animated.View testID="inside" style={slower} />
    </Animated.ScrollView>
  );
}

/** The screen drawn and laid out, then taken by a finger unless said. */
async function follow({ finger = true } = {}) {
  const scroll = followNativeScroll();
  const drawn = await render(<Followed />);
  await fireEvent(screen.getByTestId('followed'), 'layout', {});
  if (finger) {
    await act(async () => take());
  }
  return { ...drawn, scroll };
}

const scrollTo = async (y: number) => {
  await fireEvent.scroll(screen.getByTestId('screen'), {
    nativeEvent: { contentOffset: { x: 0, y } },
  });
  await act(async () => jest.advanceTimersByTime(50));
};
const movedBy = (y: number) => ({ transform: [{ translateY: y }] });

beforeEach(() => {
  onScroll.mockClear();
  jest.useFakeTimers();
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(false);
});

afterEach(() => jest.useRealTimers());

describe('What follows the scroll moves with it', () => {
  test('A drawing follows the scroll by its share', async () => {
    await render(<Scene />);
    expect(drawnStyle(screen.getByTestId('follower'))).toEqual(movedBy(0));

    await scrollTo(200);
    expect(drawnStyle(screen.getByTestId('follower'))).toEqual(movedBy(50));

    await scrollTo(0);
    expect(drawnStyle(screen.getByTestId('follower'))).toEqual(movedBy(0));
  });

  test('Under a native bar, a drawing is at rest at the top of the screen', async () => {
    await render(<Scene from={-100} />);

    await scrollTo(-100);
    expect(drawnStyle(screen.getByTestId('follower'))).toEqual(movedBy(0));

    await scrollTo(100);
    expect(drawnStyle(screen.getByTestId('follower'))).toEqual(movedBy(50));
  });
});

describe('A picture at the top stretches when the screen is pulled', () => {
  const picture = () => drawnStyle(screen.getByTestId('picture'));
  const inside = () => drawnStyle(screen.getByTestId('inside'));
  const drawnAt = (scale: number) => ({ transform: [{ scale }], transformOrigin: 'bottom' });

  test('it grows from its lower edge to fill what is opened, and comes back with the finger', async () => {
    const { scroll } = await follow();
    expect(picture()).toEqual(drawnAt(1));

    await scroll(-150);
    expect(picture()).toEqual(drawnAt(1.25));
    // What is inside grows with it, and does not slide away from its lower edge.
    expect(inside()).toEqual(movedBy(0));

    await scroll(-120);
    expect(picture()).toEqual(drawnAt(1.1));
    await scroll(-100);
    expect(picture()).toEqual(drawnAt(1));
  });

  test('scrolled, it keeps its size', async () => {
    const { scroll } = await follow();

    await scroll(0);

    expect(picture()).toEqual(drawnAt(1));
    expect(inside()).toEqual(movedBy(25));
  });

  test('it does not stretch with reduced motion', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    const { scroll } = await follow();

    await scroll(-150);

    expect(picture()).toEqual(drawnAt(1));
  });

  test('it stays at rest while the height of the native bar is only guessed', async () => {
    const { scroll, rerender } = await follow({ finger: false });

    // The bar is 116 points high, not 100: iOS lays the content under it before it is told.
    await scroll(-116);
    expect(picture()).toEqual(drawnAt(1));
    await rerender(<Followed from={-116} />);
    await act(async () => take());
    await act(async () => jest.advanceTimersByTime(50));
    expect(picture()).toEqual(drawnAt(1));

    await scroll(-166);
    expect(picture()).toEqual(drawnAt(1.25));
  });

  test('scrolled by the app before any finger, what is inside follows', async () => {
    const { scroll } = await follow({ finger: false });

    await scroll(0);

    expect(inside()).toEqual(movedBy(25));
  });
});

test('a screen that is followed keeps its own scroll view and its own onScroll', async () => {
  await follow();
  expect(view?.scrollTo).toEqual(expect.any(Function));

  await fireEvent.scroll(screen.getByTestId('followed'), {
    nativeEvent: { contentOffset: { x: 0, y: 12 } },
  });

  expect(onScroll).toHaveBeenCalledTimes(1);
});

test('a list that is followed tells how far it is from its top, and keeps its own onScroll', async () => {
  const scroll = followNativeScroll();
  await render(<Listed />);
  await fireEvent(screen.getByTestId('list'), 'layout', {
    nativeEvent: { layout: { x: 0, y: 0, width: 402, height: 874 } },
  });
  // iOS has told nothing yet: it is at its top.
  expect(list?.distance.get()).toBe(0);
  expect(rows?.scrollToOffset).toEqual(expect.any(Function));

  const told: (number | undefined)[] = [];
  for (const y of [-200, 0, -260]) {
    await scroll(y);
    told.push(list?.distance.get());
  }
  expect(told).toEqual([0, 200, 0]);

  await fireEvent.scroll(screen.getByTestId('list'), {
    nativeEvent: { contentOffset: { x: 0, y: 12 } },
  });
  expect(onScroll).toHaveBeenCalledTimes(1);
});

test('a drawing stays at its place until its line is laid out, then glides', async () => {
  const scroll = followNativeScroll();
  await render(<Gliding />);
  await fireEvent(screen.getByTestId('list'), 'layout', {
    nativeEvent: { layout: { x: 0, y: 0, width: 402, height: 874 } },
  });
  const drawing = () => drawnStyle(screen.getByTestId('drawing'));

  for (const y of [-200, 0, 300]) {
    await scroll(y);
    expect(drawing()).toEqual(movedBy(0));
  }

  await fireEvent(screen.getByTestId('line'), 'layout', {
    nativeEvent: { layout: { x: 0, y: 100, width: 402, height: 400 } },
  });
  await scroll(200);
  expect(drawing()).toEqual(movedBy(8));
});

describe('Nothing moves with reduced motion', () => {
  test('A drawing that follows the scroll stays still with reduced motion', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    await render(<Scene />);

    await scrollTo(200);

    expect(drawnStyle(screen.getByTestId('follower'))).toEqual(movedBy(0));
  });
});
