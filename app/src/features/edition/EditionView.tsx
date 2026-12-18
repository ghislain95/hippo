import { StyleSheet, View } from 'react-native';

import { storiesOf } from '@/features/offline/editions';
import { useKeptPages } from '@/features/offline/useKept';
import { tint } from '@/ui/colour';
import { Icon } from '@/ui/Icon';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { useReducedMotion } from '@/ui/useReducedMotion';

import { AiMark } from './AiMark';
import { EditionSection } from './EditionSection';
import { FollowedSection } from './FollowedSection';
import { acceptsAi } from './keep';
import type { Edition } from './stories';
import { editionTexts, summaryOf } from './texts';

type Props = {
  /** An edition with at least one event. */
  edition: Edition;
  /** Null when something above already names it. */
  title: string | null;
  /** What its end says, and what comes next. */
  end: string;
  next: string | null;
};

/**
 * An edition, whole (RG-122): how much there is to read, « Tu suis » (RG-129), its two sections,
 * then its end and what its mark means. Shared by Aujourd'hui and the previous mornings.
 */
export function EditionView({ edition, title, end, next }: Props) {
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
  const large = useAccessibilityTextSize();
  // Once for the edition: its events read nothing themselves.
  const pages = useKeptPages(edition);
  const marked = storiesOf(edition).some(({ articles }) => articles.some(acceptsAi));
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
          {summaryOf(edition)}
        </ThemedText>
      </View>
      <FollowedSection edition={edition} reducedMotion={reducedMotion} pages={pages} />
      <EditionSection
        of="general"
        stories={edition.general}
        edition={edition}
        reducedMotion={reducedMotion}
        pages={pages}
      />
      <EditionSection
        of="tech"
        stories={edition.tech}
        edition={edition}
        reducedMotion={reducedMotion}
        pages={pages}
      />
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
        {marked ? (
          <View style={[styles.mark, { gap: theme.spacing.xs }]}>
            <AiMark />
            <ThemedText size="caption" color="textMuted" style={styles.markText}>
              {editionTexts.mark}
            </ThemedText>
          </View>
        ) : null}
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
  mark: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  markText: {
    flexShrink: 1,
  },
});
