import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Badge } from './Badge';
import { Icon } from './Icon';
import { useIndentation } from './indentation';
import { itemCount } from './itemCount';
import { Unrolled } from './motion/Unrolled';
import { useTurned } from './motion/useTurned';
import { ThemedText } from './ThemedText';
import { useTheme } from './theme/useTheme';

type Props = {
  label: string;
  /** Its number of items, for a choice that has one. */
  count?: number;
  selected: boolean;
  onPress: () => void;
  /** How many categories are above it, for a row of their tree. */
  depth?: number;
  /** Where a subcategory is, read by VoiceOver after its name (`placeLabel`). */
  place?: string | null;
  /** Before the name: the icon of a category. */
  leading?: ReactNode;
  /** After the name: « Proposée », « Proposé ». */
  badge?: string;
  /** Muted, and does nothing (a sixth tag). */
  disabled?: boolean;
};

/** One choice of a sheet, with its number of items. Its check is drawn, and taken back. */
export function ChoiceRow({
  label,
  count,
  selected,
  onPress,
  depth = 0,
  place,
  leading,
  badge,
  disabled = false,
}: Props) {
  const theme = useTheme();
  const paddingLeft = useIndentation(depth);
  const { moves } = useTurned(selected, 'trace');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[label, place, badge, count === undefined ? null : itemCount(count)]
        .filter(Boolean)
        .join(', ')}
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        {
          gap: theme.spacing.md,
          minHeight: theme.sizes.target,
          paddingVertical: theme.spacing.md,
          paddingRight: theme.spacing.lg,
          paddingLeft,
          borderBottomColor: theme.colors.border,
          backgroundColor: pressed ? theme.colors.border : theme.colors.surface,
        },
      ]}
    >
      {leading}
      <ThemedText
        weight={selected ? 'semibold' : 'regular'}
        color={disabled ? 'textMuted' : 'text'}
        style={styles.label}
      >
        {label}
      </ThemedText>
      {badge === undefined ? null : <Badge label={badge} color="warning" />}
      {count === undefined ? null : (
        <ThemedText size="callout" color="textMuted">
          {String(count)}
        </ThemedText>
      )}
      <View style={{ minWidth: theme.spacing.xl }}>
        <Unrolled there={selected}>
          {selected || moves ? <Icon name="checkmark" size="body" color="accent" /> : null}
        </Unrolled>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    alignItems: 'center',
    flexDirection: 'row',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  label: {
    flex: 1,
  },
});
