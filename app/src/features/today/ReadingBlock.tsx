import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useOpenLibrary } from '@/features/library/openLibrary';
import type { LibraryEntry } from '@/features/offline/queries';
import { DEFAULT_GESTURES, useGestures } from '@/features/offline/useGestures';
import { InkStroke } from '@/ui/art/InkStroke';
import { Reveal, RevealColumn } from '@/ui/motion/Reveal';
import { STROKE_ROOM } from '@/ui/motion/stroke';
import { ThemedText } from '@/ui/ThemedText';
import { Title } from '@/ui/Title';
import { useLineFocus } from '@/ui/useLineFocus';
import { useReducedMotion } from '@/ui/useReducedMotion';
import { useTheme } from '@/ui/theme/useTheme';

import { REST_MS } from './CardButtons';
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
 * goes to the card that took its place, or to the title (reading-gestures design D8). The first card
 * is large. The block enters its title first, then card by card, each with its buttons: whole, it is
 * taller than the screen and would never enter (today-scene design D11).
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
  const { rests, rest } = useRest();

  return (
    <RevealColumn
      testID="today-reading"
      // A touch then goes to the screen behind, which still scrolls. Always a view for iOS, which
      // would otherwise make it and take it away each time.
      pointerEvents={rests ? 'none' : 'auto'}
      collapsable={false}
      style={{ gap: theme.spacing.md }}
    >
      <Reveal testID="reading-head" style={[styles.header, { columnGap: theme.spacing.md }]}>
        {/* As much above the title as its stroke takes under it: « Tout voir » stays level with it. */}
        <View style={{ paddingTop: STROKE_ROOM }}>
          <View ref={endLine} accessible accessibilityRole="header" accessibilityLabel={TITLE}>
            <Title size="subheading" rises="part">
              {TITLE}
            </Title>
          </View>
          <InkStroke />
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
      </Reveal>
      <RevealColumn testID="reading-cards" style={{ gap: theme.spacing.md }}>
        {entries.map((entry, index) => (
          // Keyed by id: the item that comes up never inherits a swipe (design D11).
          <Reveal key={entry.summary.id} testID="reading-part">
            <ItemCard
              ref={lines[index]}
              entry={entry}
              gestures={gestures}
              reducedMotion={reducedMotion}
              lead={index === 0}
              onButton={rest}
              onLeft={leftAt[index]}
            />
          </Reveal>
        ))}
      </RevealColumn>
    </RevealColumn>
  );
}

/**
 * Whether the block rests: from a press of a button, for `REST_MS`. The card that comes brings its own
 * buttons right under the finger, and a second touch would act on the wrong item, or undo the first.
 */
function useRest() {
  const [rests, setRests] = useState(false);
  const rest = useCallback(() => setRests(true), []);
  useEffect(() => {
    if (!rests) {
      return;
    }
    const timer = setTimeout(() => setRests(false), REST_MS);
    return () => clearTimeout(timer);
  }, [rests]);
  return { rests, rest };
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
