import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

type Props = {
  label: string;
  value: string;
};

/** One line of Réglages, read as a whole. */
export function SettingsRow({ label, value }: Props) {
  const theme = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={`${label} : ${value}`}
      style={[
        styles.row,
        {
          columnGap: theme.spacing.md,
          minHeight: theme.sizes.target,
          paddingVertical: theme.spacing.md,
          borderBottomColor: theme.colors.border,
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
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
});
