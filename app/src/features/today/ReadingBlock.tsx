import { Pressable, StyleSheet, View } from 'react-native';

import { useOpenLibrary } from '@/features/library/openLibrary';
import type { LibraryEntry } from '@/features/offline/queries';
import { DEFAULT_GESTURES, useGestures } from '@/features/offline/useGestures';
import { ThemedText } from '@/ui/ThemedText';
import { useLineFocus } from '@/ui/useLineFocus';
import { useReducedMotion } from '@/ui/useReducedMotion';
import { useTheme } from '@/ui/theme/useTheme';

import { ItemCard } from './ItemCard';

const TITLE = 'À lire';

type Props = {
  entries: LibraryEntry[];
  /** The number of items to read of the library. */
  total: number;
};

/**
 * « À lire » (RG-100): the newest items ready to read, and the list of all of them. Each card swipes
 * by the setting of « À lire » (RG-137), never by the edition's; once one leaves, VoiceOver's focus
 * goes to the card that took its place, or to the title (reading-gestures design D8).
 */
export function ReadingBlock({ entries, total }: Props) {
  const theme = useTheme();
  const openLibrary = useOpenLibrary();
  const gestures = useGestures('item').value ?? DEFAULT_GESTURES.item;
  const reducedMotion = useReducedMotion();
  // An item id holds no space.
  const { lines, leftAt, endLine } = useLineFocus(
    entries.map(({ summary }) => summary.id),
    null,
  );

  return (
    <View style={{ gap: theme.spacing.md }}>
      <View style={[styles.header, { columnGap: theme.spacing.md }]}>
        <View ref={endLine} accessible accessibilityRole="header" accessibilityLabel={TITLE}>
          <ThemedText size="subheading" weight="bold">
            {TITLE}
          </ThemedText>
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={() => openLibrary({ kind: 'toRead' })}
          style={({ pressed }) => [
            styles.all,
            { minHeight: theme.sizes.target, opacity: pressed ? 0.6 : 1 },
          ]}
        >
          <ThemedText size="callout" color="accent">
            {`Tout voir (${total})`}
          </ThemedText>
        </Pressable>
      </View>
      {entries.map((entry, index) => (
        <ItemCard
          // Keyed by id: the item that comes up never inherits a swipe (design D11).
          key={entry.summary.id}
          ref={lines[index]}
          entry={entry}
          gestures={gestures}
          reducedMotion={reducedMotion}
          onLeft={leftAt[index]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  all: {
    justifyContent: 'center',
  },
});
