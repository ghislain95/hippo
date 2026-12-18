import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { KeptPages } from '@/features/offline/useKept';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { useFocusWhen } from '@/ui/useFocusWhen';

import { surplusOf, type Edition, type EditionStory } from './stories';
import { StoryRow } from './StoryRow';
import { editionTexts, seeOthers } from './texts';

/** How many events a section shows before « Voir les N autres » (RG-122). */
const SHOWN = { general: 6, tech: 4 } as const;

type Props = {
  of: keyof typeof SHOWN;
  stories: EditionStory[];
  /** The edition they are of, for « Suivre » (news-follow design D14). */
  edition: Edition;
  reducedMotion: boolean;
  pages: KeptPages | null;
};

/** A section of an edition: its title, its events, its surplus folded; empty, it says so. */
export function EditionSection({ of, stories, edition, reducedMotion, pages }: Props) {
  const theme = useTheme();
  const [whole, setWhole] = useState(false);
  // The first of the others takes the place of the button that showed them.
  const firstOther = useFocusWhen(whole);
  const texts = editionTexts[of];
  const surplus = whole ? 0 : surplusOf(stories.length, SHOWN[of]);
  const shown = surplus === 0 ? stories : stories.slice(0, SHOWN[of]);
  const titlesOnly = stories.length > 0 && stories.every(({ sentences }) => sentences.length === 0);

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
      {stories.length === 0 ? null : (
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
              // An edition never changes once made: the place of an event is its own.
              key={index}
              ref={index === SHOWN[of] ? firstOther : undefined}
              story={story}
              edition={edition}
              tech={of === 'tech'}
              first={index === 0}
              reducedMotion={reducedMotion}
              pages={pages}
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
