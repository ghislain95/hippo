import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { Icon } from './Icon';
import { Pressable } from './motion/Pressable';
import { Turned } from './motion/Turned';
import { useTheme } from './theme/useTheme';

type Props = {
  /** What it creates or adds, read by VoiceOver: « Nouvelle catégorie ». */
  label: string;
  onPress: () => void;
  /** Greyed, and does nothing. */
  disabled?: boolean;
};

/** The plus beside a title, which creates or adds one of what is under it. */
export function PlusButton({ label, onPress, disabled = false }: Props) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      drop={null}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        {
          minWidth: theme.sizes.target,
          minHeight: theme.sizes.target,
          opacity: pressed ? 0.6 : 1,
        },
      ]}
    >
      <Turned face={disabled} solid>
        <View
          testID="plus-disc"
          style={{
            padding: theme.spacing.sm,
            borderRadius: theme.radius.pill,
            backgroundColor: disabled ? theme.colors.border : theme.colors.action,
          }}
        >
          <Icon
            name="plus"
            size="callout"
            tintColor={disabled ? theme.colors.textMuted : theme.onAction}
          />
        </View>
      </Turned>
    </Pressable>
  );
}

/** How wide and high it is drawn, for a line that keeps its room: its disc grows with the text. */
export function usePlusSize(): number {
  const { sizes, spacing, textSizes } = useTheme();
  const { fontScale } = useWindowDimensions();
  return Math.max(sizes.target, textSizes.callout * fontScale + 2 * spacing.sm);
}

const styles = StyleSheet.create({
  button: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
