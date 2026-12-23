import { useEffect, useEffectEvent } from 'react';
import { AccessibilityInfo, ActivityIndicator, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

type Props = {
  pending: boolean;
  /** What is said while it waits; « Envoi au serveur… » by default. */
  text?: string;
  /** A second line, under it. */
  hint?: string | null;
};

export const SENDING = 'Envoi au serveur…';

/**
 * « Envoi au serveur… » while a management write waits for its answer (explore design D6), also
 * announced by VoiceOver (a live region is Android only): once for one wait, with the hint, even
 * when a sync changes the hint meanwhile.
 */
export function WritePending({ pending, text = SENDING, hint = null }: Props) {
  const theme = useTheme();
  const label = hint === null ? text : `${text} ${hint}`;
  const announce = useEffectEvent(() => AccessibilityInfo.announceForAccessibility(label));
  useEffect(() => {
    if (pending) {
      announce();
    }
  }, [pending]);

  if (!pending) {
    return null;
  }
  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLabel={label}
      style={[styles.line, { gap: theme.spacing.sm }]}
    >
      <ActivityIndicator size="small" color={theme.colors.textMuted} />
      <View style={styles.texts}>
        <ThemedText size="caption" color="textMuted">
          {text}
        </ThemedText>
        {hint === null ? null : (
          <ThemedText size="caption" color="textMuted">
            {hint}
          </ThemedText>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  line: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  texts: {
    flexShrink: 1,
  },
});
