import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { closeOf } from '@/features/offline/editions';
import { stateOf, type StoryStates } from '@/features/offline/useEditions';
import type { EditionGestures } from '@/features/offline/useGestures';
import type { KeptPages } from '@/features/offline/useKept';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { CloseLine } from './CloseLine';
import { DismissedLine } from './DismissedLine';
import { surplusOf, type Edition, type EditionStory } from './stories';
import { StoryRow } from './StoryRow';
import { editionTexts, seeOthers } from './texts';
import { lineKey, useLineFocus } from './useLineFocus';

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
};

/**
 * A section of an edition (RG-122, RG-133, edition-redesign design D12): its title, one card of its
 * events but those dismissed, its surplus folded, then how many are dismissed and « Revoir », then
 * how many the AI set aside as close to a dismissal and « Voir » (RG-140, dismiss-learns design D8);
 * empty, it says so, its close line kept.
 */
export function EditionSection({
  of,
  stories,
  edition,
  states,
  gestures,
  reducedMotion,
  pages,
}: Props) {
  const theme = useTheme();
  const [whole, setWhole] = useState(false);
  const texts = editionTexts[of];
  const kept = stories.filter((story) => !stateOf(states, story).dismissed);
  const dismissed = stories.filter((story) => stateOf(states, story).dismissed);
  // The six shown are six not dismissed.
  const surplus = whole ? 0 : surplusOf(kept.length, SHOWN[of]);
  const shown = surplus === 0 ? kept : kept.slice(0, SHOWN[of]);
  const closes = closeOf(edition, of);
  const titlesOnly = stories.length > 0 && stories.every(({ sentences }) => sentences.length === 0);
  const { lines, dismissedAt, endLine } = useLineFocus(
    shown.map(lineKey),
    whole ? SHOWN[of] : null,
  );

  return (
    <View style={{ gap: theme.spacing.sm }}>
      <View style={{ gap: theme.spacing.xxs }}>
        <ThemedText size="subheading" weight="bold" accessibilityRole="header">
          {texts.title}
        </ThemedText>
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
        <View
          style={[
            styles.group,
            {
              borderRadius: theme.radius.card,
              borderColor: theme.colors.border,
              backgroundColor: theme.colors.surface,
            },
          ]}
        >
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
              pages={pages}
              gestures={gestures}
              reducedMotion={reducedMotion}
              onDismissed={dismissedAt[index]}
            />
          ))}
          {surplus === 0 ? null : (
            <Pressable
              accessibilityRole="button"
              onPress={() => setWhole(true)}
              style={({ pressed }) => [
                styles.others,
                {
                  minHeight: theme.sizes.target,
                  paddingHorizontal: theme.spacing.lg,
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
          )}
          {dismissed.length === 0 ? null : (
            <DismissedLine
              ref={endLine}
              stories={dismissed}
              edition={edition}
              first={shown.length === 0}
              reducedMotion={reducedMotion}
            />
          )}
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
  group: {
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  others: {
    borderTopWidth: StyleSheet.hairlineWidth,
    justifyContent: 'center',
  },
});
