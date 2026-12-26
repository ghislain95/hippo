import { Link } from 'expo-router';
import type { ReactElement } from 'react';

import { useZoom, type Opening } from './zoom';

type Props = Opening & {
  /**
   * What opens: a single `Pressable` without `onPress`, its `style` one plain object
   * (`StyleSheet.flatten`), as under `ContextMenu`: the link passes its props through a `Slot`, which
   * drops an array and a function on iOS.
   */
  children: ReactElement;
};

/**
 * Opens a screen that grows out of what is touched and goes back into it: the native zoom of iOS 18,
 * an ordinary push before it and with reduced motion (review-deck design D6, cards-that-open design D2).
 * With `ContextMenu`, `ZoomTarget` and `ClosesFromEdge`, the only uses of the zoom of expo-router, an
 * alpha API its documentation advises against between two screens with a header: nothing may depend on
 * it, and `useZoom` can turn it off for all. The screen goes back into the link that opened it, whatever it shows
 * then: a card whose item may change is keyed by its item. Jest replaces it by a plain link
 * (`testing/fakeZoom`).
 */
export function ZoomLink({ children, ...opening }: Props) {
  const { grows, href, onPress } = useZoom(opening);
  return (
    <Link href={href} asChild onPress={onPress}>
      {grows ? <Link.AppleZoom>{children}</Link.AppleZoom> : children}
    </Link>
  );
}
