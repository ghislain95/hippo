import { memo } from 'react';
import { Animated, StyleSheet } from 'react-native';
import Reanimated from 'react-native-reanimated';

import { CategoryIcon } from '@/ui/CategoryIcon';
import { comingFrom } from '@/ui/motion/movements';
import { useShadow } from '@/ui/relief';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { useReducedMotion } from '@/ui/useReducedMotion';

type Props = {
  /** Where it ends, from the top of the view around the list. */
  bottom: Animated.Value;
  /** Null while nothing is dragged: the layer stays, so that its value is never detached. */
  name: string | null;
  icon: string;
  colour: string;
  /** How far under it the row it is taken from is, in points: it rises from there. */
  from: number;
};

/**
 * The copy of the row dragged, above the finger, so that the name it is dropped on stays readable
 * (category-order design D10). Drawn once a drag: only its native value changes.
 */
export const DragCopy = memo(function DragCopy({ bottom, name, icon, colour, from }: Props) {
  const theme = useTheme();
  const shadow = useShadow('held');
  const reducedMotion = useReducedMotion();
  return (
    <Animated.View
      pointerEvents="none"
      accessibilityElementsHidden
      style={[
        styles.layer,
        { left: theme.spacing.lg, right: theme.spacing.lg },
        { transform: [{ translateY: bottom }] },
      ]}
    >
      {name === null ? null : (
        <Reanimated.View
          testID="arrange-copy"
          style={[
            styles.copy,
            {
              gap: theme.spacing.md,
              minHeight: theme.sizes.shelf,
              paddingHorizontal: theme.spacing.lg,
              paddingVertical: theme.spacing.sm,
              borderRadius: theme.radius.card,
              backgroundColor: theme.colors.surface,
              // In the dark theme, where a shadow hardly shows, the border tells it apart.
              borderColor: theme.colors.border,
            },
            shadow,
            reducedMotion ? null : comingFrom('enter', from),
          ]}
        >
          <CategoryIcon icon={icon} colour={colour} depth={0} />
          <ThemedText style={styles.name}>{name}</ThemedText>
        </Reanimated.View>
      )}
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  // Without height: what it holds goes up from its value.
  layer: {
    height: 0,
    position: 'absolute',
    top: 0,
  },
  copy: {
    alignItems: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    bottom: 0,
    flexDirection: 'row',
    left: 0,
    position: 'absolute',
    right: 0,
  },
  name: {
    flexShrink: 1,
  },
});
