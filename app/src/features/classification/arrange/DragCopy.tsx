import { memo } from 'react';
import { Animated, StyleSheet, View } from 'react-native';

import { CategoryIcon } from '@/ui/CategoryIcon';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

/** A quarter, as the two last digits of `#RRGGBBAA`. */
const SHADOW_ALPHA = '40';

type Props = {
  /** Where it ends, from the top of the view around the list. */
  bottom: Animated.Value;
  /** Null while nothing is dragged: the layer stays, so that its value is never detached. */
  name: string | null;
  icon: string;
  colour: string;
};

/**
 * The copy of the row dragged, above the finger, so that the name it is dropped on stays readable
 * (category-order design D10). Drawn once a drag: only its native value changes.
 */
export const DragCopy = memo(function DragCopy({ bottom, name, icon, colour }: Props) {
  const theme = useTheme();
  // The darkest token of each theme.
  const shade = theme.scheme === 'dark' ? theme.colors.background : theme.colors.text;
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
        <View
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
              boxShadow: [
                {
                  offsetX: 0,
                  offsetY: theme.spacing.sm,
                  blurRadius: theme.spacing.xl,
                  color: `${shade}${SHADOW_ALPHA}`,
                },
              ],
            },
          ]}
        >
          <CategoryIcon icon={icon} colour={colour} depth={0} />
          <ThemedText style={styles.name}>{name}</ThemedText>
        </View>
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
