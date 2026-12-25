import { StyleSheet } from 'react-native';

import { Slide } from '@/ui/motion/Slide';
import { useBottomInset } from '@/ui/tabBar';
import { useTheme } from '@/ui/theme/useTheme';

import { useFloatingBottom } from './measures';

type Props = {
  /** What floats over it, above the home indicator, as `FloatingBar` tells it. */
  height: number;
  /** All that floated is gone (`FloatingBar`): it goes down with it, under the edge of the screen. */
  gone?: boolean;
};

/**
 * The end of what is seen of a page behind what floats at its bottom: it fades into the colour of the
 * page, whole at the lower edge of the controls, instead of stopping at a band (glass-bars design D3).
 * Right after the scroll view, before anything that floats: it is never over them.
 */
export function PageFade({ height, gone = false }: Props) {
  const { colors, spacing } = useTheme();
  const inset = useBottomInset();
  const edge = useFloatingBottom();
  const whole = inset + height + spacing.xxl;
  return (
    <Slide
      testID="page-fade"
      down={gone ? whole : 0}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.fade,
        {
          height: whole,
          backgroundImage: `linear-gradient(to top, ${colors.background} ${edge}px, ${colors.background}00)`,
        },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  fade: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
  },
});
