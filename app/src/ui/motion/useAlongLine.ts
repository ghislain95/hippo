import {
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { turnedAt, xAt, type Knot } from './line';
import { timingOf } from './movements';
import type { ScrollDistance } from './scroll';
import { KEEPS } from './useCrossed';
import { useFollowed } from './useFollowed';

/** Points a millisecond: beyond, the eye no longer follows what the scroll carries. */
const FASTEST = 1.5;

/**
 * What swims down a line drawn on a page (dive design D7), at one height of the screen, by the scroll
 * alone: it stops when the finger does. `line` counts from the top of the page, `height` is how far
 * under it is at the top of the screen; the drawing faces the right, its middle at the left edge of the
 * screen. `along` is for its frame, `turned` for the drawing in it: it turns by itself, in its place,
 * where the line changes side. `followed` is false while the screen is thrown faster than the eye
 * follows: the caller hides it then (`useTurn`), a drawing shaken from side to side would be an effect.
 * Not for reduced motion: the caller draws it still, or not at all.
 */
export function useAlongLine(distance: ScrollDistance, line: readonly Knot[], height: number) {
  const along = useAnimatedStyle(() => ({
    transform: [{ translateX: xAt(line, distance.get() + height) }],
  }));

  /** Its last answer, which it alone reads. */
  const before = useSharedValue(turnedAt(line, height));
  const side = useDerivedValue(() => {
    const y = distance.get() + height;
    const now = turnedAt(line, y);
    // Right above where it turned, it stays turned: a finger may tremble there.
    const answer = now === turnedAt(line, y + KEEPS) ? now : before.get();
    before.set(answer);
    return answer;
  });
  const turn = timingOf('turn');
  const turned = useAnimatedStyle(() => ({
    transform: [{ scaleX: withTiming(side.get(), turn) }],
  }));

  const followed = useFollowed(distance, FASTEST);

  return { along, turned, followed };
}
