import { memo, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';

import { MAX_TINT } from '@/ui/colour';
import { useIndentation } from '@/ui/indentation';
import { useTheme } from '@/ui/theme/useTheme';

import type { Mark } from './dropAt';

type Props = { scrolled: Animated.Value; mark: Mark | null };

/**
 * Where the row dragged would go: a line between two rows, a frame on one. Above the copy, in a
 * layer that the native side moves with the list (category-order design D9).
 */
export const DropMark = memo(function DropMark({ scrolled, mark }: Props) {
  // One node for good: another at each place would detach the native one, and the mark would jump.
  const [rise] = useState(() => Animated.multiply(scrolled, -1));
  return (
    <Animated.View
      pointerEvents="none"
      accessibilityElementsHidden
      style={[styles.layer, styles.wide, { transform: [{ translateY: rise }] }]}
    >
      {mark === null ? null : mark.kind === 'line' ? (
        <Line y={mark.y} depth={mark.depth} />
      ) : (
        <Frame y={mark.y} height={mark.height} />
      )}
    </Animated.View>
  );
});

function Line({ y, depth }: { y: number; depth: number }) {
  const theme = useTheme();
  const start = useIndentation(depth);
  return (
    <View
      testID="arrange-line"
      style={[
        styles.layer,
        {
          top: y - theme.sizes.thinBar / 2,
          left: theme.spacing.lg + start,
          right: theme.spacing.lg,
          height: theme.sizes.thinBar,
          borderRadius: theme.radius.pill,
          backgroundColor: theme.colors.accent,
        },
      ]}
    />
  );
}

function Frame({ y, height }: { y: number; height: number }) {
  const theme = useTheme();
  return (
    <View
      testID="arrange-frame"
      style={[
        styles.layer,
        styles.frame,
        {
          top: y,
          height,
          left: theme.spacing.lg,
          right: theme.spacing.lg,
          borderRadius: theme.radius.control,
          borderColor: theme.colors.accent,
          borderWidth: theme.spacing.xxs,
        },
      ]}
    >
      <View style={[styles.tint, { backgroundColor: theme.colors.accent }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  layer: {
    position: 'absolute',
  },
  wide: {
    left: 0,
    right: 0,
    top: 0,
  },
  frame: {
    overflow: 'hidden',
  },
  // Light enough for the name under it to keep its contrast.
  tint: {
    flex: 1,
    opacity: MAX_TINT,
  },
});
