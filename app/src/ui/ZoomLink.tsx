import { Link, type Href } from 'expo-router';
import type { ReactElement } from 'react';

type Props = {
  /** To a fiche, it says the zoom (`opened: 'zoom'`, or `from: 'review'`): pulled down, it closes. */
  href: Href;
  /**
   * What opens: a single `Pressable` without `onPress`, its `style` one plain object
   * (`StyleSheet.flatten`), as under `ContextMenu`: the link passes its props through a `Slot`, which
   * drops an array and a function on iOS.
   */
  children: ReactElement;
};

/**
 * Opens a screen that grows out of what is touched and goes back into it: the native zoom of iOS 18,
 * an ordinary push before it (review-deck design D6). The only use of `Link.AppleZoom`, an alpha API
 * its documentation advises against between two screens with a header: to go back to the push, draw
 * `children` right under the `Link`. Nothing may depend on it; jest replaces it by that plain link.
 */
export function ZoomLink({ href, children }: Props) {
  return (
    <Link href={href} asChild>
      <Link.AppleZoom>{children}</Link.AppleZoom>
    </Link>
  );
}
