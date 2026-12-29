import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { CoverImage } from '@/features/covers/CoverImage';
import { coverOf } from '@/features/covers/coverOf';
import { outlineOf } from '@/features/fiche/templates/outline';
import { templateFor } from '@/features/fiche/templates/templateFor';
import { noticeTexts } from '@/features/fiche/texts';
import { shownFiche } from '@/features/offline/passages';
import type { ReviewEntry } from '@/features/offline/queries';
import { useFicheEntry } from '@/features/offline/useFicheEntry';
import { Badge } from '@/ui/Badge';
import { menuAccessibility, type SpokenAction } from '@/ui/menuAccessibility';
import { DrawnOut } from '@/ui/motion/DrawnOut';
import { Pressable } from '@/ui/motion/Pressable';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { ThemedText } from '@/ui/ThemedText';
import { Title } from '@/ui/Title';
import { useTheme } from '@/ui/theme/useTheme';
import { useFocusWhen } from '@/ui/useFocusWhen';
import { useReducedMotion } from '@/ui/useReducedMotion';
import { ZoomLink } from '@/ui/ZoomLink';

import { ReviewFiling, ReviewMeta, ReviewTags } from './ReviewParts';
import { deckTexts, readWholeText, reviewCardLabel } from './texts';

type Props = {
  entry: ReviewEntry;
  /** Its gestures, for VoiceOver. */
  actions: readonly SpokenAction[];
  /** It took the place of another card: VoiceOver goes to it. */
  takesFocus: boolean;
  /** « 3 sur 12 », for VoiceOver. */
  place: string;
  /** It was put off. */
  marked: boolean;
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
 * whole card opens the fiche, which then offers « Plus tard », « Corriger » and « Bien rangé »;
 * seeing it changes nothing of the item. Held, it leans as a whole (`CardDeck`) instead of giving way; with reduced motion,
 * where nothing leans, it turns grey.
 */
export function ReviewCard({ entry: now, actions, takesFocus, place, marked }: Props) {
  const theme = useTheme();
  const accessibilitySize = useAccessibilityTextSize();
  const reducedMotion = useReducedMotion();
  const entry = useLastHeld(now, now.copied !== null);
  const { summary } = entry;
  const { answered, value } = useFicheEntry(summary.id);
  const fiche = answered && value ? shownFiche(value.item).fiche : undefined;
  const outline = useLastHeld(
    useMemo(() => outlineOf(templateFor(fiche)), [fiche]),
    answered && value !== null,
  );
  // Not a style function: the link drops it (ui/ZoomLink), so the pressed state is kept here.
  const [pressed, setPressed] = useState(false);
  const view = useFocusWhen(takesFocus);
  const mark = marked ? <LaterMark /> : null;

  return (
    <ZoomLink href={{ pathname: '/item/[id]', params: { id: summary.id, from: 'review' } }}>
      <Pressable
        ref={view}
        testID="review-card"
        // `role`, not `accessibilityRole`: the link passes `role="link"`, which would win over it.
        role="button"
        accessibilityLabel={reviewCardLabel(entry, outline, marked)}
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
            {accessibilitySize ? mark : null}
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
        {accessibilitySize || mark === null ? null : (
          // Over its picture: nothing of the card moves as it comes.
          <View
            pointerEvents="none"
            style={[
              styles.mark,
              {
                right: theme.spacing.lg + theme.spacing.sm,
                top: theme.spacing.lg + theme.spacing.sm,
              },
            ]}
          >
            {mark}
          </View>
        )}
      </Pressable>
    </ZoomLink>
  );
}

/** « Remise à plus tard », which comes as the card is drawn out of the pile. */
function LaterMark() {
  return (
    <DrawnOut testID="later-mark">
      <Badge label={deckTexts.marked} color="text" icon="clock" />
    </DrawnOut>
  );
}

/**
 * What the copy said last of an item it no longer holds: deleted from its fiche, the item keeps its card as
 * it was until that fiche is closed (review-later design D3).
 */
function useLastHeld<Value>(value: Value, isHeld: boolean): Value {
  const [last, setLast] = useState<{ value: Value } | null>(null);
  if (isHeld && last?.value !== value) {
    setLast({ value });
  }
  return isHeld || last === null ? value : last.value;
}

const styles = StyleSheet.create({
  card: {
    borderWidth: StyleSheet.hairlineWidth,
    flexGrow: 1,
  },
  mark: {
    position: 'absolute',
  },
  end: {
    marginTop: 'auto',
  },
});
