import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { syncLineText } from '@/features/offline/syncLineText';
import { useSyncState } from '@/features/offline/useSyncState';
import { WaitWave } from '@/ui/art/WaitWave';
import { FoldRows } from '@/ui/motion/FoldRows';
import { ThemedText } from '@/ui/ThemedText';
import type { ColorName } from '@/ui/theme/theme';
import { useTheme } from '@/ui/theme/useTheme';
import { useNow } from '@/ui/useNow';

import type { SyncStateKind } from './sync';

const dots: Partial<Record<SyncStateKind, ColorName>> = {
  offline: 'textMuted',
  tokenRefused: 'danger',
  failed: 'danger',
  unavailable: 'danger',
};

/** How long a sync goes on before it is said: said and gone at each opening, it would move the page. */
const LASTS_MS = 2_000;

/** What the line says of the sync; null when it says nothing. */
export type SaidSync = { kind: SyncStateKind; text: string };

/**
 * What the line of the sync says (today-pile design D6): nothing while the copy is up to date. A sync is
 * said once it lasts, the line staying what it was until then, or at once when the copy was never synced:
 * there is nothing else to see.
 */
export function useSaidSync(): SaidSync | null {
  const state = useSyncState();
  const now = useNow();
  const run = state.kind === 'syncing' && state.lastSuccessMs !== null ? state.run : undefined;
  const startedAt = run?.startedAt ?? null;
  /** When the sync that is known to last started: a screen opened meanwhile says it from its first image. */
  const [lasting, setLasting] = useState(() =>
    startedAt !== null && leftOf(startedAt) === 0 ? startedAt : null,
  );
  useEffect(() => {
    if (startedAt === null) {
      return;
    }
    const timer = setTimeout(() => setLasting(startedAt), leftOf(startedAt));
    return () => clearTimeout(timer);
  }, [startedAt]);

  const said = run !== undefined && lasting !== startedAt ? run.before : state;
  const text = syncLineText(said, now);
  return text === null ? null : { kind: said.kind, text };
}

/** How long before a sync that started then is said. */
const leftOf = (startedAt: number) => Math.max(0, startedAt + LASTS_MS - performance.now());

/**
 * The line that says what the copy is worth, on each tab (RG-97), only when something is sent, waits or
 * fails. It follows the sync alone, so that a list is not drawn again after each page. It unfolds as it
 * comes, and one that says something else takes the place of the one before.
 */
export function SyncLine() {
  const theme = useTheme();
  const said = useSaidSync();
  return (
    <FoldRows gap={theme.spacing.lg}>
      {said === null ? null : <SyncLineOf key={said.kind} {...said} />}
    </FoldRows>
  );
}

/** The line itself, for what is written beside it (`ShoppingScreen`). */
export function SyncLineOf({ kind, text }: SaidSync) {
  const theme = useTheme();
  const dot = dots[kind];
  return (
    <View style={[styles.line, { gap: theme.spacing.sm }]} accessible accessibilityRole="text">
      {dot === undefined ? (
        <WaitWave colour={theme.colors.textMuted} />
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
