import { useHeaderHeight } from 'expo-router/react-navigation';
import { useEffect, useRef, type RefObject } from 'react';
import { useWindowDimensions, type ScrollViewInstance } from 'react-native';

import { useReducedMotion } from './useReducedMotion';

type Props = {
  screen: RefObject<ScrollViewInstance | null>;
  /** The screen goes back to its top each time this changes. */
  when: number;
};

/**
 * Takes a `Screen` back to its top. Alone, and drawing nothing: the height of the native header
 * changes while the large title folds, and only this follows it. The top is minus the height of the
 * header with its title unfolded, the tallest one told at this text size: minus the height of the
 * folded one, iOS would leave the title folded (116 and 168 points on an iPhone 18 Pro, 189 at the largest text size).
 */
export function ScrollToTop({ screen, when }: Props) {
  const headerHeight = useHeaderHeight();
  const reducedMotion = useReducedMotion();
  const { fontScale, width } = useWindowDimensions();
  const tallest = useRef({ fontScale, width, height: headerHeight });
  const done = useRef(when);

  useEffect(() => {
    const before = tallest.current;
    const same = before.fontScale === fontScale && before.width === width;
    // At another text size, the height told may still be the former one: the next ones count. One too
    // small leaves the title folded; one too tall would leave a void above the content.
    tallest.current = {
      fontScale,
      width,
      height: same ? Math.max(before.height, headerHeight) : 0,
    };
  }, [fontScale, headerHeight, width]);

  useEffect(() => {
    if (done.current !== when) {
      done.current = when;
      const top = tallest.current.height || headerHeight;
      screen.current?.scrollTo({ y: -top, animated: !reducedMotion });
    }
  }, [headerHeight, reducedMotion, screen, when]);

  return null;
}
