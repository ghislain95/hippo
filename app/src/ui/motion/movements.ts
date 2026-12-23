import {
  cubicBezier,
  Easing,
  ReduceMotion,
  type CSSTransitionProperties,
  type WithSpringConfig,
  type WithTimingConfig,
} from 'react-native-reanimated';

type Curve = readonly [number, number, number, number];

/** Leaves at once and lands softly: what answers the user or comes in. */
const OUT: Curve = [0.23, 1, 0.32, 1];

/**
 * The movements of the app: one curve and one duration (ms) for each use (motion-foundation design
 * D2). Only `transform` and `opacity` are ever animated.
 */
export const movements = {
  /** A control that gives way under the finger. */
  press: { duration: 140, curve: OUT },
  /** What comes in. */
  enter: { duration: 240, curve: OUT },
  /** What goes from a place on screen to another. */
  move: { duration: 280, curve: [0.77, 0, 0.175, 1] },
  /** What a control sends away: gone at once, where `move` would hesitate. */
  leave: { duration: 280, curve: [0.4, 0, 0.2, 1] },
  /** A large surface. */
  sheet: { duration: 420, curve: [0.32, 0.72, 0, 1] },
  /** All that is left of an entrance with reduced motion: opacity only. */
  fade: { duration: 160, curve: OUT },
} satisfies Record<string, { duration: number; curve: Curve }>;

export type Movement = keyof typeof movements;

/** The curve and the duration of a movement. */
const movement = (name: Movement): { duration: number; curve: Curve } => movements[name];

/** The wait between two elements that enter together (ms), and how many waits at most. */
export const stagger = { step: 40, most: 5 } as const;

/**
 * For `withTiming`, on a shared value. With motion reduced at launch, Reanimated goes straight to the
 * end of every movement but the fade: a net under the bricks, which read `useReducedMotion`.
 */
export function timingOf(name: Movement): WithTimingConfig {
  const { duration, curve } = movement(name);
  return {
    duration,
    easing: Easing.bezier(...curve),
    reduceMotion: name === 'fade' ? ReduceMotion.Never : ReduceMotion.System,
  };
}

/**
 * For a style that changes with a state, animated by Reanimated alone. Not for reduced motion, which
 * CSS transitions ignore: the caller leaves it out.
 */
export function transitionOf(
  name: Movement,
  property: 'transform' | 'opacity',
): CSSTransitionProperties {
  const { duration, curve } = movement(name);
  return {
    transitionProperty: property,
    transitionDuration: duration,
    transitionTimingFunction: cubicBezier(...curve),
  };
}

/**
 * For `withSpring`, only after a finger let go: give it the `velocity` of the gesture. It never goes
 * past its place.
 */
export const settleSpring = {
  duration: 400,
  dampingRatio: 1,
  overshootClamping: true,
} as const satisfies WithSpringConfig;

/**
 * What a finger throws away, `withSpring` with the `velocity` of the gesture: it goes on from the
 * speed of the finger, where a curve would hold it back or hurry it. There in some 250 ms, never past.
 * Only towards where it was thrown: Reanimated drops a speed that goes away from the goal, and what
 * was thrown would stop dead (`withDecay` keeps the push then, see `CardDeck`).
 */
export const throwSpring = {
  duration: 200,
  dampingRatio: 1,
  overshootClamping: true,
} as const satisfies WithSpringConfig;
