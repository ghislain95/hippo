import { AccessibilityInfo, StyleSheet, View } from 'react-native';

import { tell } from '@/features/classification/dialogs';
import { RowAction } from '@/features/edition/RowAction';
import { controlLabel, dismissedTexts, editionTexts, putBackText } from '@/features/edition/texts';
import { followTexts } from '@/features/follow/texts';
import {
  markedStory,
  useDismissedStories,
  useStoryMarks,
  type DismissedStory,
} from '@/features/offline/useEditions';
import { firstEditionDay } from '@/ui/dates';
import { Fold } from '@/ui/motion/Fold';
import { RowGroup } from '@/ui/RowGroup';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { useNow } from '@/ui/useNow';

import { newsTexts } from './texts';

/** The name of where a dismissed event is: « Tu suis », « Actualités », or its topic. */
function placeOf({ story, section }: DismissedStory): string {
  switch (section) {
    case 'followed':
      return newsTexts.dismissedFollowed;
    case 'general':
      return editionTexts.general.title;
    case 'tech':
      return story.topic ?? newsTexts.dismissedTech;
  }
}

/**
 * « Écartés ces 7 jours » (RG-133, dismiss-learns design D8): the events dismissed in the editions
 * the iPhone holds, the latest edition first, each with « Remettre », through the queue, offline
 * too. Not a choice of « Ta veille »: it is read from the copy, never from the server. Absent without
 * any.
 */
export function DismissedWeek() {
  const theme = useTheme();
  const now = useNow();
  const large = useAccessibilityTextSize();
  const { putBack } = useStoryMarks();
  const dismissed = useDismissedStories(firstEditionDay(now)).value;
  // Until the copy is read: what was dismissed then is simply there.
  if (dismissed === undefined) {
    return null;
  }

  const remettre = (dismissedStory: DismissedStory) => {
    const marked = markedStory(dismissedStory.edition, dismissedStory.story);
    if (marked !== null) {
      void putBack(marked).then(
        // Its line leaves the list: VoiceOver is told.
        () => AccessibilityInfo.announceForAccessibility(putBackText(dismissedStory.story.title)),
        () => tell({ title: followTexts.notKept, message: followTexts.notKeptHint }),
      );
    }
  };

  return (
    <Fold testID="dismissed-week" open={dismissed.length > 0} gap={theme.spacing.lg}>
      <RowGroup title={newsTexts.dismissedWeek}>
        {dismissed.map((one) => {
          const place = placeOf(one);
          return (
            <View
              key={`${one.edition.date}-${one.story.id}`}
              testID="dismissed-week-story"
              style={[
                // At the accessibility text sizes « Remettre » is under the texts, which need the whole line.
                large ? styles.stacked : styles.row,
                {
                  gap: large ? theme.spacing.xs : theme.spacing.md,
                  minHeight: theme.sizes.target,
                  paddingLeft: theme.spacing.lg,
                  paddingRight: large ? theme.spacing.lg : theme.spacing.sm,
                  paddingVertical: theme.spacing.xs,
                },
              ]}
            >
              <View
                testID="dismissed-week-text"
                accessible
                accessibilityLabel={`${one.story.title}, ${place}`}
                style={[large ? null : styles.text, { gap: theme.spacing.xxs }]}
              >
                <ThemedText>{one.story.title}</ThemedText>
                <ThemedText size="caption" color="textMuted">
                  {place}
                </ThemedText>
              </View>
              <RowAction
                label={dismissedTexts.putBack}
                accessibilityLabel={controlLabel(dismissedTexts.putBack, one.story)}
                onPress={() => remettre(one)}
              />
            </View>
          );
        })}
      </RowGroup>
    </Fold>
  );
}

const styles = StyleSheet.create({
  row: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  stacked: {
    alignItems: 'flex-start',
    flexDirection: 'column',
  },
  text: {
    flex: 1,
  },
});
