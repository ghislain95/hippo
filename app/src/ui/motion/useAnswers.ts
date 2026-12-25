import { useCallback } from 'react';
import {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { OUT, SWELL, type Curve } from './movements';

/** How it is at a moment of an answer; nothing said, it is at its place. */
type Stop = {
  /** From 0, when it starts, to 1. */
  at: number;
  /** How far down, 1 being wholly under the water. */
  down?: number;
  /** In degrees. */
  turned?: number;
  /** How wide and how tall; less than 0, it faces the other way. */
  wide?: number;
  tall?: number;
};

const [START, END]: [Stop, Stop] = [{ at: 0 }, { at: 1 }];

export type Answer = 'loop' | 'stretch' | 'dive' | 'sway';

/** What the mascot answers, in turn: how long (ms), at which pace, and through which stops. */
const ANSWERS: readonly {
  name: Answer;
  duration: number;
  curve: Curve;
  stops: readonly Stop[];
}[] = [
  {
    name: 'loop',
    duration: 900,
    curve: [0.45, 0, 0.3, 1],
    // Without rising: larger than its air, it would leave the scene.
    stops: [START, { at: 0.45, turned: -190 }, { at: 1, turned: -360 }],
  },
  {
    name: 'stretch',
    duration: 620,
    curve: OUT,
    stops: [START, { at: 0.25, wide: 1.08, tall: 0.93 }, { at: 0.55, wide: 0.96, tall: 1.06 }, END],
  },
  {
    name: 'dive',
    duration: 1_900,
    curve: SWELL,
    stops: [
      START,
      { at: 0.4, down: 1, turned: 28 },
      { at: 0.55, down: 1, wide: -1 },
      // A few points over its place: the scene has room for them (`sceneSizes`).
      { at: 0.82, down: -0.025, wide: -1 },
      { at: 0.9, wide: -1 },
      END,
    ],
  },
  {
    name: 'sway',
    duration: 900,
    curve: SWELL,
    stops: [START, { at: 0.2, turned: 9 }, { at: 0.45, turned: -7 }, { at: 0.7, turned: 5 }, END],
  },
];

/** What the UI thread needs of them. */
const STOPS = ANSWERS.map(({ stops }) => stops);

/** The transform of an answer: whole, `answered` says which comes next; its part, how far it is in it. */
function answerAt(answered: number, depth: number) {
  'worklet';
  const stops = STOPS[Math.floor(answered) % STOPS.length] ?? [];
  const part = answered % 1;
  const next = stops.findIndex(({ at }) => at > part);
  const [from, to] = [stops[next - 1], stops[next]];
  const way = from && to ? (part - from.at) / (to.at - from.at) : 0;
  const between = (start = 0, end = 0) => start + (end - start) * way;
  return [
    { translateY: between(from?.down, to?.down) * depth },
    { rotate: `${between(from?.turned, to?.turned)}deg` },
    { scaleX: between(from?.wide ?? 1, to?.wide ?? 1) },
    { scaleY: between(from?.tall ?? 1, to?.tall ?? 1) },
  ];
}

/**
 * What answers a finger in one of four ways, one after the other (living-today design D4): `answering`
 * is for a view of its own, so that what moves the drawing goes on under it. `answer` starts the next
 * one and says which; null while one plays, which goes on to its end. `depth` is how far down, in
 * points, it is wholly under the water. Not with reduced motion: the caller does not ask.
 */
export function useAnswers(depth: number) {
  /** How many were given: between two whole numbers, one plays. */
  const answered = useSharedValue(0);
  const answering = useAnimatedStyle(() => ({ transform: answerAt(answered.get(), depth) }));

  const answer = useCallback((): Answer | null => {
    const count = answered.get();
    const next = ANSWERS[count % ANSWERS.length];
    // On its way from one to the next, it is at the place of none.
    if (next === undefined) {
      return null;
    }
    const { name, duration, curve } = next;
    answered.set(
      withTiming(count + 1, {
        duration,
        easing: Easing.bezier(...curve),
        reduceMotion: ReduceMotion.System,
      }),
    );
    return name;
  }, [answered]);

  return { answering, answer };
}
