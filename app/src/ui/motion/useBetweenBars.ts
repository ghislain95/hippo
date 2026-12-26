import { useHeaderHeight } from 'expo-router/react-navigation';
import { useCallback, useEffect, useRef } from 'react';
import type { LayoutChangeEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** What shows of a page between its two bars, in points, and what the one at the bottom covers. */
export type BetweenBars = { height: number; under: number };

/**
 * Tells what shows of a page each time it is laid out, or one of its bars: `told` must not change by itself.
 * The `onLayout` it gives goes to the scroll view of the page.
 */
export function useBetweenBars(told: (shown: BetweenBars) => void) {
  const bar = useHeaderHeight();
  const { bottom } = useSafeAreaInsets();
  const page = useRef<number | null>(null);
  const tell = useCallback(() => {
    if (page.current !== null) {
      told({ height: page.current - bar - bottom, under: bottom });
    }
  }, [told, bar, bottom]);
  // The bars are told after the page is laid out.
  useEffect(tell, [tell]);
  return useCallback(
    (event: LayoutChangeEvent) => {
      page.current = event.nativeEvent.layout.height;
      tell();
    },
    [tell],
  );
}
