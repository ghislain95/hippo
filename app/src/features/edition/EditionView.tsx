import { StyleSheet, View } from 'react-native';

import { storiesOf } from '@/features/offline/editions';
import { stateOf, type StoryStates } from '@/features/offline/useEditions';
import { DEFAULT_GESTURES, useGestures } from '@/features/offline/useGestures';
import { useKeptPages } from '@/features/offline/useKept';
import { tint } from '@/ui/colour';
import { Icon } from '@/ui/Icon';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { useReducedMotion } from '@/ui/useReducedMotion';

import { EditionSection } from './EditionSection';
import { FollowedSection } from './FollowedSection';
import { LessProposal } from './LessProposal';
import type { Edition } from './stories';
import { summaryOf } from './texts';

type Props = {
  /** An edition with at least one event. */
  edition: Edition;
  /** Whether each event is read and dismissed, the marks waiting laid over. */
  states: StoryStates;
  /** Null when something above already names it. */
  title: string | null;
  /** What its end says, and what comes next. */
  end: string;
  next: string | null;
  /** The edition of Aujourd'hui: the proposal of less room comes under its tech watch (RG-141). */
  proposes?: boolean;
};

/**
 * An edition, whole (RG-122): how much there is to read, « Tu suis » (RG-129), its two sections, then
 * its end. Shared by Aujourd'hui and the previous mornings, whose lines swipe alike (RG-134).
 */
export function EditionView({ edition, states, title, end, next, proposes = false }: Props) {
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
  const large = useAccessibilityTextSize();
  // Once for the edition: its events read nothing themselves.
  const pages = useKeptPages(edition);
  // Read once for the edition too; the defaults until the copy answers.
  const gestures = useGestures('edition').value ?? DEFAULT_GESTURES.edition;
  const unread = storiesOf(edition).filter((story) => !stateOf(states, story).read).length;
  const shared = { edition, states, gestures, reducedMotion, pages };
  return (
    <View style={{ gap: theme.spacing.xl }}>
      <View style={{ gap: theme.spacing.xxs }}>
        {title === null ? null : (
          // As a heading, it does not hold in the width at the largest text size.
          <ThemedText
            size={large ? 'subheading' : 'heading'}
            weight="bold"
            accessibilityRole="header"
          >
            {title}
          </ThemedText>
        )}
        <ThemedText size="callout" color="textMuted">
          {summaryOf(edition, unread)}
        </ThemedText>
      </View>
      <FollowedSection {...shared} />
      <EditionSection of="general" stories={edition.general} {...shared} />
      <EditionSection of="tech" stories={edition.tech} {...shared} />
      {proposes ? <LessProposal /> : null}
      <View style={[styles.end, { gap: theme.spacing.xs }]}>
        <View
          style={{
            padding: theme.spacing.md,
            marginBottom: theme.spacing.xs,
            borderRadius: theme.radius.pill,
            backgroundColor: tint(theme.colors.success, theme.colors.background),
          }}
        >
          <Icon name="checkmark" size="body" color="success" />
        </View>
        <ThemedText weight="semibold" style={styles.text}>
          {end}
        </ThemedText>
        {next === null ? null : (
          <ThemedText size="callout" color="textMuted" style={styles.text}>
            {next}
          </ThemedText>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  end: {
    alignItems: 'center',
  },
  text: {
    textAlign: 'center',
  },
});
