import {
  cubicBezier,
  Easing,
  ReduceMotion,
  type CSSAnimationProperties,
  type CSSTransitionProperties,
  type WithSpringConfig,
  type WithTimingConfig,
} from 'react-native-reanimated';

import { AT_REST, leanOf, type Strip } from './sway';

export type Curve = readonly [number, number, number, number];

/** Leaves at once and lands softly: what answers the user or comes in. */
export const OUT: Curve = [0.23, 1, 0.32, 1];
/** Goes and comes like the swell: soft at both ends. */
export const SWELL: Curve = [0.45, 0, 0.55, 1];
/** Slows down without a rush: what one is to see being done, where `OUT` would be done at once. */
const SOFT: Curve = [0.25, 0.46, 0.45, 0.94];

/**
 * The movements of the app: one curve and one duration (ms) for each use (motion-foundation design
 * D2). Only `transform` and `opacity` are ever animated, but for the height of a `Fold`, whose place in
 * the page is what it says (fluid-changes design D1).
 */
export const movements = {
  /** A control that gives way under the finger. */
  press: { duration: 140, curve: OUT },
  /** The ink that spreads from the finger: seen all day, so under half a second. */
  drop: { duration: 480, curve: OUT },
  /** What comes in. */
  enter: { duration: 240, curve: OUT },
  /**
   * What comes in of a text opened for the first time: over the 300 ms of the rest, because it plays
   * only until the text is read or opened again, holds nothing, and is 78 % of the way there after
   * 100 ms.
   */
  firstReading: { duration: 400, curve: OUT },
  /**
   * A paragraph that takes its ink as it is reached (`Inked`): over the 300 ms of the rest, because it is
   * seen once, holds nothing, and can be read, at 4.5:1, after a third of it.
   */
  ink: { duration: 520, curve: SOFT },
  /** The ink that goes down over the essential of a fiche, line after line (`InkFall`): once a fiche. */
  fall: { duration: 620, curve: SOFT },
  /** A pen that draws a small sign from its left end (`Unrolled`). */
  trace: { duration: 360, curve: SOFT },
  /** The dot that ends a sign the pen has just drawn (`dotOf`): in the last part of the same time. */
  dot: { duration: 130, curve: OUT },
  /**
   * A title that rises from behind its line at an opening: as long as it is seen to come, and it holds
   * nothing.
   */
  titleRise: { duration: 520, curve: OUT },
  /**
   * A digit that gives its place to another (`RollingNumber`): long enough to be seen to turn, and it
   * holds nothing, the number being there from the start.
   */
  roll: { duration: 600, curve: OUT },
  /** What goes from a place on screen to another. */
  move: { duration: 280, curve: [0.77, 0, 0.175, 1] },
  /**
   * The pile that steps aside to let a card go under it (`shuffle.ts`, where each part has its own curve):
   * long, because one follows a card from its place to another. It holds no button.
   */
  shuffle: { duration: 790, curve: [0, 0, 1, 1] },
  /** The same the other way round: one knows where the card is. */
  unshuffle: { duration: 600, curve: [0, 0, 1, 1] },
  /** What a control sends away: gone at once, where `move` would hesitate. */
  leave: { duration: 280, curve: [0.4, 0, 0.2, 1] },
  /** The covers of a proposal that open in a fan from their pile (`features/review/ProposalFan`). */
  fan: { duration: 460, curve: OUT },
  /** A surface that takes another colour in its place. */
  turn: { duration: 200, curve: OUT },
  /** A large surface. */
  sheet: { duration: 420, curve: [0.32, 0.72, 0, 1] },
  /** A row swiped away: what it does waits for it. */
  swipeOut: { duration: 200, curve: OUT },
  /** What unfolds in place, and pushes what is below (`Fold`): it leaves at once and lands softly. */
  unfold: { duration: 340, curve: [0.32, 0.72, 0, 1] },
  /** The same that folds again: one knows what leaves, so it is shorter. */
  fold: { duration: 260, curve: [0.32, 0.72, 0, 1] },
  /** The rows that make room for the one that goes past them (`MakesWay`): with it, and there before it. */
  makeWay: { duration: 300, curve: [0.32, 0.72, 0, 1] },
  /** The header of the card of a new category, which goes to its place and fades there (`landingOf`). */
  land: { duration: 560, curve: [0.77, 0, 0.175, 1] },
  /**
   * The water of « Plonger » that clears when one goes back to its surface: seen behind a page that is
   * there after the time of a leap, it holds nothing. As the swell, or all of it would be over at once.
   */
  climb: { duration: 900, curve: SWELL },
  /**
   * The sea of the shopping list that goes to another level (`features/shopping/useSea`): slow as water,
   * it holds nothing, and what it says is written from the start.
   */
  swell: { duration: 900, curve: SWELL },
  /**
   * The night that rises over the whole screen at the end of a review (`features/review/end`): the way is
   * long, and it is seen once a day.
   */
  tide: { duration: 760, curve: [0.32, 0.72, 0, 1] },
  /**
   * The ink that floods the whole screen from its middle (`InkFlood`): with the curve of `move`, one sees
   * it gather, then come. Every hundred items, and nothing else is there to be done.
   */
  flood: { duration: 820, curve: [0.77, 0, 0.175, 1] },
  /** The mascot that dives across that ink (`ui/art/Crossing`): over a whole window, at its own pace. */
  crossing: { duration: 2_700, curve: [0.35, 0.1, 0.55, 0.95] },
  /** The bubbles it leaves behind, which are gone with it. */
  bubble: { duration: 800, curve: SOFT },
  /**
   * The sea that goes down again over the review it brought (`ui/art/RisingSea`): the curve of `leave`,
   * over a whole screen. It holds no touch once iOS shows the review.
   */
  ebb: { duration: 700, curve: [0.4, 0, 0.2, 1] },
  /** The mascot that dives across that sea: a whole window, and gone before the sea is. */
  sail: { duration: 1_000, curve: [0.35, 0.1, 0.6, 0.95] },
  /**
   * What comes up out of the water as it goes down (`Surfacing`): it holds nothing, and is soft at both
   * ends, or it would be there before the water leaves it to be seen.
   */
  surface: { duration: 620, curve: SWELL },
  /** The mascot that stretches before it falls asleep, there and back. */
  yawn: { duration: 1_100, curve: SWELL },
  /** Each step of the mascot that looks over an edge (`peekOf`): rare, and it holds nothing. */
  peek: { duration: 700, curve: OUT },
  /** The neighbours of a tile that make room as its page grows from it, and that come back with it. */
  aside: { duration: 460, curve: OUT },
  /** The blocks of a list that a fast scroll spread, back at their place once it stops. */
  slack: { duration: 380, curve: OUT },
  /** A card that gives way by a hair as its screen lands in it, and comes back: both ways together. */
  settle: { duration: 300, curve: OUT },
  /** The outline of ink that leaves its edge then: over half a second, but light, rare, and it holds nothing. */
  ring: { duration: 620, curve: OUT },
  /**
   * A digit that turns to its number: seen to turn, and 90 % there after 300 ms. It holds nothing, and
   * VoiceOver reads the number from the start.
   */
  odometer: { duration: 800, curve: OUT },
  /**
   * The ink of a thread, drawn from one end to the other as its page opens (`ui/art/StoryThread`): once,
   * at the pace of a hand, and it holds nothing.
   */
  inked: { duration: 700, curve: SWELL },
  /**
   * The sun of a previous morning (`features/edition/Dawn`): the pace of a dawn, once, and it holds
   * nothing.
   */
  sunrise: { duration: 1_200, curve: OUT },
  /** All that is left of an entrance with reduced motion: opacity only. */
  fade: { duration: 160, curve: OUT },
} satisfies Record<string, { duration: number; curve: Curve }>;

export type Movement = keyof typeof movements;

/** The curve and the duration of a movement. */
const movement = (name: Movement): { duration: number; curve: Curve } => movements[name];

/** How much of its time a curve has taken to do this `part` of its way, or the other way round, from 0 to 1. */
function onCurve([x1, y1, x2, y2]: Curve, asked: 'time' | 'way', part: number): number {
  const at = (one: number, two: number, step: number) =>
    3 * one * step * (1 - step) ** 2 + 3 * two * step ** 2 * (1 - step) + step ** 3;
  const time = (step: number) => at(x1, x2, step);
  const way = (step: number) => at(y1, y2, step);
  const [known, told] = asked === 'time' ? [way, time] : [time, way];
  let [low, high] = [0, 1];
  // Both only grow with the step: halved twenty times, it is there to a millionth.
  for (let turn = 0; turn < 20; turn += 1) {
    const half = (low + high) / 2;
    if (known(half) < part) {
      low = half;
    } else {
      high = half;
    }
  }
  return told(high);
}

/** How long after its start (ms) a movement has done this `part` of its way, from 0 to 1. */
export function whenOf(name: Movement, part: number): number {
  const { duration, curve } = movement(name);
  return duration * onCurve(curve, 'time', part);
}

/** How much of its way a movement has left, `ms` after its start: from 1 to 0. */
export function leftAt(name: Movement, ms: number): number {
  const { duration, curve } = movement(name);
  return ms >= duration ? 0 : 1 - onCurve(curve, 'way', ms / duration);
}

/**
 * How what comes in does: in which movement, from how far below its place (points), and with which
 * wait between two elements that come together (ms).
 */
export const entrances = {
  content: { movement: 'enter', rise: 8, step: 40 },
  /** The movements of a first reading, seen once: more than a hint (fiche-redesign design D6). */
  firstReading: { movement: 'firstReading', rise: 24, step: 60 },
} as const satisfies Record<string, { movement: Movement; rise: number; step: number }>;

export type EntranceName = keyof typeof entrances;

/** How many of these waits at most, however many elements come. */
export const MOST_WAITS = 5;

/** How long after the thread above it a thread starts to be inked (ms). */
export const INKED_STEP = 70;

/** How long after the word before it a word enters (ms, `Words`). */
export const WORD_STEP = 45;

/** How long after the digit at its left a digit starts to roll (ms). */
export const ODOMETER_STEP = 80;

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
 * What goes with the keyboard, in the `duration` iOS gives (ms), for `withTiming`: the spring that UIKit
 * moves it with, which never goes past its place, there to a thousandth at its end. iOS names that curve and
 * gives it to nobody: with one of ours, a gap would open and close between the keyboard and what is on it.
 */
export function keyboardTimingOf(duration: number): WithTimingConfig {
  return {
    duration,
    easing: (part) => {
      'worklet';
      const spent = 9 * part;
      return part >= 1 ? 1 : 1 - (1 + spent) * Math.exp(-spent);
    },
    reduceMotion: ReduceMotion.System,
  };
}

/**
 * For a style that changes with a state, animated by Reanimated alone. Not for reduced motion, which
 * CSS transitions ignore: the caller leaves it out.
 */
export function transitionOf(
  name: Movement,
  property: 'transform' | 'opacity' | ['transform', 'opacity'],
): CSSTransitionProperties {
  const { duration, curve } = movement(name);
  return {
    transitionProperty: property,
    transitionDuration: duration,
    transitionTimingFunction: cubicBezier(...curve),
  };
}

/**
 * The dot that a pen sets down at the end of what `trace` draws, there as soon as that is: for the scale of
 * the dot, from 0. Not for reduced motion: the caller leaves it out.
 */
export function dotOf(): CSSTransitionProperties {
  return {
    ...transitionOf('dot', 'transform'),
    transitionDelay: movements.trace.duration - movements.dot.duration,
  };
}

/**
 * The entrance of the element of rank `order`, played by Reanimated alone, without any drawing nor
 * effect of React: the style of the element stays the one it has once there, so that nothing is missing
 * if it is not played. `wait`: how long all of them wait first (ms), for what brings them. With reduced
 * motion, which CSS animations ignore, it only fades in, without waiting for anything.
 */
export function entranceOf(
  name: EntranceName,
  order: number,
  reducedMotion: boolean,
  wait = 0,
): CSSAnimationProperties {
  const { rise, step, movement: full } = entrances[name];
  const { duration, curve } = movement(reducedMotion ? 'fade' : full);
  const at = (opacity: number, translateY: number) =>
    reducedMotion ? { opacity } : { opacity, transform: [{ translateY }] };
  return {
    animationName: { from: at(0, rise), to: at(1, 0) },
    animationDuration: duration,
    animationTimingFunction: cubicBezier(...curve),
    animationDelay: reducedMotion ? 0 : wait + Math.min(order, MOST_WAITS) * step,
    animationFillMode: 'backwards',
  };
}

/**
 * What comes over the page from under the edge of the screen, `from` points below its place: by its
 * place alone, never by its opacity (`Rise`). Never with reduced motion: the caller leaves it out.
 */
export function riseOf(from: number): CSSAnimationProperties {
  const { duration, curve } = movement('enter');
  return {
    animationName: {
      from: { transform: [{ translateY: from }] },
      to: { transform: [{ translateY: 0 }] },
    },
    animationDuration: duration,
    animationTimingFunction: cubicBezier(...curve),
    animationFillMode: 'backwards',
  };
}

/**
 * What was `from` points lower a moment ago (higher when negative) and is already laid out at its new
 * place: it goes there from the old one (`MakesWay`). Never with reduced motion: the caller leaves it out.
 */
export function comingFrom(name: Movement, from: number): CSSAnimationProperties {
  const { duration, curve } = movement(name);
  return {
    animationName: {
      from: { transform: [{ translateY: from }] },
      to: { transform: [{ translateY: 0 }] },
    },
    animationDuration: duration,
    animationTimingFunction: cubicBezier(...curve),
    animationFillMode: 'backwards',
  };
}

/**
 * The sun that rises from `from` points under its place, as the card of rank `order` it is in comes in
 * (`Entrance`). Never with reduced motion: the caller leaves it out.
 */
export function sunriseOf(from: number, order: number): CSSAnimationProperties {
  return {
    ...comingFrom('sunrise', from),
    animationDelay: Math.min(order, MOST_WAITS) * entrances.content.step,
  };
}

/**
 * A title that rises from behind the lower edge of its line when it is first shown (`Title`,
 * touch-and-depth design D4), by its own height, `wait` ms later: until then it is behind it. The two
 * ends are in the same unit, or Reanimated would need the height, which it may not have yet. Never with
 * reduced motion: the caller leaves it out.
 */
export function titleRiseOf(wait = 0): CSSAnimationProperties {
  const { duration, curve } = movement('titleRise');
  return {
    animationName: {
      from: { transform: [{ translateY: '100%' }] },
      to: { transform: [{ translateY: '0%' }] },
    },
    animationDuration: duration,
    animationTimingFunction: cubicBezier(...curve),
    animationDelay: wait,
    animationFillMode: 'backwards',
  };
}

/**
 * How far below its place the title of a part is, in parts of its height, when its part has `entered`
 * from 0 to 1: it goes and ends with it, a little after it all along. With the curve of the part itself
 * the title would be there before it is seen to move.
 */
export function titleBelowOf(entered: number): number {
  'worklet';
  return Math.sqrt(Math.max(1 - entered, 0));
}

/** When what receives something starts to answer it, which goes there with `leave` (ms): just before. */
export const LANDS_MS = movements.leave.duration - movements.press.duration;

/** How long a digit that rolls waits for the one on its right (ms). */
export const ROLL_STEP_MS = 60;

/** Half its size: that of the card that ends in the middle of its tile (`goalIn`, the review). */
const ARRIVES_FROM = 0.5;

/**
 * What takes its place in a row that is already there (`Arrival`): it grows into it, `wait` ms later;
 * until then it is unseen. Never with reduced motion: the caller leaves it out.
 */
export function arrivalOf(wait: number): CSSAnimationProperties {
  const { duration, curve } = movement('enter');
  return {
    animationName: {
      from: { opacity: 0, transform: [{ scale: ARRIVES_FROM }] },
      to: { opacity: 1, transform: [{ scale: 1 }] },
    },
    animationDuration: duration,
    animationTimingFunction: cubicBezier(...curve),
    animationDelay: wait,
    animationFillMode: 'backwards',
  };
}

/**
 * What comes out of the edge of another surface (`PassageActions`): by its size alone, since iOS draws no
 * glass under an opacity. The caller says which edge (`transformOrigin`), and leaves it out with reduced
 * motion.
 */
export function outOf(): CSSAnimationProperties {
  const { duration, curve } = movement('enter');
  return {
    animationName: { from: { transform: [{ scale: 0.05 }] }, to: { transform: [{ scale: 1 }] } },
    animationDuration: duration,
    animationTimingFunction: cubicBezier(...curve),
    animationFillMode: 'backwards',
  };
}

/** How far a line slides when it gives its place to another, in points. */
const RELAY = 12;

/**
 * A line that takes the place of another, or gives it (`Relay`): both slide the same `way`, up when the
 * one that comes is further. What has left stays unseen until it is taken away. Never with reduced
 * motion: the caller leaves it out.
 */
export function relayOf(part: 'comes' | 'leaves', way: 1 | -1 | 0): CSSAnimationProperties {
  const { duration, curve } = movement('enter');
  const there = { opacity: 1, transform: [{ translateY: 0 }] };
  const away = (translateY: number) => ({ opacity: 0, transform: [{ translateY }] });
  return {
    animationName:
      part === 'comes'
        ? { from: away(RELAY * way), to: there }
        : { from: there, to: away(-RELAY * way) },
    animationDuration: duration,
    animationTimingFunction: cubicBezier(...curve),
    animationFillMode: 'both',
  };
}

/**
 * A drop of ink (`InkDrop`, touch-and-depth design D1): from a point under the finger, where it is dark,
 * to the whole of its circle, light, then gone. Its strength is the one that leaves what is under it
 * readable, whatever its colour. Reanimated plays the curve at each step, and not once over them all:
 * it spreads at an even pace in a quarter of the time, where one curve over the whole would have it,
 * and only fades after that (living-library design D6). Never with reduced motion: the caller leaves it
 * out.
 */
export function dropOf(): CSSAnimationProperties {
  const { duration, curve } = movement('drop');
  const at = (scale: number, opacity: number) => ({ opacity, transform: [{ scale }] });
  return {
    animationName: {
      from: { ...at(0.05, 0.28), animationTimingFunction: 'linear' },
      '25%': at(1, 0.12),
      to: at(1, 0),
    },
    animationDuration: duration,
    animationTimingFunction: cubicBezier(...curve),
    animationFillMode: 'both',
  };
}

/**
 * A card whose screen is back in it (`Landing`, cards-that-open design D5): a small shock down to 98 % of
 * its size, then softly back. Reanimated plays the curve at each step, and not once over them all: the
 * bend is where the curve is halfway, so that both steps make one movement. Never with reduced motion:
 * nothing grows from a card then.
 */
export function settleOf(): CSSAnimationProperties {
  const { duration, curve } = movement('settle');
  const at = (scale: number) => ({ transform: [{ scale }] });
  return {
    animationName: {
      from: { ...at(1), animationTimingFunction: 'linear' },
      '13%': at(0.982),
      to: at(1),
    },
    animationDuration: duration,
    animationTimingFunction: cubicBezier(...curve),
  };
}

/** How much wider and higher than its card the outline is at its end, in points: half on each side. */
const RING = 22;

/** The outline of ink that leaves the edge of that card, of this size, and fades. */
export function ringOf({
  width,
  height,
}: {
  width: number;
  height: number;
}): CSSAnimationProperties {
  const { duration, curve } = movement('ring');
  const wider = (side: number) => (side === 0 ? 1 : (side + RING) / side);
  const at = (opacity: number, scaleX: number, scaleY: number) => ({
    opacity,
    transform: [{ scaleX }, { scaleY }],
  });
  return {
    animationName: { from: at(0.55, 1, 1), to: at(0, wider(width), wider(height)) },
    animationDuration: duration,
    animationTimingFunction: cubicBezier(...curve),
    animationFillMode: 'both',
  };
}

/**
 * How a card of an edition is while the next one is in front (`useCardPlace`, news-cards design D13): its
 * size, and how far its curves are from their place, in points. Under the finger alone: no duration.
 */
export const beside = { scale: 0.95, glide: 24 } as const;

/**
 * The mascot stretches, `wait` ms later, before it falls asleep: longer, thinner, a little up and to the
 * left, then back. Never with reduced motion: the caller leaves it out.
 */
export function yawnOf(wait: number): CSSAnimationProperties {
  const { duration, curve } = movement('yawn');
  const at = (scaleX: number, scaleY: number, translateY: number, rotate: string) => ({
    transform: [{ scaleX }, { scaleY }, { translateY }, { rotate }],
  });
  return {
    animationName: {
      from: at(1, 1, 0, '0deg'),
      '50%': at(0.95, 1.1, -10, '-3deg'),
      to: at(1, 1, 0, '0deg'),
    },
    animationDuration: duration,
    animationTimingFunction: cubicBezier(...curve),
    animationDelay: wait,
  };
}

/**
 * The ink that floods the screen (`InkFlood`, hundredth-item design D8): from a point to its whole size,
 * by its size alone. Kept at its end until something takes its place. Never with reduced motion: the
 * caller leaves it out.
 */
export function floodOf(): CSSAnimationProperties {
  const { duration, curve } = movement('flood');
  return {
    animationName: { from: { transform: [{ scale: 0 }] }, to: { transform: [{ scale: 1 }] } },
    animationDuration: duration,
    animationTimingFunction: cubicBezier(...curve),
    animationFillMode: 'forwards',
  };
}

/**
 * How far beyond each edge of the window the middle of the mascot that crosses it is at its ends, and
 * how much lower, then higher than halfway, in points: nothing of it is seen there (`ui/art/Crossing`).
 */
const CROSSING = { beyond: 174, half: 155 };

/** How far from the middle of its way what crosses a window is, this `part` of it done, in points. */
export function crossingAt(
  width: number,
  part: number,
): { translateX: number; translateY: number } {
  const from = 2 * part - 1;
  return {
    translateX: from * (width / 2 + CROSSING.beyond),
    // Never « -0 ».
    translateY: 0 - from * CROSSING.half,
  };
}

/**
 * What crosses a window of this width, going up, once (`ui/art/Crossing`, hundredth-item design D10): in
 * one step, since Reanimated plays the curve at each of them, and it would stop on its way. It then stays
 * beyond the edge. Never with reduced motion: the caller leaves it out.
 */
export function crossOf(width: number): CSSAnimationProperties {
  const { duration, curve } = movement('crossing');
  const at = (part: number) => {
    const { translateX, translateY } = crossingAt(width, part);
    return { transform: [{ translateX }, { translateY }] };
  };
  return {
    animationName: { from: at(0), to: at(1) },
    animationDuration: duration,
    animationTimingFunction: cubicBezier(...curve),
    animationFillMode: 'forwards',
  };
}

/** How the mascot leans as it crosses: as it comes, halfway, and as it goes. */
export const TILT = { comes: '-26deg', halfway: '-14deg', goes: '-30deg' } as const;

/**
 * How it leans on that way, in a view of its own, inside the one that crosses. Halfway is when half of the
 * way is done, not of the time: it stops leaning there, and leans back. Never with reduced motion.
 */
export function tiltOf(): CSSAnimationProperties {
  const at = (rotate: string) => ({ transform: [{ rotate }] });
  return {
    animationName: { from: at(TILT.comes), '45%': at(TILT.halfway), to: at(TILT.goes) },
    animationDuration: movements.crossing.duration,
    animationTimingFunction: cubicBezier(...SWELL),
    animationFillMode: 'forwards',
  };
}

/**
 * The bubbles that what crosses leaves behind (`ui/art/Crossing`), `wait` ms later: they come out small,
 * rise by 90 points, `aside` by a few, and are gone. The first step is even, at the speed the second
 * starts with: one movement for the eye. Unseen before and after. Never with reduced motion.
 */
export function bubblesOf(wait: number, aside: number): CSSAnimationProperties {
  const { duration, curve } = movement('bubble');
  const at = (opacity: number, part: number, scale: number) => ({
    opacity,
    transform: [{ translateX: aside * part }, { translateY: 0 - 90 * part }, { scale }],
  });
  return {
    animationName: {
      from: { ...at(0, 0, 0.3), animationTimingFunction: 'linear' },
      '25%': at(0.9, 0.38, 1),
      to: at(0, 1, 1.15),
    },
    animationDuration: duration,
    animationTimingFunction: cubicBezier(...curve),
    animationDelay: wait,
  };
}

/** From one place to another, up and down, once, and it stays there. */
function rideOf(name: 'tide' | 'ebb', from: number, to: number): CSSAnimationProperties {
  const { duration, curve } = movement(name);
  return {
    animationName: {
      from: { transform: [{ translateY: from }] },
      to: { transform: [{ translateY: to }] },
    },
    animationDuration: duration,
    animationTimingFunction: cubicBezier(...curve),
    animationFillMode: 'forwards',
  };
}

/**
 * The sea that rises over the whole screen (`ui/art/RisingSea`, rising-sea design D9), from `way` points
 * under its place, at the pace of the night of the review. Never with reduced motion: there is no sea.
 */
export const tideOf = (way: number): CSSAnimationProperties => rideOf('tide', way, 0);

/**
 * The same sea that goes down again by its whole `way`: for a view around the one that rises, which may
 * not have ended. Never with reduced motion.
 */
export const ebbOf = (way: number): CSSAnimationProperties => rideOf('ebb', 0, way);

type Box = { x: number; y: number; width: number; height: number };

/** From when the header that lands starts to fade: 98 % of its way is done by then. */
const LANDS_AT = '86%';

/**
 * The header of a card that shrinks from one place of the window to another (category-card design D11): its
 * ground takes the shape of the place, its icon goes with it and keeps its own, and both fade together at
 * the end. `iconScale`: what is left of the icon once there. Each is laid out where it leaves from, and
 * turns around its middle. Never with reduced motion: nothing flies.
 */
export function landingOf(
  from: Box,
  to: Box,
  iconScale: number,
): Record<'ground' | 'icon' | 'fade', CSSAnimationProperties> {
  const { duration, curve } = movement('land');
  const way = [
    { translateX: to.x + to.width / 2 - (from.x + from.width / 2) },
    { translateY: to.y + to.height / 2 - (from.y + from.height / 2) },
  ];
  const [scaleX, scaleY] = [to.width / from.width, to.height / from.height];
  const goes = (transform: object[], still: object[]): CSSAnimationProperties => ({
    animationName: {
      from: { transform: [{ translateX: 0 }, { translateY: 0 }, ...still] },
      to: { transform: [...way, ...transform] },
    } as CSSAnimationProperties['animationName'],
    animationDuration: duration,
    animationTimingFunction: cubicBezier(...curve),
    animationFillMode: 'forwards',
  });
  return {
    ground: goes([{ scaleX }, { scaleY }], [{ scaleX: 1 }, { scaleY: 1 }]),
    icon: goes([{ scale: iconScale }], [{ scale: 1 }]),
    fade: {
      animationName: { from: { opacity: 1 }, [LANDS_AT]: { opacity: 1 }, to: { opacity: 0 } },
      animationDuration: duration,
      animationTimingFunction: 'linear',
      animationFillMode: 'forwards',
    },
  };
}

/** How far beyond each edge of the window the middle of the mascot is, at the ends of its way, in points. */
const SAIL = 110;

/** How far the mascot is under its place as it sails across, in points, and how it leans. */
const ARCH = {
  comes: { under: 120, lean: '-16deg' },
  top: { under: -30, lean: '-6deg' },
  goes: { under: 40, lean: '14deg' },
} as const;

/**
 * What sails across a window of this width, once (`ui/art/RisingSea`, rising-sea design D9): in one step,
 * as `crossOf`. It then stays beyond the edge. Never with reduced motion: the caller leaves it out.
 */
export function sailOf(width: number): CSSAnimationProperties {
  const { duration, curve } = movement('sail');
  const at = (part: number) => ({ transform: [{ translateX: sailAt(width, part).translateX }] });
  return {
    animationName: { from: at(0), to: at(1) },
    animationDuration: duration,
    animationTimingFunction: cubicBezier(...curve),
    animationFillMode: 'forwards',
  };
}

/**
 * Its arc, in a view of its own inside the one that sails: up, over the top halfway through its time,
 * where one does stop, and down. Never with reduced motion.
 */
export function archOf(): CSSAnimationProperties {
  const at = ({ under, lean }: { under: number; lean: string }) => ({
    transform: [{ translateY: under }, { rotate: lean }],
  });
  return {
    animationName: { from: at(ARCH.comes), '50%': at(ARCH.top), to: at(ARCH.goes) },
    animationDuration: movements.sail.duration,
    animationTimingFunction: cubicBezier(...SWELL),
    animationFillMode: 'forwards',
  };
}

/** How far from the middle of its way what sails across is, this `part` of it done, in points. */
export function sailAt(width: number, part: number): { translateX: number; translateY: number } {
  const time = onCurve(movements.sail.curve, 'time', part);
  const [from, to, since] = time < 0.5 ? [ARCH.comes, ARCH.top, 0] : [ARCH.top, ARCH.goes, 0.5];
  const done = onCurve(SWELL, 'way', 2 * (time - since));
  return {
    translateX: (2 * part - 1) * (width / 2 + SAIL),
    translateY: from.under + (to.under - from.under) * done,
  };
}

/**
 * What comes up out of the water (`Surfacing`, rising-sea design D10): from under its place to a little
 * over it, then back. Its place is its own: nothing is missing if it is not played. Never with reduced
 * motion: there is no water.
 */
export function surfacingOf(): CSSAnimationProperties {
  const { duration, curve } = movement('surface');
  const at = (translateY: number) => ({ transform: [{ translateY }] });
  return {
    animationName: { from: at(240), '72%': at(-14), to: at(0) },
    animationDuration: duration,
    animationTimingFunction: cubicBezier(...curve),
  };
}

/** How long the mascot waits before it looks over an edge (ms): what brought it has come to rest. */
const PEEK_WAIT = 260;

/**
 * How high the frame is that the mascot looks over an edge in, and how much of it is over that edge, whole
 * and to its eyes, in points (fiche-end design D5).
 */
export const PEEK = { frame: 104, whole: 80, eyes: 41 };

/**
 * What the mascot does at an edge (`MascotPeek`): it `greets`, whole, then sinks to its eyes; it `watches`
 * from there; it goes `under`; it `jumps`, and is back at its eyes.
 */
export type PeekPlace = 'greets' | 'watches' | 'under' | 'jumps';

/** One of its steps: how much of it is over the edge, how it leans (degrees), when (ms), and its pace. */
type PeekStep = { above: number; lean: number; wait: number; takes: number; pace: Movement };

/**
 * The steps of the mascot at an edge, each from where it is, once what it comes from behind is there.
 * `sunk` is how far under the edge it is cut: `under` is lower. Never with reduced motion: it does not
 * come.
 */
export function peekOf(place: PeekPlace, sunk = 0): PeekStep[] {
  const step = (above: number, lean: number, wait = 0, takes = movements.peek.duration) => ({
    above,
    lean,
    wait,
    takes,
    pace: 'peek' as Movement,
  });
  switch (place) {
    case 'greets':
      return [
        step(PEEK.whole, -5, PEEK_WAIT),
        step(PEEK.whole - 4, 4, 100),
        step(PEEK.eyes, 0, 200),
      ];
    case 'watches':
      return [step(PEEK.eyes, 0, PEEK_WAIT)];
    case 'under':
      return [{ ...step(-sunk - 10, 6, 0, PEEK_UNDER_MS), pace: 'leave' }];
    case 'jumps':
      return [step(98, -10, 0, 210), step(84, 8, 0, 210), step(PEEK.eyes, 0, 0, 180)];
  }
}

/** How long it takes to go under (ms): what hides it stays as long. */
export const PEEK_UNDER_MS = movements.leave.duration;

/** How long its jump lasts (ms). */
export const PEEK_JUMP_MS = 600;

/**
 * The veil that goes down off a text (`InkFall`), `wait` ms later: from over it to under it. The two ends
 * are in the same unit, as those of `titleRiseOf`. Never with reduced motion: the caller leaves it out.
 */
export function fallOf(wait: number): CSSAnimationProperties {
  const { duration, curve } = movement('fall');
  return {
    animationName: {
      from: { transform: [{ translateY: '0%' }] },
      to: { transform: [{ translateY: '100%' }] },
    },
    animationDuration: duration,
    animationTimingFunction: cubicBezier(...curve),
    animationDelay: wait,
    animationFillMode: 'backwards',
  };
}

/** How long a decoration moves at most before it rests (ms, art-direction design D6). */
export const AMBIENT_MS = 60_000;

/**
 * How strong the ink of a category is at most in its tile: beyond, the number over it falls under 4.5:1
 * in the dark theme (living-review design D6).
 */
export const SPREAD_INK = 0.5;

/**
 * The ink of what a tile has just received (`InkSpread`), once it is there (`LANDS_MS`): from a point
 * under its icon to its corners, then gone. Unseen before and after. Never with reduced motion: the
 * caller leaves it out.
 */
export function spreadOf(): CSSAnimationProperties {
  const { duration, curve } = movement('ring');
  const at = (scale: number, opacity: number) => ({ opacity, transform: [{ scale }] });
  return {
    animationName: {
      from: at(0.05, SPREAD_INK),
      '50%': at(1, 0.6 * SPREAD_INK),
      to: at(1.05, 0),
    },
    animationDuration: duration,
    animationTimingFunction: cubicBezier(...curve),
    animationDelay: LANDS_MS,
    animationFillMode: 'forwards',
  };
}

/** One step of a transform. */
type Step = { translateY: number } | { scale: number } | { rotate: string };

/**
 * What a decoration does in its place while it is seen, going and coming between two ends, each way in
 * `duration`, played by Reanimated alone. `rest`: where its place is between them, 0 for `from`, 0.5
 * for halfway. It starts there, and is back there by itself a second at least before the minute ends: it
 * never jumps under the eye. The caller gives it only when `useAmbient` says so, which is never with reduced motion.
 */
export function ambientOf({
  from,
  to,
  duration,
  rest,
}: {
  from: Step | Step[];
  to: Step | Step[];
  duration: number;
  rest: 0 | 0.5;
}): CSSAnimationProperties {
  // Halfway, it is in its place once on each way; at an end, once on two.
  const ways = rest === 0 ? 2 : 1;
  // A second less: the timer that takes it away may be a few images early.
  const rounds = Math.floor((AMBIENT_MS - 1_000) / (ways * duration));
  return {
    animationName: { from: { transform: [from].flat() }, to: { transform: [to].flat() } },
    animationDuration: duration,
    animationTimingFunction: cubicBezier(...SWELL),
    animationDirection: 'alternate',
    animationDelay: -rest * duration,
    animationIterationCount: rounds * ways + rest,
  };
}

/**
 * `ambientOf` about its place and without end, for what goes far enough to be seen to jump, were it put
 * back there as its screen leaves. As `driftOf`, take `plays` away and not the movement: it stops where
 * it is, and goes on from there. With reduced motion it never plays, or the caller leaves it out.
 */
export function swingOf({
  plays,
  ...swing
}: Omit<Parameters<typeof ambientOf>[0], 'rest'> & { plays: boolean }): CSSAnimationProperties {
  return {
    ...ambientOf({ ...swing, rest: 0.5 }),
    animationIterationCount: 'infinite',
    animationPlayState: plays ? 'running' : 'paused',
  };
}

/**
 * One loop of a body that undulates (ms); its stops, between which it goes straight; and how long it
 * does in all, `AMBIENT_MS` at most: less, if the iPhone cannot afford it.
 */
const SWAY = { loop: 2_400, stops: 16, lasts: AMBIENT_MS };

/** One stroke of a body that swims in its place (ms), as those that undulate: `useSwim`. */
export const STROKE_MS = SWAY.loop;

/**
 * What a strip of a body does while it is seen (living-today design D1), played by Reanimated alone:
 * given together, the strips of a body keep in step. As `ambientOf`, it starts at its place, which is
 * `leanOf` it `AT_REST`, and is back there by itself a second at least before the minute ends.
 */
export function swayOf(strip: Strip): CSSAnimationProperties {
  const stops = Array.from({ length: SWAY.stops + 1 }, (_, stop) => {
    const part = stop / SWAY.stops;
    return [`${100 * part}%`, { transform: leanOf(strip, AT_REST + 2 * Math.PI * part) }];
  });
  return {
    animationName: Object.fromEntries(stops),
    animationDuration: SWAY.loop,
    animationTimingFunction: 'linear',
    animationIterationCount: Math.floor((SWAY.lasts - 1_000) / SWAY.loop),
  };
}

/**
 * What a decoration that comes back to itself every `period` points does while it is seen: it drifts
 * to the left, or `backwards`, at an even pace and without end, played by Reanimated alone, from
 * `phase` (0 to 1) of its way. When `useAmbient` says so, take `plays` away and not the movement: it
 * stops where it is, costs nothing, and goes on from there. Nothing else may change while it is
 * shown, or it starts again from its first place.
 */
export function driftOf({
  period,
  duration,
  phase,
  plays,
  backwards = false,
}: {
  period: number;
  duration: number;
  phase: number;
  plays: boolean;
  backwards?: boolean;
}): CSSAnimationProperties {
  return {
    animationName: {
      from: { transform: [{ translateX: 0 }] },
      to: { transform: [{ translateX: -period }] },
    },
    animationDuration: duration,
    animationTimingFunction: 'linear',
    animationIterationCount: 'infinite',
    // Backwards by its direction: either way it stays between the same two ends.
    animationDirection: backwards ? 'reverse' : 'normal',
    animationDelay: -phase * duration,
    animationPlayState: plays ? 'running' : 'paused',
  };
}

/** One run of the ink along the sign of a wait (ms): quick, a slow one makes a wait longer. */
const RUN_MS = 1_300;

/**
 * The ink that runs along the swell of a wait (`ui/art/WaitWave`), without end: a frame `share` of its
 * `width` wide goes across from beyond one side to beyond the other, and what it holds goes back by as
 * much, so that it is seen to stay still. Given together, both keep in step. Never with reduced motion.
 */
export function runOf(
  width: number,
  share: number,
): Record<'frame' | 'content', CSSAnimationProperties> {
  const goes = (from: number, to: number): CSSAnimationProperties => ({
    animationName: {
      from: { transform: [{ translateX: from }] },
      to: { transform: [{ translateX: to }] },
    },
    animationDuration: RUN_MS,
    animationTimingFunction: 'linear',
    animationIterationCount: 'infinite',
  });
  return { frame: goes(-share * width, width), content: goes(share * width, -width) };
}

/** How bright what shimmers is, and how wide. */
export type Light = { opacity: number; transform?: [{ scaleX: number }] };

/**
 * What a light does in its place while it is seen (living-today design D3): it goes and comes between
 * two states without end, each way in `duration`, from `phase` (0 to 1) of its first way. As `driftOf`,
 * take `plays` away and not the movement: it stops as it is.
 */
export function shimmerOf({
  from,
  to,
  duration,
  phase,
  plays,
}: {
  from: Light;
  to: Light;
  duration: number;
  phase: number;
  plays: boolean;
}): CSSAnimationProperties {
  return {
    animationName: { from, to },
    animationDuration: duration,
    animationTimingFunction: cubicBezier(...SWELL),
    animationIterationCount: 'infinite',
    animationDirection: 'alternate',
    animationDelay: -phase * duration,
    animationPlayState: plays ? 'running' : 'paused',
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
