import { StyleSheet, View } from 'react-native';

import type { KeptPages } from '@/features/offline/useKept';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import type { Edition } from './stories';
import { StoryRow } from './StoryRow';
import { followedTexts, quietLine } from './texts';

type Props = {
  edition: Edition;
  reducedMotion: boolean;
  pages: KeptPages | null;
};

/**
 * « Tu suis » (RG-129, news-follow design D14): the next steps of the followed events, all of them,
 * then how many followed events stayed quiet, or that the AI could not look. Nothing when there is
 * neither, and nothing of an edition of a server older than the follows.
 */
export function FollowedSection({ edition, reducedMotion, pages }: Props) {
  const theme = useTheme();
  const steps = edition.followed ?? [];
  const quiet = quietLine(edition.followed_quiet, steps.length);
  if (steps.length === 0 && quiet === null) {
    return null;
  }
  return (
    <View testID="followed-section" style={{ gap: theme.spacing.sm }}>
      <ThemedText size="subheading" weight="bold" accessibilityRole="header">
        {followedTexts.title}
      </ThemedText>
      {steps.length === 0 ? null : (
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
          {steps.map((story, index) => (
            <StoryRow
              // An edition never changes once made: the place of a step is its own.
              key={index}
              story={story}
              edition={edition}
              // `followed` does not tell the section of a step: one of Ta veille has its topic.
              tech={story.topic !== null}
              first={index === 0}
              front={false}
              reducedMotion={reducedMotion}
              pages={pages}
            />
          ))}
        </View>
      )}
      {quiet === null ? null : (
        <ThemedText
          size="callout"
          color="textMuted"
          style={{ paddingHorizontal: theme.spacing.xs }}
        >
          {quiet}
        </ThemedText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  group: {
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
});
