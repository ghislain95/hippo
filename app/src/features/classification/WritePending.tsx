import { useEffect } from 'react';
import { AccessibilityInfo, ActivityIndicator, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

type Props = {
  pending: boolean;
};

const TEXT = 'Envoi au serveur…';

/**
 * « Envoi au serveur… » while a management write waits for its answer (explore design D6), also
 * announced by VoiceOver (a live region is Android only).
 */
export function WritePending({ pending }: Props) {
  const theme = useTheme();
  useEffect(() => {
    if (pending) {
      AccessibilityInfo.announceForAccessibility(TEXT);
    }
  }, [pending]);

  if (!pending) {
    return null;
  }
  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLabel={TEXT}
      style={[styles.line, { gap: theme.spacing.sm }]}
    >
      <ActivityIndicator size="small" color={theme.colors.textMuted} />
      <ThemedText size="caption" color="textMuted">
        {TEXT}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  line: {
    alignItems: 'center',
    flexDirection: 'row',
  },
});
