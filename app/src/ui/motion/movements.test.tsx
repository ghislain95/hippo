// The spring of the app (motion-foundation design D2), on the real engine of Reanimated, and what a
// decoration does in its place (art-direction design D6), or drifting (today-scene design D3).
import { act, render, screen } from '@testing-library/react-native';
import { useEffect } from 'react';
import Animated, {
  cubicBezier,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { drawnStyle, swingAt } from '@/testing/motion';

import {
  ambientOf,
  archOf,
  bubblesOf,
  crossingAt,
  crossOf,
  driftOf,
  ebbOf,
  floodOf,
  keyboardTimingOf,
  movements,
  settleSpring,
  surfacingOf,
  sailAt,
  sailOf,
  swingOf,
  tideOf,
  tiltOf,
  whenOf,
  yawnOf,
} from './movements';

jest.unmock('react-native-reanimated');

/** Let go at 100 points of its place, thrown towards it. */
function Thrown({ velocity }: { velocity: number }) {
  const offset = useSharedValue(100);
  useEffect(() => offset.set(withSpring(0, { ...settleSpring, velocity })), [offset, velocity]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: offset.get() }] }));
  return <Animated.View testID="thrown" style={style} />;
}

afterEach(() => jest.useRealTimers());

test.each([0, -3_000])(
  'thrown at %d points a second, it settles without a bounce',
  async (velocity) => {
    jest.useFakeTimers();
    await render(<Thrown velocity={velocity} />);
    const places: number[] = [];
    for (let frame = 0; frame < 60; frame += 1) {
      await act(async () => jest.advanceTimersByTime(16));
      places.push(drawnStyle(screen.getByTestId('thrown')).transform?.[0]?.translateX ?? NaN);
    }

    expect(places[0]).toBeGreaterThan(0);
    expect(Math.min(...places)).toBeGreaterThanOrEqual(0);
    expect(places.at(-1)).toBe(0);
  },
);

test.each([
  ['halfway between its two ends', 0.5, 3_500],
  ['at one of them', 0, 4_500],
  ['halfway, a whole number of times in a minute', 0.5, 3_000],
] as const)('a decoration at rest %s starts and ends there', (_, rest, duration) => {
  const movement = ambientOf({ from: { scale: 1 }, to: { scale: 2 }, duration, rest });
  expect(movement.animationDirection).toBe('alternate');
  expect(swingAt(movement, 0)).toBe(rest);
  expect(swingAt(movement, 60_000)).toBe(rest);

  // It ends a second before the minute at least: the timer that takes it away never cuts it.
  const { animationDelay: delay, animationIterationCount: count } = movement;
  const over = Number(count) * duration + Number(delay);
  expect(over).toBeLessThanOrEqual(59_000);
  expect(over).toBeGreaterThan(50_000);
});

test('what swings starts at its place, goes on without end, and stops where it is', () => {
  const swing = { from: { translateY: 8 }, to: { translateY: -8 }, duration: 2_600 };
  const [plays, stopped] = [true, false].map((on) => swingOf({ ...swing, plays: on }));

  // Half of its first way is behind it.
  expect(plays).toMatchObject({ animationDelay: -1_300, animationIterationCount: 'infinite' });
  // Its pace alone changes: given another movement, it would go back to its place at once.
  expect(stopped).toEqual({ ...plays, animationPlayState: 'paused' });
});

test('the moment a movement has done a part of its way is read on its curve', () => {
  // The curve of a large surface goes fast first: half of its way is done early.
  const moments = [0, 0.25, 0.5, 0.75, 1].map((part) => whenOf('sheet', part));
  expect(moments).toEqual(moments.toSorted((a, b) => a - b));
  expect([moments[0], moments[4]].map((ms) => Math.round(ms!))).toEqual([0, 420]);
  expect(moments[2]).toBeLessThan(140);
});

test('the mascot that stretches starts and ends as it is', () => {
  const { animationName, animationDelay, animationDuration } = yawnOf(1_820);
  const { from, to, '50%': half } = animationName as Record<string, { transform: object[] }>;
  const still = [{ scaleX: 1 }, { scaleY: 1 }, { translateY: 0 }, { rotate: '0deg' }];
  expect([from!.transform, to!.transform]).toEqual([still, still]);
  expect(half!.transform).toEqual([
    { scaleX: 0.95 },
    { scaleY: 1.1 },
    { translateY: -10 },
    { rotate: '-3deg' },
  ]);
  expect([animationDelay, animationDuration]).toEqual([1_820, 1_100]);
});

test('the ink that floods goes from a point to its whole size, once, and stays there', () => {
  expect(floodOf()).toEqual({
    animationName: { from: { transform: [{ scale: 0 }] }, to: { transform: [{ scale: 1 }] } },
    animationDuration: 820,
    animationTimingFunction: cubicBezier(...movements.move.curve),
    animationFillMode: 'forwards',
  });
});

test('what crosses goes straight from beyond an edge to beyond the other, through its place', () => {
  for (const width of [375, 402, 800]) {
    const [start, end] = [
      { translateX: -(width / 2 + 174), translateY: 155 },
      { translateX: width / 2 + 174, translateY: -155 },
    ];
    expect([0, 0.5, 1].map((part) => crossingAt(width, part))).toEqual([
      start,
      { translateX: 0, translateY: 0 },
      end,
    ]);
    const steps = ({ translateX, translateY }: typeof start) => ({
      transform: [{ translateX }, { translateY }],
    });
    // Its two ends and nothing between: Reanimated plays the curve at each step, and it would stop there.
    expect(crossOf(width)).toEqual({
      animationName: { from: steps(start), to: steps(end) },
      animationDuration: 2_700,
      animationTimingFunction: cubicBezier(0.35, 0.1, 0.55, 0.95),
      animationFillMode: 'forwards',
    });
  }
});

test('it tilts as it crosses, the least in the middle of its way', () => {
  const { animationName, animationDuration, animationFillMode } = tiltOf();

  expect(animationName).toEqual({
    from: { transform: [{ rotate: '-26deg' }] },
    '45%': { transform: [{ rotate: '-14deg' }] },
    to: { transform: [{ rotate: '-30deg' }] },
  });
  expect(whenOf('crossing', 0.5) / movements.crossing.duration).toBeCloseTo(0.45, 2);
  expect([animationDuration, animationFillMode]).toEqual([2_700, 'forwards']);
});

test('bubbles come out, rise by 90 points, and are gone', () => {
  const { animationName, animationDelay, animationDuration } = bubblesOf(1_200, 8);
  const { from, to } = animationName as Record<
    string,
    { opacity: number; transform: Record<string, number>[] }
  >;

  expect([from!.opacity, to!.opacity]).toEqual([0, 0]);
  expect(from!.transform.slice(0, 2)).toEqual([{ translateX: 0 }, { translateY: 0 }]);
  expect(to!.transform.slice(0, 2)).toEqual([{ translateX: 8 }, { translateY: -90 }]);
  expect([animationDelay, animationDuration]).toEqual([1_200, 800]);
});

test('the sea rises from under the screen to its place, then goes back by the same way', () => {
  const ends = (from: number, to: number) => ({
    from: { transform: [{ translateY: from }] },
    to: { transform: [{ translateY: to }] },
  });

  expect(tideOf(966)).toEqual({
    animationName: ends(966, 0),
    animationDuration: 760,
    animationTimingFunction: cubicBezier(0.32, 0.72, 0, 1),
    animationFillMode: 'forwards',
  });
  // It falls at the pace of what a control sends away, over a longer way.
  expect(ebbOf(966)).toEqual({
    animationName: ends(0, 966),
    animationDuration: 700,
    animationTimingFunction: cubicBezier(...movements.leave.curve),
    animationFillMode: 'forwards',
  });
});

test('what sails across goes from beyond an edge to beyond the other without a stop', () => {
  for (const width of [375, 402, 1_024]) {
    const beyond = width / 2 + 110;
    expect(sailOf(width)).toEqual({
      animationName: {
        from: { transform: [{ translateX: -beyond }] },
        to: { transform: [{ translateX: beyond }] },
      },
      animationDuration: 1_000,
      animationTimingFunction: cubicBezier(0.35, 0.1, 0.6, 0.95),
      animationFillMode: 'forwards',
    });
  }
});

test('its arc is a view of its own: up, over the top, and down', () => {
  const at = (translateY: number, rotate: string) => ({ transform: [{ translateY }, { rotate }] });
  expect(archOf()).toEqual({
    animationName: { from: at(120, '-16deg'), '50%': at(-30, '-6deg'), to: at(40, '14deg') },
    animationDuration: 1_000,
    animationTimingFunction: cubicBezier(0.45, 0, 0.55, 1),
    animationFillMode: 'forwards',
  });
});

test('the place of what sails is told at any part of its way', () => {
  const places = [0, 0.25, 0.5, 0.75, 1].map((part) => sailAt(402, part));

  expect(places.map(({ translateX }) => translateX)).toEqual([-311, -155.5, 0, 155.5, 311]);
  expect(places[0]!.translateY).toBeCloseTo(120, 3);
  expect(places[4]!.translateY).toBeCloseTo(40, 3);
  // Halfway through its time, it is at the top of its arc: a little past half of its way.
  const heights = Array.from({ length: 101 }, (_, part) => sailAt(402, part / 100).translateY);
  const top = heights.indexOf(Math.min(...heights));
  expect(heights[top]).toBeCloseTo(-30, 0);
  expect(whenOf('sail', top / 100)).toBeCloseTo(500, -1);
  // Up all along, then down all along.
  expect(heights.slice(0, top + 1)).toEqual(heights.slice(0, top + 1).toSorted((a, b) => b - a));
  expect(heights.slice(top)).toEqual(heights.slice(top).toSorted((a, b) => a - b));
});

test('what comes up out of the water goes a little over its place, then rests there', () => {
  const at = (translateY: number) => ({ transform: [{ translateY }] });
  expect(surfacingOf()).toEqual({
    animationName: { from: at(240), '72%': at(-14), to: at(0) },
    animationDuration: 620,
    animationTimingFunction: cubicBezier(0.45, 0, 0.55, 1),
  });
});

test('what drifts goes by one period without end, at an even pace, from its own place', () => {
  const drift = driftOf({ period: 200, duration: 20_000, phase: 0.25, plays: true });

  expect(drift).toEqual({
    animationName: {
      from: { transform: [{ translateX: 0 }] },
      to: { transform: [{ translateX: -200 }] },
    },
    animationDuration: 20_000,
    animationTimingFunction: 'linear',
    animationIterationCount: 'infinite',
    animationDirection: 'normal',
    // A quarter of its way is behind it.
    animationDelay: -5_000,
    animationPlayState: 'running',
  });
});

test('what drifts the other way stays over the same ground', () => {
  const [there, back] = [false, true].map((backwards) =>
    driftOf({ period: 200, duration: 20_000, phase: 0, plays: true, backwards }),
  );

  expect(back).toEqual({ ...there, animationDirection: 'reverse' });
});

test('what goes with the keyboard slows down all the way, and ends at its place', () => {
  const { duration, easing } = keyboardTimingOf(383) as {
    duration: number;
    easing: (part: number) => number;
  };
  expect(duration).toBe(383);
  const way = Array.from({ length: 21 }, (_, step) => easing(step / 20));
  expect([way[0], way.at(-1)]).toEqual([0, 1]);
  // Never past its place, and no jump at the end.
  expect(way).toEqual(way.toSorted((one, other) => one - other));
  expect(1 - way.at(-2)!).toBeLessThan(0.005);
  // Two thirds of the way in a quarter of the time.
  expect(easing(0.25)).toBeCloseTo(0.66, 1);
});
