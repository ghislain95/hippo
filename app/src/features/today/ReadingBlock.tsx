import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useOpenLibrary } from '@/features/library/openLibrary';
import type { LibraryEntry } from '@/features/offline/queries';
import { DEFAULT_GESTURES, useGestures } from '@/features/offline/useGestures';
import { InkStroke } from '@/ui/art/InkStroke';
import { ThreadGap } from '@/ui/art/InkThread';
import { ElasticReveal } from '@/ui/motion/ElasticReveal';
import { RevealColumn } from '@/ui/motion/Reveal';
import type { ScrollPosition } from '@/ui/motion/scroll';
import { STROKE_ROOM } from '@/ui/motion/stroke';
import { ThemedText } from '@/ui/ThemedText';
import { Title } from '@/ui/Title';
import { useTheme } from '@/ui/theme/useTheme';

import { REST_MS } from './CardButtons';
import { ClosingRoom } from './ClosingRoom';
import { ReadingPile } from './ReadingPile';
import { useReadingPile, type ReadingPileState } from './useReadingPile';

const TITLE = 'À lire';

type Props = {
  entries: readonly LibraryEntry[];
  /** The number of items to read of the library. */
  total: number;
  /** How far the page is scrolled. */
  position: ScrollPosition;
};

/**
 * « À lire » (RG-100): the newest items ready to read, as a pile of cards (`ReadingPile`), and the list of
 * all of them, with the thread above it; nothing at all without an item. Always mounted by Aujourd'hui: the
 * last card may come back by « Annuler », with VoiceOver's focus. The cards swipe by the setting of
 * « À lire » (RG-137), never by the edition's. The block enters its title first, then its pile (today-scene
 * design D11).
 */
export function ReadingBlock({ entries, total, position }: Props) {
  const theme = useTheme();
  const openLibrary = useOpenLibrary();
  const gestures = useGestures('item').value ?? DEFAULT_GESTURES.item;
  const pile = useReadingPile(entries);
  const { rests, rest } = useRest(pile, entries);
  const [height, setHeight] = useState<number | null>(null);

  return (
    <>
      {entries.length === 0 ? null : (
        <>
          <ThreadGap gap="lg" />
          <RevealColumn
            testID="today-reading"
            onLayout={({ nativeEvent }) => setHeight(nativeEvent.layout.height)}
            // A touch then goes to the screen behind, which still scrolls. Always a view for iOS, which
            // would otherwise make it and take it away each time.
            pointerEvents={rests ? 'none' : 'auto'}
            collapsable={false}
            style={{ gap: theme.spacing.md }}
          >
            <ElasticReveal
              testID="reading-head"
              style={[styles.header, { columnGap: theme.spacing.md }]}
            >
              {/* As much above the title as its stroke takes under it: « Tout voir » stays level with it. */}
              <View style={{ paddingTop: STROKE_ROOM }}>
                <View accessible accessibilityRole="header" accessibilityLabel={TITLE}>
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
            </ElasticReveal>
            <ReadingPile pile={pile} gestures={gestures} position={position} onButton={rest} />
          </RevealColumn>
        </>
      )}
      <ClosingRoom there={entries.length > 0} height={height} />
    </>
  );
}

/**
 * Whether the block rests: from a press of the button of an action, for `REST_MS`. The next card is right
 * under the finger, and a second touch would act on the wrong item, or undo the first. So too when a
 * newer item comes in front of the one a finger was about to touch; not when that one is gone, for the fiche
 * that was just closed may be the reason, and the next card is touched at once.
 */
function useRest({ item, focus }: ReadingPileState, entries: readonly LibraryEntry[]) {
  const [rests, setRests] = useState(false);
  const [last, setLast] = useState(item);
  if (item !== last) {
    setLast(item);
    // Without a focus to give, it is not the user who changed it.
    if (focus === null && entries.some(({ summary }) => summary.id === last)) {
      setRests(true);
    }
  }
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
