import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

/** A row of a bulleted list: its bullet, hidden from VoiceOver, then its text. */
export function BulletRow({ children }: { children: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={[styles.row, { gap: theme.spacing.sm }]}>
      <ThemedText color="textMuted" importantForAccessibility="no" accessibilityElementsHidden>
        •
      </ThemedText>
      <View style={styles.text}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
  },
  text: {
    flex: 1,
  },
});
