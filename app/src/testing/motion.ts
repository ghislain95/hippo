// What Reanimated draws of an element, read in jest. Reanimated's own matcher does not type-check
// with the types of jest 30 (testing.md, « Mouvement »). Only in a file that runs its real engine:
// `jest.unmock('react-native-reanimated')`. Imported by tests only.
import type { screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import type { CSSAnimationProperties } from 'react-native-reanimated';

/** The style of an element now: the one React gave, then what the animation last put over it. */
export function drawnStyle(element: ReturnType<typeof screen.getByTestId>) {
  const animated = element.props.jestAnimatedStyle as { value: object } | undefined;
  return { ...StyleSheet.flatten(element.props.style), ...animated?.value } as {
    opacity?: number;
    transform?: Record<string, number>[];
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
