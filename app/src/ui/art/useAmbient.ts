import { useIsFocused } from 'expo-router';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AppState, useWindowDimensions, type ViewInstance } from 'react-native';
import { useAnimatedReaction, useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { AMBIENT_MS } from '@/ui/motion/movements';
import type { ScrollDistance } from '@/ui/motion/scroll';
import { useReducedMotion } from '@/ui/useReducedMotion';

/**
 * Whether a decoration may move (art-direction design D6): only while it can be seen, on the screen
 * shown of the app in front, for a minute at most, then again when it is next shown; never with
 * reduced motion. A movement holds the screen of the iPhone at its full rate: false, take it away.
 *
 * `scroll` is the position of the screen, for what is scrolled with it: `ref` and `onLayout` then go to
 * the decoration, which is measured when it is laid out. Nothing goes back to React while the screen
 * is scrolled but the moment it leaves the window, or comes back.
 *
 * Under a native bar, create it with the height of the bar, `useScrollPosition(-headerHeight)`, or give
 * the `position` of `useFollowedScroll`: iOS counts from under the bar and says nothing before the
 * first scroll, so a position that starts at 0 puts the decoration a bar too low.
 *
 * Its limit: iOS lays the decoration out again only when it moves in its parent. When something above
 * its parent changes height, it keeps the place it had until then; give no `scroll` there, it then
 * rests after its minute alone.
 *
 * `covered` is for a scene that already knows when something hides it: true, it rests as if it had left
 * the window. Several drawings of one scene share one answer.
 */
export function useAmbient({
  scroll,
  covered = false,
}: { scroll?: ScrollDistance; covered?: boolean } = {}) {
  const focused = useIsFocused();
  const active = useSyncExternalStore(followApp, isAppActive);
  const reducedMotion = useReducedMotion();
  const { inSight, ref, onLayout } = useInSight(scroll);
  const shown = focused && active && inSight && !covered && !reducedMotion;
  const [rested, setRested] = useState(false);

  useEffect(() => {
    if (!shown) {
      return;
    }
    const timer = setTimeout(() => setRested(true), AMBIENT_MS);
    return () => {
      clearTimeout(timer);
      setRested(false);
    };
  }, [shown]);

  return { moves: shown && !rested, ref, onLayout };
}

const isAppActive = () => AppState.currentState === 'active';

function followApp(tell: () => void) {
  const subscription = AppState.addEventListener('change', tell);
  return () => subscription.remove();
}

/** Whether a view is in the window, as the screen around it is scrolled; true without `scroll`. */
function useInSight(scroll: ScrollDistance | undefined) {
  const { height: window } = useWindowDimensions();
  const ref = useRef<ViewInstance>(null);
  /** Its top and its bottom in the window, were the screen not scrolled; null until it is laid out. */
  const place = useSharedValue<{ top: number; bottom: number } | null>(null);
  const [inSight, setInSight] = useState(true);

  const onLayout = useCallback(() => {
    ref.current?.measureInWindow((_x, y, _width, height) => {
      const top = y + (scroll?.get() ?? 0);
      place.set({ top, bottom: top + height });
    });
  }, [place, scroll]);

  useAnimatedReaction(
    () => {
      const box = place.get();
      if (scroll === undefined || box === null) {
        return true;
      }
      const from = scroll.get();
      return box.bottom > from && box.top < from + window;
    },
    (seen, before) => {
      if (seen !== before) {
        scheduleOnRN(setInSight, seen);
      }
    },
  );

  return { inSight, ref, onLayout };
}
