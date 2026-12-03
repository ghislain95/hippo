import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/ui/Icon';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

type Props = {
  label: string;
  selected?: boolean;
  /** Opens a sheet instead of changing a filter. */
  opensSheet?: boolean;
  onPress: () => void;
};

/** A filter of the library: its target is 44 points high, its pill less. */
export function Chip({ label, selected = false, opensSheet = false, onPress }: Props) {
  const theme = useTheme();
  const color = selected ? theme.onAccent : theme.colors.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      accessibilityHint={
        opensSheet ? 'Ouvre la liste des choix' : selected ? 'Retire ce filtre' : undefined
      }
      onPress={onPress}
      style={[styles.target, { minHeight: theme.sizes.target }]}
    >
      {({ pressed }) => (
        <View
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
            },
          ]}
        >
          <ThemedText size="callout" style={{ color }}>
            {label}
          </ThemedText>
          {selected ? <Icon name="xmark" tintColor={color} /> : null}
          {opensSheet ? <Icon name="chevron.down" /> : null}
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  target: {
    justifyContent: 'center',
  },
  pill: {
    alignItems: 'center',
    flexDirection: 'row',
    borderWidth: StyleSheet.hairlineWidth,
  },
});
