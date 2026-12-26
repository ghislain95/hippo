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
import { menuAccessibility, type SpokenAction } from '@/ui/menuAccessibility';
import { Pressable } from '@/ui/motion/Pressable';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { ThemedText } from '@/ui/ThemedText';
import { Title } from '@/ui/Title';
import { useTheme } from '@/ui/theme/useTheme';
import { useFocusWhen } from '@/ui/useFocusWhen';
import { useReducedMotion } from '@/ui/useReducedMotion';
import { ZoomLink } from '@/ui/ZoomLink';

import { ReviewFiling, ReviewMeta, ReviewTags } from './ReviewParts';
import { readWholeText, reviewCardLabel } from './texts';

type Props = {
  entry: ReviewEntry;
  /** Its gestures, for VoiceOver. */
  actions: readonly SpokenAction[];
  /** It took the place of another card: VoiceOver goes to it. */
  takesFocus: boolean;
  /** « 3 sur 12 », for VoiceOver. */
  place: string;
};

/** The most lines of the essential at the standard text sizes: the fiche has it whole. */
const ESSENTIAL_LINES = 6;
/** The same of its other categories, whose names VoiceOver has all. */
const OTHERS_LINES = 2;
/** Before its drop of ink (ms): a slow finger that takes the card sideways has started by then. */
const PRESS_DELAY = 200;

/**
 * The card of an item of the review (RG-148, review-deck design D5): its picture, where it is filed,
 * its title, the essential of its fiche, its tags and how many sections the fiche has besides. The
 * whole card opens the fiche, which then offers « Corriger » and « Bien rangé »; seeing it changes
 * nothing of the item. Held, it leans as a whole (`CardDeck`) instead of giving way; with reduced motion,
 * where nothing leans, it turns grey.
 */
export function ReviewCard({ entry, actions, takesFocus, place }: Props) {
  const theme = useTheme();
  const accessibilitySize = useAccessibilityTextSize();
  const reducedMotion = useReducedMotion();
  const { summary } = entry;
  const { answered, value } = useFicheEntry(summary.id);
  const fiche = answered ? value?.item.fiche : undefined;
  const outline = useMemo(() => outlineOf(templateFor(fiche)), [fiche]);
  // Not a style function: the link drops it (ui/ZoomLink), so the pressed state is kept here.
  const [pressed, setPressed] = useState(false);
  const view = useFocusWhen(takesFocus);

  return (
    <ZoomLink href={{ pathname: '/item/[id]', params: { id: summary.id, from: 'review' } }}>
      <Pressable
        ref={view}
        testID="review-card"
        // `role`, not `accessibilityRole`: the link passes `role="link"`, which would win over it.
        role="button"
        accessibilityLabel={reviewCardLabel(entry, outline)}
        accessibilityValue={{ text: place }}
        givesWay={false}
        pressDelay={PRESS_DELAY}
        {...menuAccessibility(actions)}
        onPressIn={() => setPressed(true)}
        onPressOut={() => setPressed(false)}
        style={StyleSheet.flatten([
          styles.card,
          {
            gap: theme.spacing.md,
            padding: theme.spacing.lg,
            borderRadius: theme.radius.card,
            borderColor: theme.colors.border,
            backgroundColor: pressed && reducedMotion ? theme.colors.border : theme.colors.surface,
          },
        ])}
      >
        {accessibilitySize ? null : (
          <CoverImage
            id={summary.id}
            cover={coverOf(summary)}
            kind={summary.kind}
            colour={entry.category?.color}
            place="review"
          />
        )}
        <View style={{ gap: theme.spacing.xs }}>
          <ReviewFiling entry={entry} othersLines={accessibilitySize ? undefined : OTHERS_LINES}>
            {summary.content_ok === false ? (
              <Badge label={noticeTexts.partial} color="warning" />
            ) : null}
          </ReviewFiling>
        </View>
        <View style={{ gap: theme.spacing.xs }}>
          <Title size="subheading">{summary.title}</Title>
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
