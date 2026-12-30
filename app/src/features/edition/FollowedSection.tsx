import { View } from 'react-native';

import { stateOf, type StoryStates } from '@/features/offline/useEditions';
import type { EditionGestures } from '@/features/offline/useGestures';
import type { KeptPages } from '@/features/offline/useKept';
import { ElasticReveal } from '@/ui/motion/ElasticReveal';
import { Fold } from '@/ui/motion/Fold';
import { ThemedText } from '@/ui/ThemedText';
import { Title } from '@/ui/Title';
import { useLineFocus } from '@/ui/useLineFocus';
import { useTheme } from '@/ui/theme/useTheme';

import { useOpenCards } from './cardInFront';
import { lineKey, type Edition } from './stories';
import { DismissedLine } from './DismissedLine';
import type { Lines } from './lines';
import { StoryRow } from './StoryRow';
import { StoryRows } from './StoryRows';
import { followedTexts, quietLine } from './texts';

type Props = {
  edition: Edition;
  states: StoryStates;
  gestures: EditionGestures;
  reducedMotion: boolean;
  pages: KeptPages | null;
  lines: Lines;
};

/** Whether an edition has something to say of the followed events: « Tu suis » is there. */
export const hasFollowed = ({ followed = [], followed_quiet: quiet }: Edition): boolean =>
  followed.length > 0 || quietLine(quiet, 0) !== null;

/**
 * « Tu suis » (RG-129, news-follow design D14): the next steps of the followed events on the page,
 * all of them but those dismissed (RG-133), then how many followed events stayed quiet, or that
 * the AI could not look. Nothing when there is neither, and nothing of an edition of a server
 * older than the follows.
 */
export function FollowedSection({
  edition,
  states,
  gestures,
  reducedMotion,
  pages,
  lines: drawn,
}: Props) {
  const theme = useTheme();
  const all = edition.followed ?? [];
  // A dismissed next step leaves the list; its follow stays (RG-133).
  const steps = all.filter((story) => !stateOf(states, story).dismissed);
  const dismissed = all.filter((story) => stateOf(states, story).dismissed);
  const quiet = quietLine(edition.followed_quiet, all.length);
  const { lines, leftAt, endLine } = useLineFocus(steps.map(lineKey), null);
  // As in `EditionSection`.
  const covered = useOpenCards(edition.made_at, (cards) => cards !== null);
  if (!hasFollowed(edition)) {
    return null;
  }
  return (
    <ElasticReveal testID="followed-section" style={{ gap: theme.spacing.sm }}>
      <Title size="subheading" accessibilityRole="header" rises="part">
        {followedTexts.title}
      </Title>
      {all.length === 0 ? null : (
        <View>
          <StoryRows still={covered}>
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
                lines={drawn}
              />
            ))}
          </StoryRows>
          <Fold open={dismissed.length > 0} still={covered}>
            <DismissedLine
              ref={endLine}
              stories={dismissed}
              edition={edition}
              first={steps.length === 0}
              reducedMotion={reducedMotion}
            />
          </Fold>
        </View>
      )}
      {quiet === null ? null : (
        <ThemedText size="callout" color="textMuted">
          {quiet}
        </ThemedText>
      )}
    </ElasticReveal>
  );
}
