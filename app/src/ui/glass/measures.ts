import { useState } from 'react';
import { useWindowDimensions } from 'react-native';

import { useBottomInset } from '@/ui/tabBar';
import { useTheme } from '@/ui/theme/useTheme';

/**
 * How far from the bottom of the screen what floats there is: right above the home indicator, and as
 * far as from the sides on a phone without one.
 */
export function useFloatingBottom(): number {
  const { spacing } = useTheme();
  const inset = useBottomInset();
  return inset > 0 ? inset : spacing.lg;
}

/**
 * How high a control of a floating bar is: more than a target, and it grows with the text size. Half of
 * it is the radius of a pill on one line; on more, its corners stay clear of the text.
 */
export function useBarControlSize(): number {
  const { spacing, textSizes } = useTheme();
  const { fontScale } = useWindowDimensions();
  return Math.ceil(textSizes.subheading * fontScale) + 2 * spacing.lg;
}

/**
 * The height of a floating bar, and what it tells it to (`FloatingBar`): until it is laid out, the one
 * its controls are known to have, so that what stands above it does not jump then.
 */
export function useBarHeight(): [height: number, onHeight: (height: number) => void] {
  const [told, setTold] = useState<number | null>(null);
  const known = useBarControlSize() + useFloatingBottom() - useBottomInset();
  return [told ?? known, setTold];
}
