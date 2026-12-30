import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { closeOf } from '@/features/offline/editions';
import { stateOf, type StoryStates } from '@/features/offline/useEditions';
import type { EditionGestures } from '@/features/offline/useGestures';
import type { KeptPages } from '@/features/offline/useKept';
import { Fold } from '@/ui/motion/Fold';
import { ThemedText } from '@/ui/ThemedText';
import { Title } from '@/ui/Title';
import { useLineFocus } from '@/ui/useLineFocus';
import { useTheme } from '@/ui/theme/useTheme';

import { useOpenCards } from './cardInFront';
import { CloseLine } from './CloseLine';
import { DismissedLine } from './DismissedLine';
import type { Lines } from './lines';
import { storyKey } from './navigation';
import { lineKey, surplusOf, type Edition, type EditionStory } from './stories';
import { StoryRow } from './StoryRow';
import { StoryRows } from './StoryRows';
import { editionTexts, seeOthers } from './texts';

/** How many events a section shows before « Voir les N autres » (RG-122). */
const SHOWN = { general: 6, tech: 4 } as const;

type Props = {
  of: keyof typeof SHOWN;
  stories: EditionStory[];
  /** The edition they are of, for « Suivre » (news-follow design D14) and the marks. */
  edition: Edition;
  states: StoryStates;
  gestures: EditionGestures;
  reducedMotion: boolean;
  pages: KeptPages | null;
  lines: Lines;
};

/**
 * A section of an edition (RG-122, RG-133, edition-redesign design D12, today-scene design D10):
 * its title, then on the page its events but those dismissed, the first of « Actualités » leading,
 * its surplus folded, until its button is touched or one of them is read in its card, then how many
 * are dismissed and « Revoir », then how many the AI set aside as close to a dismissal and « Voir »
 * (RG-140, dismiss-learns design D8); empty, it says so, its close line kept.
 */
export function EditionSection({
  of,
  stories,
  edition,
  states,
  gestures,
  reducedMotion,
  pages,
  lines: drawn,
}: Props) {
  const theme = useTheme();
  /** What showed its others: their button, or the card of one of them. */
  const [whole, setWhole] = useState<'button' | 'card' | null>(null);
  const texts = editionTexts[of];
  const kept = stories.filter((story) => !stateOf(states, story).dismissed);
  const dismissed = stories.filter((story) => stateOf(states, story).dismissed);
  // The six shown are six not dismissed.
  const surplus = whole !== null ? 0 : surplusOf(kept.length, SHOWN[of]);
  const shown = surplus === 0 ? kept : kept.slice(0, SHOWN[of]);
  const folded = kept.slice(shown.length).map((story) => storyKey(edition, story));
  const readsFolded = useOpenCards(
    edition.made_at,
    (cards) => cards !== null && cards.stopped !== null && folded.includes(cards.stopped),
  );
  if (readsFolded) {
    // Set while drawing, as React advises: its line is there when the list is brought to it.
    setWhole('card');
  }
  /** Its cards are over it, and it is brought to their lines: nothing moves under them. */
  const covered = useOpenCards(edition.made_at, (cards) => cards !== null);
  const closes = closeOf(edition, of);
  const titlesOnly = stories.length > 0 && stories.every(({ sentences }) => sentences.length === 0);
  // VoiceOver stays on the card.
  const firstOther = whole === 'button' ? SHOWN[of] : null;
  const { lines, leftAt, endLine } = useLineFocus(shown.map(lineKey), firstOther);

  return (
    <View style={{ gap: theme.spacing.sm }}>
      <View style={{ gap: theme.spacing.xxs }}>
        <Title size="subheading" accessibilityRole="header" rises="part">
          {texts.title}
        </Title>
        {titlesOnly ? (
          <ThemedText size="caption" color="textMuted">
            {editionTexts.titlesOnly}
          </ThemedText>
        ) : null}
        {stories.length === 0 ? (
          <ThemedText size="callout" color="textMuted">
            {texts.empty}
          </ThemedText>
        ) : null}
      </View>
      {stories.length === 0 && closes.length === 0 ? null : (
        <View>
          <StoryRows still={covered}>
            {shown.map((story, index) => (
              <StoryRow
                // An event is named by its id; an older server gives none, and its edition never
                // changes once made.
                key={lineKey(story, index)}
                ref={lines[index]}
                story={story}
                edition={edition}
                state={stateOf(states, story)}
                tech={of === 'tech'}
                first={index === 0}
                lead={of === 'general' && index === 0}
                pages={pages}
                gestures={gestures}
                reducedMotion={reducedMotion}
                lines={drawn}
                onDismissed={leftAt[index]}
              />
            ))}
          </StoryRows>
          <Fold open={surplus > 0} still={covered}>
            <Pressable
              accessibilityRole="button"
              onPress={() => setWhole('button')}
              style={({ pressed }) => [
                styles.others,
                {
                  minHeight: theme.sizes.target,
                  // Under the titles, past the place of their dot.
                  paddingLeft: theme.spacing.lg,
                  paddingVertical: theme.spacing.md,
                  borderTopColor: theme.colors.border,
                  backgroundColor: pressed ? theme.colors.border : undefined,
                },
              ]}
            >
              <ThemedText size="callout" color="accent">
                {seeOthers(surplus)}
              </ThemedText>
            </Pressable>
          </Fold>
          <Fold open={dismissed.length > 0} still={covered}>
            <DismissedLine
              ref={endLine}
              stories={dismissed}
              edition={edition}
              first={shown.length === 0}
              reducedMotion={reducedMotion}
            />
          </Fold>
          {closes.length === 0 ? null : (
            <CloseLine
              closes={closes}
              first={shown.length === 0 && dismissed.length === 0}
              reducedMotion={reducedMotion}
            />
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  others: {
    borderTopWidth: StyleSheet.hairlineWidth,
    justifyContent: 'center',
  },
});
