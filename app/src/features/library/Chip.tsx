import { Pressable, StyleSheet, View } from 'react-native';

import { Icon, type IconName } from '@/ui/Icon';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

type Props = {
  label: string;
  onPress: () => void;
  selected?: boolean;
  /** What VoiceOver reads when the label is not a sentence (« Java & Spring 3 »). */
  accessibilityLabel?: string;
  hint?: string;
  /** Before its label. */
  icon?: IconName;
  /** A press removes it: a cross after its label. */
  removable?: boolean;
  testID?: string;
};

/** A chip above a list: its target is 44 points high, its pill less. */
export function Chip({
  label,
  onPress,
  selected = false,
  accessibilityLabel = label,
  hint,
  icon,
  removable = false,
  testID,
}: Props) {
  const theme = useTheme();
  const color = selected ? theme.onAccent : theme.colors.text;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected }}
      accessibilityHint={hint}
      onPress={onPress}
      style={[styles.target, { minWidth: theme.sizes.target, minHeight: theme.sizes.target }]}
    >
      {({ pressed }) => (
        <View
          testID="chip-pill"
          style={[
            styles.pill,
            {
              gap: theme.spacing.xs,
              paddingHorizontal: theme.spacing.md,
              paddingVertical: theme.spacing.sm,
              borderRadius: theme.radius.pill,
              borderColor: selected ? theme.colors.accent : theme.colors.border,
              backgroundColor: selected
                ? theme.colors.accent
                : pressed
                  ? theme.colors.border
                  : theme.colors.surface,
              // Filled, it has no other colour to take: as a primary button.
              opacity: selected && pressed ? 0.8 : 1,
            },
          ]}
        >
          {icon === undefined ? null : <Icon name={icon} tintColor={color} />}
          <ThemedText size="callout" style={[styles.label, { color }]}>
            {label}
          </ThemedText>
          {removable ? <Icon name="xmark" tintColor={color} /> : null}
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  target: {
    justifyContent: 'center',
    maxWidth: '100%',
  },
  pill: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
  label: {
    flexShrink: 1,
  },
});
