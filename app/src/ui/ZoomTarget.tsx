import { Link } from 'expo-router';
import type { ReactElement } from 'react';
import { View } from 'react-native';

type Props = {
  /** One view of a screen at most: the part that shows what was touched, never another one after it. */
  on: boolean;
  children: ReactElement;
};

/**
 * The part of a screen that what was touched grows into, and goes back from (news-cards design D9): a line
 * lines up with the head of its card, and the rest opens under it. On a screen that did not grow, nothing
 * shows of it. Jest replaces it (`testing/fakeZoom`).
 *
 * expo-router takes one native view, and drops the next ones with a mere warning in the console. React
 * Native puts the children of a plain view beside it, even of one with a ground: not collapsable, it keeps
 * them in it.
 */
export function ZoomTarget({ on, children }: Props) {
  return on ? (
    <Link.AppleZoomTarget>
      <View collapsable={false}>{children}</View>
    </Link.AppleZoomTarget>
  ) : (
    children
  );
}
