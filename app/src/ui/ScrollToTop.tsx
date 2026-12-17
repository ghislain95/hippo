import { useHeaderHeight } from 'expo-router/react-navigation';
import { useEffect, useRef, type RefObject } from 'react';
import { useWindowDimensions, type ScrollViewInstance } from 'react-native';

import { useReducedMotion } from './useReducedMotion';

type Props = {
  screen: RefObject<ScrollViewInstance | null>;
  /** The screen goes back to its top each time this changes. */
  when: number;
  /** Never with reduced motion. */
  animated: boolean;
};

/**
 * Takes a `Screen` back to its top. Alone, and drawing nothing: only this follows the height of the
 * native header, which changes while the large title folds. The top is minus the tallest height told
 * at this text size, the title unfolded: at minus the folded one, iOS would leave it folded.
 */
export function ScrollToTop({ screen, when, animated }: Props) {
  const headerHeight = useHeaderHeight();
  const reducedMotion = useReducedMotion();
  const { fontScale } = useWindowDimensions();
  const tallest = useRef({ fontScale, height: headerHeight });
  const done = useRef(when);
  // After a jump, iOS unfolds the title and moves the content down by as much: a void, until the
  // screen goes to its top once more. An animated return unfolds it on its way.
  const unfolding = useRef(false);

  useEffect(() => {
    const before = tallest.current;
    // At another text size, the height told may still be the former one: the next ones count. One too
    // small leaves the title folded; one too tall would leave a void above the content.
    tallest.current = {
      fontScale,
      height: before.fontScale === fontScale ? Math.max(before.height, headerHeight) : 0,
    };
  }, [fontScale, headerHeight]);

  useEffect(() => {
    const top = tallest.current.height || headerHeight;
    if (done.current !== when) {
      done.current = when;
      const jump = !animated || reducedMotion;
      screen.current?.scrollTo({ y: -top, animated: !jump });
      unfolding.current = jump && headerHeight < top;
    } else if (unfolding.current && headerHeight === top) {
      unfolding.current = false;
      screen.current?.scrollTo({ y: -top, animated: false });
    }
  }, [animated, headerHeight, reducedMotion, screen, when]);

  return null;
}
