import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

/** What a group says when it holds nothing. */
export function EmptyRow({ text }: { text: string }) {
  const theme = useTheme();
  return (
    <View
      accessible
      accessibilityRole="text"
      style={[
        styles.row,
        {
          minHeight: theme.sizes.target,
          paddingHorizontal: theme.spacing.lg,
          paddingVertical: theme.spacing.md,
        },
      ]}
    >
      <ThemedText color="textMuted">{text}</ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    justifyContent: 'center',
  },
});
