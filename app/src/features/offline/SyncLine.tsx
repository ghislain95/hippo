import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { syncLineText } from '@/features/offline/syncLineText';
import { useSyncStarted, useSyncState } from '@/features/offline/useSyncState';
import { ThemedText } from '@/ui/ThemedText';
import type { ColorName } from '@/ui/theme/theme';
import { useTheme } from '@/ui/theme/useTheme';
import { useNow } from '@/ui/useNow';

import type { SyncStateKind } from './sync';

const dots: Partial<Record<SyncStateKind, ColorName>> = {
  upToDate: 'success',
  offline: 'textMuted',
  tokenRefused: 'danger',
  failed: 'danger',
  unavailable: 'danger',
};

/**
 * The line that says what the copy is worth, on each tab (RG-97). It follows the sync alone, so
 * that a list is not drawn again after each page. « À jour » is not said before a sync has started: it
 * would only be what the copy remembered (library design D5).
 */
export function SyncLine() {
  const state = useSyncState();
  const started = useSyncStarted();
  const now = useNow();
  const theme = useTheme();
  const text = started || state.kind !== 'upToDate' ? syncLineText(state, now) : null;

  if (text === null) {
    return null;
  }
  const dot = dots[state.kind];
  return (
    <View style={[styles.line, { gap: theme.spacing.sm }]} accessible accessibilityRole="text">
      {dot === undefined ? (
        <ActivityIndicator size="small" color={theme.colors.textMuted} />
      ) : (
        <View
          style={{
            width: theme.sizes.dot,
            height: theme.sizes.dot,
            borderRadius: theme.radius.pill,
            backgroundColor: theme.colors[dot],
          }}
        />
      )}
      <ThemedText size="caption" color="textMuted" style={styles.text}>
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
  text: {
    flexShrink: 1,
  },
});
