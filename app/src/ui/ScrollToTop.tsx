import { useEffect, useRef, type RefObject } from 'react';
import type { ScrollViewInstance } from 'react-native';

import { useReducedMotion } from './useReducedMotion';
import { useUnfoldedHeader } from './useUnfoldedHeader';

type Props = {
  screen: RefObject<ScrollViewInstance | null>;
  /** The screen goes back to its top each time this changes. */
  when: number;
  /** Never with reduced motion. */
  animated: boolean;
};

/**
 * Takes a `Screen` back to its top. Alone, and drawing nothing: only this follows the height of the
 * native header, which changes while the large title folds. The top is minus its height with the
 * large title unfolded (`useUnfoldedHeader`): at minus the folded one, iOS would leave it folded.
 */
export function ScrollToTop({ screen, when, animated }: Props) {
  const { height: headerHeight, unfolded } = useUnfoldedHeader();
  const reducedMotion = useReducedMotion();
  const done = useRef(when);
  // After a jump, iOS unfolds the title and moves the content down by as much: a void, until the
  // screen goes to its top once more. An animated return unfolds it on its way.
  const unfolding = useRef(false);

  useEffect(() => {
    const top = unfolded();
    if (done.current !== when) {
      done.current = when;
      const jump = !animated || reducedMotion;
      screen.current?.scrollTo({ y: -top, animated: !jump });
      unfolding.current = jump && headerHeight < top;
    } else if (unfolding.current && headerHeight === top) {
      unfolding.current = false;
      screen.current?.scrollTo({ y: -top, animated: false });
    }
  }, [animated, headerHeight, reducedMotion, screen, unfolded, when]);

  return null;
}
