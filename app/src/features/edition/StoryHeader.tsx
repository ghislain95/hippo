import type { Ref } from 'react';
import { StyleSheet, View, type ViewInstance } from 'react-native';

import { followMark } from '@/features/follow/view';
import { useFollows } from '@/features/offline/useFollows';
import { Icon } from '@/ui/Icon';
import { menuAccessibility, type SpokenAction } from '@/ui/menuAccessibility';
import { ThemedText } from '@/ui/ThemedText';
import { Title } from '@/ui/Title';
import { useTheme } from '@/ui/theme/useTheme';

import { sectionOf } from './navigation';
import type { Edition, EditionStory } from './stories';
import { overlineOf, storyTexts, type OverlinePart } from './texts';

type Props = {
  story: EditionStory;
  edition: Edition;
  /** « Pas pour moi » was done to it, here or on the other iPhone: it says so first. */
  dismissed: boolean;
  /** What VoiceOver does from the title: the ways to the neighbours. */
  actions: readonly SpokenAction[];
  /** The title, which VoiceOver goes to once its card has come in front. */
  ref?: Ref<ViewInstance>;
};

/**
 * The head of the card of an event (RG-117, RG-118, RG-122, RG-133, news-cards design D4, D14): its
 * overline, as its line has it, then its whole title, a header. The title is a view: React Native
 * (0.88) gives a text no custom action (`ItemTitle`).
 */
export function StoryHeader({ story, edition, dismissed, actions, ref }: Props) {
  const theme = useTheme();
  const { value: follows } = useFollows();
  const section = sectionOf(edition, story);
  const step = section.step ? followMark(edition, story, follows ?? null) : null;
  const overline: OverlinePart[] = [
    ...(dismissed ? [{ text: storyTexts.dismissed, colour: 'textMuted' as const }] : []),
    ...overlineOf(story, { tech: section.tech, first: section.first }, step),
  ];
  return (
    <View style={{ gap: theme.spacing.xs }}>
      {overline.length === 0 ? null : (
        <View style={[styles.overline, { gap: theme.spacing.xs }]}>
          {dismissed ? <Icon name="eye.slash" size="caption" /> : null}
          <ThemedText
            testID="story-overline"
            size="caption"
            weight="semibold"
            style={styles.overlineText}
          >
            {overline.map(({ text, colour }, index) => (
              <ThemedText key={text} size="caption" weight="semibold" color={colour}>
                {index === 0 ? text : ` · ${text}`}
              </ThemedText>
            ))}
          </ThemedText>
        </View>
      )}
      <View
        ref={ref}
        accessible
        accessibilityRole="header"
        accessibilityLabel={story.title}
        {...menuAccessibility(actions)}
      >
        <Title size="heading">{story.title}</Title>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overline: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  overlineText: {
    flexShrink: 1,
  },
});
