import { useHeaderHeight } from 'expo-router/react-navigation';
import { useCallback, type RefObject } from 'react';
import type { ScrollViewInstance, ViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/**
 * Brings a view of a page in sight, at once: in the middle of what shows between the bars, or `top` points
 * down the screen, where it was; as near as the page allows.
 */
export type Bring = (view: Pick<ViewInstance, 'getBoundingClientRect'>, top?: number) => void;

/**
 * For a page that another screen covers (news-cards design D10), and `Screen` draws. `settle` comes before
 * any scroll by the app: what waits for the user's to enter is at its place.
 */
export function useBring(
  screenRef: RefObject<ScrollViewInstance | null>,
  settle: () => void,
): Bring {
  const bar = useHeaderHeight();
  const { bottom } = useSafeAreaInsets();
  return useCallback(
    (view, top) => {
      const page = screenRef.current;
      if (page === null) {
        return;
      }
      const content = page.getInnerViewRef()?.getBoundingClientRect();
      if (content === undefined) {
        return;
      }
      settle();
      const frame = page.getBoundingClientRect();
      const shown = view.getBoundingClientRect();
      const height = frame.height - bar - bottom;
      const from = top === undefined ? bar + (height - shown.height) / 2 : top - frame.y;
      // iOS counts from under the bar, and React Native lets a scroll go past both ends.
      const end = Math.max(content.height - height, 0) - bar;
      const y = Math.min(Math.max(shown.y - content.y - from, -bar), end);
      page.scrollTo({ y, animated: false });
    },
    [bar, bottom, screenRef, settle],
  );
}
