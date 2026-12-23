import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { CoverImage } from '@/features/covers/CoverImage';
import { coverOf } from '@/features/covers/coverOf';
import { outlineOf } from '@/features/fiche/templates/outline';
import { templateFor } from '@/features/fiche/templates/templateFor';
import { noticeTexts } from '@/features/fiche/texts';
import type { ReviewEntry } from '@/features/offline/queries';
import { useFicheEntry } from '@/features/offline/useFicheEntry';
import { Badge } from '@/ui/Badge';
import { Pressable } from '@/ui/motion/Pressable';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { ZoomLink } from '@/ui/ZoomLink';

import { ReviewFiling, ReviewMeta, ReviewTags } from './ReviewParts';
import { readWholeText, reviewCardLabel } from './texts';

type Props = {
  entry: ReviewEntry;
};

/** The most lines of the essential at the standard text sizes: the fiche has it whole. */
const ESSENTIAL_LINES = 6;

/**
 * The card of an item of the review (RG-148, review-deck design D5): its cover, where it is filed,
 * its title, the essential of its fiche, its tags and how many sections the fiche has besides. The
 * whole card opens the fiche, which then offers « Corriger » and « Bien rangé »; seeing it changes
 * nothing of the item.
 */
export function ReviewCard({ entry }: Props) {
  const theme = useTheme();
  const accessibilitySize = useAccessibilityTextSize();
  const { summary } = entry;
  const { answered, value } = useFicheEntry(summary.id);
  const fiche = answered ? value?.item.fiche : undefined;
  const outline = useMemo(() => outlineOf(templateFor(fiche)), [fiche]);
  // Not a style function: the link drops it (ui/ZoomLink), so the pressed state is kept here.
  const [pressed, setPressed] = useState(false);

  return (
    <ZoomLink href={{ pathname: '/item/[id]', params: { id: summary.id, from: 'review' } }}>
      <Pressable
        testID="review-card"
        // `role`, not `accessibilityRole`: the link passes `role="link"`, which would win over it.
        role="button"
        accessibilityLabel={reviewCardLabel(entry, outline)}
        onPressIn={() => setPressed(true)}
        onPressOut={() => setPressed(false)}
        style={StyleSheet.flatten([
          styles.card,
          {
            gap: theme.spacing.md,
            padding: theme.spacing.lg,
            borderRadius: theme.radius.card,
            borderColor: theme.colors.border,
            backgroundColor: pressed ? theme.colors.border : theme.colors.surface,
          },
        ])}
      >
        {accessibilitySize ? null : (
          <CoverImage cover={coverOf(summary)} kind={summary.kind} place="review" />
        )}
        <View style={{ gap: theme.spacing.xs }}>
          <ReviewFiling entry={entry}>
            {summary.content_ok === false ? (
              <Badge label={noticeTexts.partial} color="warning" />
            ) : null}
          </ReviewFiling>
        </View>
        <View style={{ gap: theme.spacing.xs }}>
          <ThemedText size="subheading" weight="bold">
            {summary.title}
          </ThemedText>
          <ReviewMeta entry={entry} />
        </View>
        {outline.essential === null ? null : (
          <ThemedText numberOfLines={accessibilitySize ? undefined : ESSENTIAL_LINES}>
            {outline.essential}
          </ThemedText>
        )}
        <ReviewTags entry={entry} />
        <ThemedText size="callout" weight="semibold" color="accent" style={styles.end}>
          {readWholeText(outline.sections.length)}
        </ThemedText>
      </Pressable>
    </ZoomLink>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: StyleSheet.hairlineWidth,
    flexGrow: 1,
  },
  end: {
    marginTop: 'auto',
  },
});
