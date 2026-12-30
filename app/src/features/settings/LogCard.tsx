import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import type { SyncState } from '@/features/offline/sync';
import { useRequestSync } from '@/features/offline/useSyncState';
import { InkPattern } from '@/ui/art/InkPattern';
import { WAIT_WAVES } from '@/ui/art/WaitWave';
import { ON_WATER } from '@/ui/art/water';
import { categoryFill } from '@/ui/colour';
import { Pressable } from '@/ui/motion/Pressable';
import { RollingNumber } from '@/ui/motion/RollingNumber';
import { Turned } from '@/ui/motion/Turned';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { ThemedText } from '@/ui/ThemedText';
import { themeFor } from '@/ui/theme/theme';
import { useTheme } from '@/ui/theme/useTheme';
import { Title } from '@/ui/Title';
import { useNow } from '@/ui/useNow';

import { ActionSign } from './ActionSign';
import { logLine, logTexts, logTitle } from './logText';

type Props = {
  state: SyncState;
  /** How many items the copy holds; undefined until it answers. */
  items: number | undefined;
};

/** What is on the deep water is that of the dark theme, in both: an ivory button, ink on it. */
const { colors: onWater, onAction } = themeFor('dark');

/**
 * What the copy is worth (RG-97, bare-screens design D5): the surface at the head of Réglages, the same deep
 * water in both themes. What is wrong is said by its words, never by a colour alone.
 */
export function LogCard({ state, items }: Props) {
  const theme = useTheme();
  const large = useAccessibilityTextSize();
  const now = useNow('minute');
  const { fill, curves } = categoryFill(null);
  const title = logTitle(state.kind);
  const { count, words, label } = logLine(state, items, now);
  return (
    <View
      testID="log-card"
      style={[
        styles.card,
        {
          gap: theme.spacing.lg,
          padding: theme.spacing.lg,
          borderRadius: theme.radius.card,
          backgroundColor: fill,
        },
      ]}
    >
      {/* Made for a card, which one with very large texts outgrows. */}
      {large ? null : <InkPattern id="settings" on={curves} scale={1} />}
      <View accessible accessibilityLabel={`${title}. ${label}`} style={{ gap: theme.spacing.xs }}>
        <Turned face={title}>
          <Title size={large ? 'body' : 'heading'} style={styles.written}>
            {title}
          </Title>
        </Turned>
        {count === null ? (
          <ThemedText size="callout" style={styles.written}>
            {words}
          </ThemedText>
        ) : (
          <RollingNumber size="callout" style={styles.written} value={count} after={words} />
        )}
      </View>
      <SyncButton running={state.kind === 'syncing' || state.kind === 'resyncing'} />
    </View>
  );
}

function SyncButton({ running }: { running: boolean }) {
  const theme = useTheme();
  const { fontScale } = useWindowDimensions();
  // One long word, which its sign beside it would break.
  const stacked = useAccessibilityTextSize();
  const requestSync = useRequestSync();
  const [requested, setRequested] = useState(false);
  const busy = running || requested;

  const sync = () => {
    setRequested(true);
    void requestSync().then(() => setRequested(false));
  };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={logTexts.syncNow}
      accessibilityState={{ disabled: busy, busy }}
      disabled={busy}
      onPress={sync}
      drop={onAction}
      style={({ pressed }) => [
        styles.button,
        stacked ? null : styles.beside,
        {
          gap: stacked ? 0 : theme.spacing.sm,
          minHeight: theme.sizes.target,
          paddingHorizontal: theme.spacing.lg,
          paddingVertical: theme.spacing.sm,
          borderRadius: theme.radius.pill,
          backgroundColor: onWater.action,
          opacity: pressed ? 0.8 : 1,
        },
      ]}
    >
      <ActionSign
        icon="arrow.triangle.2.circlepath"
        busy={busy}
        colour={onAction}
        width={Math.max(theme.textSizes.subheading * fontScale, WAIT_WAVES.small.width)}
      />
      <ThemedText weight="semibold" style={[styles.words, { color: onAction }]}>
        {logTexts.sync}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    overflow: 'hidden',
  },
  written: {
    color: ON_WATER,
  },
  button: {
    alignItems: 'center',
    alignSelf: 'flex-start',
  },
  beside: {
    flexDirection: 'row',
  },
  words: {
    flexShrink: 1,
  },
});
