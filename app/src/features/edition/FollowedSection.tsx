import { StyleSheet, View } from 'react-native';

import { stateOf, type StoryStates } from '@/features/offline/useEditions';
import type { EditionGestures } from '@/features/offline/useGestures';
import type { KeptPages } from '@/features/offline/useKept';
import { ThemedText } from '@/ui/ThemedText';
import { Title } from '@/ui/Title';
import { useLineFocus } from '@/ui/useLineFocus';
import { useTheme } from '@/ui/theme/useTheme';

import { lineKey, type Edition } from './stories';
import { DismissedLine } from './DismissedLine';
import { StoryRow } from './StoryRow';
import { followedTexts, quietLine } from './texts';

type Props = {
  edition: Edition;
  states: StoryStates;
  gestures: EditionGestures;
  reducedMotion: boolean;
  pages: KeptPages | null;
};

/**
 * « Tu suis » (RG-129, news-follow design D14): the next steps of the followed events, all of them
 * but those dismissed (RG-133), then how many followed events stayed quiet, or that the AI could not look. Nothing when there is
 * neither, and nothing of an edition of a server older than the follows.
 */
export function FollowedSection({ edition, states, gestures, reducedMotion, pages }: Props) {
  const theme = useTheme();
  const all = edition.followed ?? [];
  // A dismissed next step leaves the list; its follow stays (RG-133).
  const steps = all.filter((story) => !stateOf(states, story).dismissed);
  const dismissed = all.filter((story) => stateOf(states, story).dismissed);
  const quiet = quietLine(edition.followed_quiet, all.length);
  const { lines, leftAt, endLine } = useLineFocus(steps.map(lineKey), null);
  if (all.length === 0 && quiet === null) {
    return null;
  }
  return (
    <View testID="followed-section" style={{ gap: theme.spacing.sm }}>
      <Title size="subheading" accessibilityRole="header">
        {followedTexts.title}
      </Title>
      {all.length === 0 ? null : (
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
              key={lineKey(story, index)}
              ref={lines[index]}
              onDismissed={leftAt[index]}
              story={story}
              edition={edition}
              state={stateOf(states, story)}
              gestures={gestures}
              // `followed` does not tell the section of a step: one of Ta veille has its topic.
              tech={story.topic !== null}
              first={index === 0}
              front={false}
              reducedMotion={reducedMotion}
              pages={pages}
            />
          ))}
          {dismissed.length === 0 ? null : (
            <DismissedLine
              ref={endLine}
              stories={dismissed}
              edition={edition}
              first={steps.length === 0}
              reducedMotion={reducedMotion}
            />
          )}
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
