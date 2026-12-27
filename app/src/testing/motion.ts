// What Reanimated draws of an element, read in jest. Reanimated's own matcher does not type-check
// with the types of jest 30 (testing.md, « Mouvement »). Only in a file that runs its real engine:
// `jest.unmock('react-native-reanimated')`. Imported by tests only.
import type { screen } from '@testing-library/react-native';
import { AccessibilityInfo, StyleSheet } from 'react-native';
import type { CSSAnimationProperties } from 'react-native-reanimated';

/**
 * iOS does not reduce motion, in a `beforeEach`: the mock answers no, and what a test before told is
 * forgotten. `useReducedMotion` keeps it once all is unmounted, and a screen that reads it at its first
 * drawing would then have all its blocks at their place for good (`useReveals`).
 */
export function resetReducedMotion(): void {
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(false);
  jest.mocked(AccessibilityInfo.addEventListener).mock.calls.forEach(([type, listener]) => {
    if (type === 'reduceMotionChanged') {
      (listener as (reduced: boolean) => void)(false);
    }
  });
}

/** The style of an element now: the one React gave, then what the animation last put over it. */
export function drawnStyle(element: ReturnType<typeof screen.getByTestId>) {
  const animated = element.props.jestAnimatedStyle as { value: object } | undefined;
  return { ...StyleSheet.flatten(element.props.style), ...animated?.value } as {
    opacity?: number;
    transform?: Record<string, number>[];
  };
}

/**
 * The names of the views under `root` that the UI thread wrote since the last call: one that is moved to
 * where it is already is one that iOS draws again for nothing. Of two that share one style, the last one.
 */
export function watchWrites(root: ReturnType<typeof screen.getByTestId>): () => string[] {
  const views = root
    .queryAll(({ props }) => props.jestAnimatedStyle !== undefined)
    .map(({ props }) => ({
      name: String(props.testID),
      style: props.jestAnimatedStyle as { value: object },
    }));
  if (views.length === 0) {
    throw new Error('Nothing that is animated is under this view: it does not count itself.');
  }
  let before = views.map(({ style }) => style.value);
  return () => {
    const now = views.map(({ style }) => style.value);
    const written = views.filter((_, index) => now[index] !== before[index]);
    before = now;
    return written.map(({ name }) => name);
  };
}

/**
 * The CSS animation that the real engine was last given for an element, null without any. jest does
 * not play it: `drawnStyle` never shows it.
 */
export function givenAnimation(
  element: ReturnType<typeof screen.getByTestId>,
): CSSAnimationProperties | null {
  const given = StyleSheet.flatten(element.props.jestInlineStyle) as
    CSSAnimationProperties | undefined;
  return given?.animationName === undefined ? null : given;
}

/**
 * How far an animation that goes and comes is between its `from` (0) and its `to` (1), `ms` after it
 * was given, its curve aside; where it ends, once it is over.
 */
export function swingAt(animation: CSSAnimationProperties, ms: number): number {
  const [duration, delay, count] = [
    animation.animationDuration,
    animation.animationDelay,
    animation.animationIterationCount,
  ].map(Number) as [number, number, number];
  const ways = Math.min((ms - delay) / duration, count);
  const way = Math.floor(ways);
  return way % 2 === 0 ? ways - way : 1 - (ways - way);
}

/**
 * How each step of the transform of a looping animation is, `ms` after it was given: between its two
 * stops around that moment, at an even pace, its unit aside. Null once its last loop is over.
 */
export function loopAt(
  animation: CSSAnimationProperties,
  ms: number,
): Record<string, number> | null {
  const [duration, count] = [
    Number(animation.animationDuration),
    animation.animationIterationCount,
  ];
  if (count !== 'infinite' && ms > Number(count) * duration) {
    return null;
  }
  const stops = Object.entries(
    animation.animationName as Record<string, { transform: Record<string, string | number>[] }>,
  ).map(([at, { transform }]) => ({
    at: parseFloat(at) / 100,
    steps: transform.map((step) => Object.entries(step)[0]!),
  }));
  const part = (ms / duration) % 1;
  const next = stops.findIndex(({ at }) => at > part);
  const [from, to] = [stops[next - 1]!, stops[next]!];
  const way = (part - from.at) / (to.at - from.at);
  return Object.fromEntries(
    from.steps.map(([step, start], index) => {
      const [low, high] = [start, to.steps[index]![1]].map((end) => parseFloat(String(end)));
      return [step, low! + (high! - low!) * way];
    }),
  );
}
