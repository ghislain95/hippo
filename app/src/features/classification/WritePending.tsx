import { useEffect } from 'react';
import { AccessibilityInfo, ActivityIndicator, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

type Props = {
  pending: boolean;
  /** What is said while it waits; « Envoi au serveur… » by default. */
  text?: string;
};

const TEXT = 'Envoi au serveur…';

/**
 * « Envoi au serveur… » while a management write waits for its answer (explore design D6), also
 * announced by VoiceOver (a live region is Android only).
 */
export function WritePending({ pending, text = TEXT }: Props) {
  const theme = useTheme();
  useEffect(() => {
    if (pending) {
      AccessibilityInfo.announceForAccessibility(text);
    }
  }, [pending, text]);

  if (!pending) {
    return null;
  }
  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLabel={text}
      style={[styles.line, { gap: theme.spacing.sm }]}
    >
      <ActivityIndicator size="small" color={theme.colors.textMuted} />
      <ThemedText size="caption" color="textMuted">
        {text}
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
