import { useHeaderHeight } from 'expo-router/react-navigation';
import { useEffect, useLayoutEffect, type RefObject } from 'react';
import { useWindowDimensions, type ViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FLIGHT_WAITS_MS, useFlightPlace } from '@/features/classification/flight/flight';
import { frameOnScreen, type Frame } from '@/features/classification/flight/windowFrame';
import { useListAround } from '@/features/library/followedList';
import { useSeen } from '@/features/navigation/useSeen';
import { useTheme } from '@/ui/theme/useTheme';
import { useToastHeight } from '@/ui/Toast';

import type { Lands } from './useLandingPlace';

type Props = {
  /** The category just created. */
  lands: Lands | null;
  /** Its tile or its row, once drawn. */
  place: RefObject<ViewInstance | null>;
  /** Told here: whether the shelves are what one sees around the card. */
  seenRef: RefObject<boolean>;
  /** Written here: the last one whose place was given. */
  toldRef: RefObject<Lands | null>;
};

/**
 * Tells where it is once a scroll has taken it from there. Measured again, and not reckoned: iOS folds the
 * large title at the first scroll, and takes the content up by as much. Looked for at each frame: React
 * Native knows of the scroll some 110 ms after it, both in one go (seen on the simulator).
 */
function onceMoved(
  place: RefObject<ViewInstance | null>,
  from: Frame,
  tell: (there: Frame) => void,
): void {
  const until = Date.now() + FLIGHT_WAITS_MS;
  const look = () => {
    const there = frameOnScreen(place.current);
    if (there !== null && there.y !== from.y) {
      tell(there);
    } else if (Date.now() < until) {
      requestAnimationFrame(look);
    }
  };
  requestAnimationFrame(look);
}

/**
 * Brings the shelves to a category just created when it is not well in sight, at once, then tells the
 * header of its card where it is (category-card design D11): in the middle of what shows between the bars,
 * away from the message at the bottom that says where it went. Once for each. Alone to follow the height
 * of the bar, as « Tout replier », and what covers the shelves; gone during a search.
 */
export function LandingPlace({ lands, place, seenRef, toldRef }: Props): null {
  const { spacing } = useTheme();
  const { height } = useWindowDimensions();
  const barHeight = useHeaderHeight();
  const { bottom } = useSafeAreaInsets();
  const message = useToastHeight();
  const { scrollBy } = useListAround();
  const aim = useFlightPlace();
  const isSeen = useSeen();
  useEffect(() => {
    seenRef.current = isSeen;
    return () => {
      seenRef.current = false;
    };
  }, [isSeen, seenRef]);
  // At each drawing until it is there: the category comes with the next one, or the one after.
  useLayoutEffect(() => {
    if (lands === null || toldRef.current === lands) {
      return;
    }
    const at = frameOnScreen(place.current);
    if (at === null) {
      return;
    }
    toldRef.current = lands;
    const top = barHeight + spacing.sm;
    const end = height - bottom - spacing.sm;
    const isWellSeen = at.y >= top && at.y + at.height <= end - message - spacing.sm;
    // One higher than what is seen shows its top.
    const y = top + Math.max((end - top - at.height) / 2, 0);
    if (isWellSeen || !scrollBy(at.y - y, { bar: barHeight, bottom })) {
      aim(lands.id, at);
      return;
    }
    onceMoved(place, at, (there) => aim(lands.id, there));
  });
  return null;
}
