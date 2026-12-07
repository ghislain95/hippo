import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { PENDING_LABEL, PENDING_VALUE } from './texts';

type Props = {
  label: string;
  value: string;
};

/** One line of a section of Réglages, read as a whole; a value not known yet is read « en attente ». */
export function SettingsRow({ label, value }: Props) {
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
      <ThemedText color="textMuted">{value}</ThemedText>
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
