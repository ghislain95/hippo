import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/ui/Icon';
import { useIndentation } from '@/ui/indentation';
import { Unrolled } from '@/ui/motion/Unrolled';
import { useTurned } from '@/ui/motion/useTurned';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

type Props = {
  label: string;
  onPress: () => void;
  selected?: boolean;
  disabled?: boolean;
  /** Opens another view: a chevron at its end. */
  opens?: boolean;
  /** The first row of its group, without a line above it. */
  first?: boolean;
  /** How many categories are above it, for a row of their tree. */
  depth?: number;
  /** Where a subcategory is, read by VoiceOver after its name (`placeLabel`). */
  place?: string | null;
};

/** A choice of a sheet's group: its check mark tells it is chosen, drawn then and taken back. */
export function OptionRow({
  label,
  onPress,
  selected = false,
  disabled = false,
  opens = false,
  first = false,
  depth = 0,
  place,
}: Props) {
  const theme = useTheme();
  const paddingLeft = useIndentation(depth);
  const { moves } = useTurned(selected, 'trace');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[label, place].filter(Boolean).join(', ')}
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
          borderTopWidth: first ? 0 : StyleSheet.hairlineWidth,
          borderTopColor: theme.colors.border,
          backgroundColor: pressed ? theme.colors.border : theme.colors.surface,
        },
      ]}
    >
      <ThemedText color={disabled ? 'textMuted' : 'text'} style={styles.label}>
        {label}
      </ThemedText>
      <View style={{ minWidth: theme.spacing.xl }}>
        <Unrolled there={selected}>
          {selected || moves ? <Icon name="checkmark" size="body" color="accent" /> : null}
        </Unrolled>
        {opens && !selected && !moves ? <Icon name="chevron.right" size="body" /> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  label: {
    flex: 1,
  },
});
