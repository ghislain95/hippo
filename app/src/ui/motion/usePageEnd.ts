import { useCallback, useState } from 'react';
import {
  useAnimatedReaction,
  useDerivedValue,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { timingOf } from './movements';
import type { ScrollDistance } from './scroll';
import { TIP } from './thread';

/** A page, for what is drawn as it is scrolled, on the UI thread. */
export type ScrolledPage = {
  /** How far it is scrolled, of `end` at most. */
  distance: ScrollDistance;
  end: ScrollDistance;
  /** The height of it that is seen, as its parts know it (`VisibleArea`). Not a number until it is known. */
  visible: ScrollDistance;
};

/** The page grows as far as the ink follows it, then it is as high as it is. */
const [grows, there] = [timingOf('move'), { duration: 0 }];

/**
 * How far a page can be scrolled, for the ink that goes down to its end (`tipOf`, `strokeTipOf`): `tell`
 * it how high its content is each time iOS says so; `visible` is what shows of it between its bars. `end`
 * is not a number before both are known. `still`: it is where the page ends, not on its way there.
 */
export function usePageEnd(distance: ScrollDistance, visible: ScrollDistance) {
  const told = useSharedValue(Number.NaN);
  const content = useSharedValue(Number.NaN);
  useAnimatedReaction(
    () => told.get(),
    (now, before) => {
      // A block that comes or unfolds under the end the user is at moves the end away: the ink goes back
      // up by itself, not in one image. Not at the top, where the page opens, nor where the ink stays.
      const landing = content.get() - visible.get() - TIP.landing;
      const slides = before !== null && now > before && distance.get() > Math.max(landing, 0);
      const seen = Math.min(now, content.get() + TIP.landing);
      content.set(slides ? withSequence(withTiming(seen, grows), withTiming(now, there)) : now);
    },
  );
  const end = useDerivedValue(() => Math.max(content.get() - visible.get(), 0));
  const still = useDerivedValue(() => content.get() === told.get());
  const tell = useCallback((height: number) => told.set(height), [told]);
  return { end, still, tell };
}

type PageSize = {
  /** What is seen of the page. */
  visible: number;
  /** What there is of it between the native bars, what floats over it included. */
  between: number;
  /** How high its content is; null: not known yet. */
  content: number | null;
};

/** A page whose size only JavaScript is told: to `measure` each time it is laid out. */
export function useMeasuredPage(distance: ScrollDistance) {
  const visible = useSharedValue(Number.NaN);
  const between = useSharedValue(Number.NaN);
  const { end, tell } = usePageEnd(distance, between);
  // Reanimated's own never change; its mock gives others at each drawing.
  const [measured] = useState(() => ({
    page: { distance, end, visible } satisfies ScrolledPage,
    measure: (size: PageSize) => {
      visible.set(size.visible);
      between.set(size.between);
      if (size.content !== null) {
        tell(size.content);
      }
    },
  }));
  return measured;
}
