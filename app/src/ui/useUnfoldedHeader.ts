import { useHeaderHeight } from 'expo-router/react-navigation';
import { useCallback, useEffect, useRef } from 'react';
import { useWindowDimensions } from 'react-native';

/**
 * The height of the native header now, and with its large title unfolded: the tallest told at this
 * text size. The top of a screen whose insets iOS adjusts is minus the unfolded one; at minus the
 * folded one, iOS stops there and leaves the title folded in the bar.
 */
export function useUnfoldedHeader(): { height: number; unfolded: () => number } {
  const height = useHeaderHeight();
  const { fontScale } = useWindowDimensions();
  const tallest = useRef({ fontScale, height });

  useEffect(() => {
    const before = tallest.current;
    // At another text size, the height told may still be the former one: the next ones count. One too
    // small leaves the title folded; one too tall would leave a void above the content.
    tallest.current = {
      fontScale,
      height: before.fontScale === fontScale ? Math.max(before.height, height) : 0,
    };
  }, [fontScale, height]);

  // Read in an effect declared after this hook's, which has then counted the height of this render.
  const unfolded = useCallback(() => tallest.current.height || height, [height]);
  return { height, unfolded };
}
