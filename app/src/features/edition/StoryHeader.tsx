import type { Ref } from 'react';
import { View, type ViewInstance } from 'react-native';

import { followMark } from '@/features/follow/view';
import { useFollows } from '@/features/offline/useFollows';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { sectionOf } from './navigation';
import type { Edition, EditionStory } from './stories';
import { overlineOf } from './texts';

type Props = {
  story: EditionStory;
  edition: Edition;
  /** The title, which VoiceOver reaches after « Précédente » or « Suivante ». */
  ref?: Ref<ViewInstance>;
};

/**
 * The top of the screen of an event (RG-117, RG-118, RG-122, edition-redesign design D11): its
 * overline, as its line has it, then its whole title, a header.
 */
export function StoryHeader({ story, edition, ref }: Props) {
  const theme = useTheme();
  const { value: follows } = useFollows();
  const section = sectionOf(edition, story);
  const step = section.step ? followMark(edition, story, follows ?? null) : null;
  const overline = overlineOf(story, { tech: section.tech, first: section.first }, step);
  return (
    <View style={{ gap: theme.spacing.xs }}>
      {overline.length === 0 ? null : (
        <ThemedText testID="story-overline" size="caption" weight="semibold">
          {overline.map(({ text, colour }, index) => (
            <ThemedText key={text} size="caption" weight="semibold" color={colour}>
              {index === 0 ? text : ` · ${text}`}
            </ThemedText>
          ))}
        </ThemedText>
      )}
      <View ref={ref} accessible accessibilityRole="header" accessibilityLabel={story.title}>
        <ThemedText size="heading" weight="bold">
          {story.title}
        </ThemedText>
      </View>
    </View>
  );
}
