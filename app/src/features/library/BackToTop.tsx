import { useHeaderHeight } from 'expo-router/react-navigation';
import { useEffect, useRef, type RefObject } from 'react';
import type { FlatList } from 'react-native';

type Props = {
  list: RefObject<Pick<FlatList, 'scrollToOffset'> | null>;
  /** Where the list is, as its last scroll event told; null before any: at its top. */
  offset: RefObject<number | null>;
  /** What the list shows: it goes back to its top when this changes. */
  of: unknown;
};

/**
 * Takes the list back to its top when what it lists changes. Alone, and drawing nothing: the height
 * of the native header changes while the large title folds, and only this follows it.
 *
 * With insets adjusted by iOS, the top is minus the height of the header. React Native bounds a
 * scroll command by the list's own insets, which are zero here (`scrollTo:` of
 * RCTScrollViewComponentView.mm): the list sets `scrollToOverflowEnabled`, and UIKit, which bounds
 * nothing, is given the exact top. Nothing is sent to a list already there: while it is, iOS
 * unfolds the title or the search, and moves it itself.
 */
export function BackToTop({ list, offset, of }: Props) {
  const headerHeight = useHeaderHeight();
  const shown = useRef(of);

  useEffect(() => {
    if (shown.current === of) {
      return;
    }
    shown.current = of;
    const top = -headerHeight;
    if (offset.current !== null && offset.current > top) {
      // The list tells where it then is by a scroll event, as after any scroll command.
      list.current?.scrollToOffset({ offset: top, animated: false });
    }
  }, [headerHeight, list, of, offset]);

  return null;
}
