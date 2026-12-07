import { useWindowDimensions } from 'react-native';

/** Between the largest standard text size of iOS (1.353) and its first accessibility size (1.786). */
export const ACCESSIBILITY_FONT_SCALE = 1.5;

/** Whether iOS draws the text at one of its accessibility sizes, where nothing is cut or crammed. */
export function useAccessibilityTextSize(): boolean {
  const { fontScale } = useWindowDimensions();
  return fontScale >= ACCESSIBILITY_FONT_SCALE;
}
