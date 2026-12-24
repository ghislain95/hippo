import { useEffect, useRef, type RefObject } from 'react';
import type { FlatList } from 'react-native';

import type { ScrollPosition } from '@/ui/motion/scroll';
import { useUnfoldedHeader } from '@/ui/useUnfoldedHeader';

type Props = {
  list: RefObject<Pick<FlatList, 'scrollToOffset'> | null>;
  /** Where the list is, as its last scroll event told; null before any: at its top. */
  offset: RefObject<number | null>;
  /** What the list shows: it goes back to its top when this changes. */
  of: unknown;
  /**
   * The bar is shorter for another reason than its folded title: while a search is typed, iOS
   * moves the search into the bar and drops the large title. Its top is then the height of now.
   */
  searching?: boolean;
  /** Told how high the bar stands over the list at its top, for what moves with its scroll. */
  bar?: ScrollPosition;
};

/**
 * Takes the list back to its top when what it lists changes. Alone, and drawing nothing: the height
 * of the native header changes while the large title folds, and only this follows it.
 *
 * With insets adjusted by iOS, the top is minus the height of the header with its large title
 * unfolded (`useUnfoldedHeader`): at minus the folded one, iOS would stop there, the title left in
 * the bar. React Native bounds a scroll command by the list's own insets, which are zero here
 * (`scrollTo:` of RCTScrollViewComponentView.mm): the list sets `scrollToOverflowEnabled`, and
 * UIKit, which bounds nothing, is given the exact top. Nothing is sent to a list already at the top
 * of the bar as it is now: while it is, iOS unfolds the title or the search, and moves it itself.
 * While a search is typed, the top is minus the height of now, as iOS shows the bar then.
 */
export function BackToTop({ list, offset, of, searching = false, bar }: Props) {
  const { height, unfolded } = useUnfoldedHeader();
  const shown = useRef(of);
  // After the jump, iOS unfolds the title and moves the content down by as much: a void, until the
  // list goes to its top once more.
  const unfolding = useRef(false);

  useEffect(() => bar?.set(unfolded()), [bar, height, unfolded]);

  useEffect(() => {
    const top = searching ? height : unfolded();
    if (shown.current !== of) {
      shown.current = of;
      unfolding.current = false;
      // Already at the top of the bar as iOS shows it now (unfolded, or short while the search field
      // is open): nothing is sent. Only a list scrolled down goes back, under the unfolded bar.
      if (offset.current !== null && offset.current > -height) {
        // The list tells where it then is by a scroll event, as after any scroll command.
        list.current?.scrollToOffset({ offset: -top, animated: false });
        unfolding.current = height < top;
      }
    } else if (unfolding.current && height === top) {
      unfolding.current = false;
      list.current?.scrollToOffset({ offset: -top, animated: false });
    }
  }, [height, list, of, offset, searching, unfolded]);

  return null;
}
