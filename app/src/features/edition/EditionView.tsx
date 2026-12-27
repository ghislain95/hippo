import { useRef, useState, useSyncExternalStore } from 'react';
import { View, type TextInstance } from 'react-native';

import { EXIT, isLaunchScreenHeld, onAppShown } from '@/features/launch/launchScreen';
import { storiesOf } from '@/features/offline/editions';
import { stateOf, type StoryStates } from '@/features/offline/useEditions';
import { DEFAULT_GESTURES, useGestures } from '@/features/offline/useGestures';
import { useKeptPages } from '@/features/offline/useKept';
import { InkStroke } from '@/ui/art/InkStroke';
import { ThreadGap } from '@/ui/art/InkThread';
import { ElasticReveal } from '@/ui/motion/ElasticReveal';
import { EntranceScope } from '@/ui/motion/EntranceScope';
import { RevealColumn } from '@/ui/motion/Reveal';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { ThemedText } from '@/ui/ThemedText';
import { Title } from '@/ui/Title';
import { useTheme } from '@/ui/theme/useTheme';
import type { Bring } from '@/ui/useBring';
import { useReducedMotion } from '@/ui/useReducedMotion';

import { EditionEnd } from './EditionEnd';
import { EditionSection } from './EditionSection';
import { FollowCards } from './FollowCards';
import { FollowedSection, hasFollowed } from './FollowedSection';
import { LessProposal } from './LessProposal';
import { createLines } from './lines';
import { SettleLine } from './SettleLine';
import type { Edition } from './stories';
import { summaryOf } from './texts';

type Props = {
  /** An edition with at least one event. */
  edition: Edition;
  /** Whether each event is read and dismissed, the marks waiting laid over. */
  states: StoryStates;
  /** Null when something above already names it. */
  title: string | null;
  /** The edition was shown with its title already, which does not rise again. */
  wasShown?: boolean;
  /** What its end says, and what comes next. */
  end: string;
  next: string | null;
  /** « J'ai terminé », of an edition to read. */
  onFinish?: () => void;
  /** The edition of Aujourd'hui: the proposal of less room comes under its tech watch (RG-141). */
  proposes?: boolean;
  /** For its lines, as its cards go by over it. */
  bring: Bring;
};

/**
 * An edition, whole (RG-122): how much there is to read, « Tu suis » (RG-129), its two sections, then
 * its end. Shared by Aujourd'hui and the previous mornings, whose lines swipe alike (RG-134); the ink
 * thread between the sections is of Aujourd'hui alone (living-today design D6).
 */
export function EditionView({
  edition,
  states,
  title,
  wasShown = false,
  end,
  next,
  onFinish,
  proposes = false,
  bring,
}: Props) {
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
  // Once for the edition: its events read nothing themselves.
  const pages = useKeptPages(edition);
  // Read once for the edition too; the defaults until the copy answers.
  const gestures = useGestures('edition').value ?? DEFAULT_GESTURES.edition;
  const unread = storiesOf(edition).filter((story) => !stateOf(states, story).read).length;
  const [lines] = useState(createLines);
  const endText = useRef<TextInstance>(null);
  const shared = { edition, states, gestures, reducedMotion, pages, lines };
  return (
    <RevealColumn testID="edition-view" style={{ gap: theme.spacing.xl }}>
      <ElasticReveal testID="edition-head" style={{ gap: theme.spacing.xxs }}>
        {title === null ? null : (
          <View>
            <EditionTitle title={title} wasShown={wasShown} />
            <InkStroke />
          </View>
        )}
        <ThemedText size="callout" color="textMuted">
          {summaryOf(edition, unread)}
        </ThemedText>
      </ElasticReveal>
      <FollowedSection {...shared} />
      {hasFollowed(edition) ? <ThreadGap gap="xl" /> : null}
      <ElasticReveal testID="edition-general">
        <EditionSection of="general" stories={edition.general} {...shared} />
      </ElasticReveal>
      <ThreadGap gap="xl" />
      <ElasticReveal testID="edition-tech">
        <EditionSection of="tech" stories={edition.tech} {...shared} />
      </ElasticReveal>
      <ElasticReveal testID="edition-foot" enters={false} style={{ gap: theme.spacing.xl }}>
        {proposes ? <LessProposal /> : null}
        <EditionEnd ref={endText} end={end} next={next} onFinish={onFinish} />
      </ElasticReveal>
      <FollowCards madeAt={edition.made_at} lines={lines} end={endText} bring={bring} />
      <SettleLine madeAt={edition.made_at} lines={lines} reducedMotion={reducedMotion} />
    </RevealColumn>
  );
}

/**
 * The title of the edition, that rises when it is first shown (touch-and-depth design D4). Aujourd'hui is
 * drawn under the launch screen, where it would have risen for nobody: it is there meanwhile, and rises
 * once that screen has left.
 */
function EditionTitle({ title, wasShown }: { title: string; wasShown: boolean }) {
  const large = useAccessibilityTextSize();
  const covered = useSyncExternalStore(onAppShown, isLaunchScreenHeld);
  const [wasCovered] = useState(covered);
  return (
    <EntranceScope key={covered ? 'covered' : 'seen'} plays={!covered && !wasShown}>
      <Title
        // As a heading, it does not hold in the width at the largest text size.
        size={large ? 'subheading' : 'heading'}
        accessibilityRole="header"
        rises="opening"
        wait={wasCovered ? EXIT.duration : 0}
      >
        {title}
      </Title>
    </EntranceScope>
  );
}
