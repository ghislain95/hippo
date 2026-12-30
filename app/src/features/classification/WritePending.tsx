import { useEffect, useEffectEvent } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';

import { WaitWave } from '@/ui/art/WaitWave';
import { ThemedText } from '@/ui/ThemedText';
import { themeFor } from '@/ui/theme/theme';
import { useTheme } from '@/ui/theme/useTheme';

import { useIsShown } from './useCloseSheet';

type Props = {
  pending: boolean;
  /** What is said while it waits; « Envoi au serveur… » by default. */
  text?: string;
  /** A second line, under it. */
  hint?: string | null;
  /** What it is on, when that is not the page: a night sky is dark in the light theme too. */
  ground?: 'light' | 'dark';
};

export const SENDING = 'Envoi au serveur…';

/**
 * « Envoi au serveur… » while a management write waits for its answer (explore design D6), also
 * announced by VoiceOver (a live region is Android only): once for one wait, with the hint, even
 * when a sync changes the hint meanwhile. By the screen shown alone: one under it may wait for the same.
 */
export function WritePending({ pending, text = SENDING, hint = null, ground }: Props) {
  const theme = useTheme();
  const { textMuted: color } = (ground === undefined ? theme : themeFor(ground)).colors;
  const label = hint === null ? text : `${text} ${hint}`;
  const isShown = useIsShown();
  const announce = useEffectEvent(() => {
    if (isShown()) {
      AccessibilityInfo.announceForAccessibility(label);
    }
  });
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
      <WaitWave colour={color} />
      <View style={styles.texts}>
        <ThemedText size="caption" style={{ color }}>
          {text}
        </ThemedText>
        {hint === null ? null : (
          <ThemedText size="caption" style={{ color }}>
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
