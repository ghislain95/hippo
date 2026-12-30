import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { Icon } from '@/ui/Icon';
import { transitionOf } from '@/ui/motion/movements';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { useTheme } from '@/ui/theme/useTheme';
import { useReducedMotion } from '@/ui/useReducedMotion';

import { RowTexts, type RowContent } from './RowTexts';

type Props = RowContent & {
  label: string;
  ticked: boolean;
  onPress: () => void;
  /** Its change waits for the server. */
  waiting?: boolean;
  leading?: ReactNode;
};

/** A topic or a source with its tick: the whole row is the target. */
export function TickRow({
  label,
  ticked,
  onPress,
  waiting = false,
  leading,
  disabled = false,
  ...texts
}: Props) {
  const theme = useTheme();
  // At the accessibility sizes, the tick goes under the name, which keeps its words whole.
  const large = useAccessibilityTextSize();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked: ticked, disabled, busy: waiting }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        large ? styles.column : styles.row,
        {
          gap: large ? theme.spacing.sm : theme.spacing.md,
          minHeight: theme.sizes.target,
          paddingHorizontal: theme.spacing.lg,
          paddingVertical: theme.spacing.md,
          backgroundColor: pressed ? theme.colors.border : undefined,
        },
      ]}
    >
      {leading}
      <RowTexts {...texts} disabled={disabled} />
      <Tick ticked={ticked} disabled={disabled} />
    </Pressable>
  );
}

const transition = transitionOf('turn', ['transform', 'opacity']);

/** The disc with its check, which grows over the empty circle. */
function Tick({ ticked, disabled }: { ticked: boolean; disabled: boolean }) {
  const pace = useReducedMotion() ? null : transition;
  return (
    <View>
      <Animated.View style={[{ opacity: ticked ? 0 : 1 }, pace]}>
        <Icon name="circle" size="subheading" color="textMuted" />
      </Animated.View>
      <Animated.View
        testID="tick"
        style={[
          StyleSheet.absoluteFill,
          { opacity: ticked ? 1 : 0, transform: [{ scale: ticked ? 1 : 0.5 }] },
          pace,
        ]}
      >
        <Icon
          name="checkmark.circle.fill"
          size="subheading"
          color={disabled ? 'textMuted' : 'accent'}
        />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  column: {
    alignItems: 'flex-start',
  },
});
