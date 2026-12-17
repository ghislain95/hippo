import { StyleSheet, View } from 'react-native';

import { tint } from '@/ui/colour';
import { Icon } from '@/ui/Icon';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { useReducedMotion } from '@/ui/useReducedMotion';

import { EditionSection } from './EditionSection';
import type { Edition } from './stories';
import { summaryOf } from './texts';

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
 * An edition, whole (RG-122): how much there is to read, its two sections, then its end. Shared by
 * Aujourd'hui and the previous mornings.
 */
export function EditionView({ edition, title, end, next }: Props) {
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
  const large = useAccessibilityTextSize();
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
      <EditionSection of="general" stories={edition.general} reducedMotion={reducedMotion} />
      <EditionSection of="tech" stories={edition.tech} reducedMotion={reducedMotion} />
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
