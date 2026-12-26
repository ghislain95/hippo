import { Link } from 'expo-router';
import type { ReactElement } from 'react';

type Props = {
  /** One view of a screen at most: the part that shows what was touched, never another one after it. */
  on: boolean;
  children: ReactElement;
};

/**
 * The part of a screen that what was touched grows into, and goes back from (news-cards design D9): a line
 * lines up with the head of its card, and the rest opens under it. Without it, or on a screen that did not
 * grow, nothing changes. Jest replaces it (`testing/fakeZoom`).
 */
export function ZoomTarget({ on, children }: Props) {
  return on ? <Link.AppleZoomTarget>{children}</Link.AppleZoomTarget> : children;
}
