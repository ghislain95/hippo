import { StyleSheet, View } from 'react-native';

import { RollingNumber } from '@/ui/motion/RollingNumber';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { PENDING_LABEL, PENDING_VALUE } from './texts';

type Props = {
  label: string;
  value: string;
  /** The number `value` starts with, when it is one: it rolls to the next. */
  count?: number;
};

/** One line of a section of Réglages, read as a whole; a value not known yet is read « en attente ». */
export function SettingsRow({ label, value, count }: Props) {
  const theme = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={`${label} : ${value === PENDING_VALUE ? PENDING_LABEL : value}`}
      style={[
        styles.row,
        {
          columnGap: theme.spacing.md,
          minHeight: theme.sizes.target,
          paddingHorizontal: theme.spacing.lg,
          paddingVertical: theme.spacing.md,
        },
      ]}
    >
      <ThemedText>{label}</ThemedText>
      {count === undefined ? (
        <ThemedText color="textMuted">{value}</ThemedText>
      ) : (
        <RollingNumber color="textMuted" value={count} after={value.slice(String(count).length)} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
});
