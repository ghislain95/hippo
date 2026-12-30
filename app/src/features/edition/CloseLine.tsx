import { useState } from 'react';
import { AccessibilityInfo, Linking, Pressable, StyleSheet, View } from 'react-native';

import { tell } from '@/features/classification/dialogs';
import type { EditionCloseStory } from '@/features/offline/editions';
import { followTexts } from '@/features/follow/texts';
import { useEdition, useStoryMarks } from '@/features/offline/useEditions';
import { FoldArrow } from '@/ui/FoldArrow';
import { Fold } from '@/ui/motion/Fold';
import { Turned } from '@/ui/motion/Turned';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { useToast } from '@/ui/Toast';

import { ArticleRow } from './ArticleRow';
import { RowAction } from './RowAction';
import { closeCount, closeTexts, editionTexts, putBackText, resemblesText } from './texts';

type Props = {
  /** The close events of the section, in the order of the answer. */
  closes: EditionCloseStory[];
  /** The first line of its section: no hairline above it. */
  first: boolean;
  reducedMotion: boolean;
};

/**
 * The bottom of a section whose events close to a dismissal were set aside by the AI (RG-140,
 * dismiss-learns design D8): « 2 proches de ce que tu as écarté · Voir », which shows each with its
 * articles, each opening its link, and the dismissed event it resembles. Not events of the edition:
 * no swipe, no menu, no screen, no count.
 */
export function CloseLine({ closes, first, reducedMotion }: Props) {
  const theme = useTheme();
  const show = useToast();
  const [open, setOpen] = useState(false);
  const count = closeCount(closes.length);
  // The error is not kept: it can hold the address (ADR-0027).
  const openLink = (url: string) =>
    void Linking.openURL(url).catch(() => show({ text: editionTexts.linkFailed }));

  return (
    <View
      style={{
        borderTopWidth: first ? 0 : StyleSheet.hairlineWidth,
        borderTopColor: theme.colors.border,
      }}
    >
      <Pressable
        testID="close-line"
        accessibilityRole="button"
        accessibilityLabel={`${count}, ${closeTexts.see}`}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((before) => !before)}
        style={({ pressed }) => [
          styles.line,
          {
            gap: theme.spacing.md,
            minHeight: theme.sizes.target,
            paddingLeft: theme.spacing.lg,
            paddingVertical: theme.spacing.sm,
            backgroundColor: pressed ? theme.colors.border : undefined,
          },
        ]}
      >
        <ThemedText size="callout" color="textMuted" style={styles.text}>
          {`${count} · `}
          <ThemedText size="callout" color="accent">
            {closeTexts.see}
          </ThemedText>
        </ThemedText>
        <FoldArrow expanded={open} reducedMotion={reducedMotion} />
      </Pressable>
      <Fold open={open}>
        {closes.map((close, index) => (
          <View
            // The close events never change once their edition is made.
            key={index}
            testID="close-story"
            style={{
              borderTopWidth: StyleSheet.hairlineWidth,
              borderTopColor: theme.colors.border,
            }}
          >
            {close.articles.map((article, rank) => (
              <ArticleRow key={rank} article={article} marked={false} onOpen={openLink} />
            ))}
            {close.dismissed === null ? null : <Resemblance dismissed={close.dismissed} />}
          </View>
        ))}
      </Fold>
    </View>
  );
}

type Dismissed = NonNullable<EditionCloseStory['dismissed']>;

/**
 * « Ressemble à : <titre> », and « Remettre » while the edition of that event, as it was made, is on
 * the iPhone and the event still dismissed; « Remis » once it is not (RG-124, RG-133).
 */
function Resemblance({ dismissed }: { dismissed: Dismissed }) {
  const theme = useTheme();
  const large = useAccessibilityTextSize();
  const { putBack } = useStoryMarks();
  const { value } = useEdition(dismissed.date);
  // Its state unknown (a server older than the states): neither « Remettre » nor « Remis ».
  const held =
    value != null &&
    value.statesKnown &&
    value.edition.made_at === dismissed.made_at &&
    value.states[dismissed.story_id] !== undefined;
  const isDismissed = held && value.states[dismissed.story_id]?.dismissed === true;
  const marked = { date: dismissed.date, madeAt: dismissed.made_at, storyId: dismissed.story_id };

  return (
    <View
      testID="close-resemblance"
      style={[
        // At the accessibility text sizes « Remettre » is under the text, which needs all the line.
        large ? styles.stacked : styles.line,
        {
          gap: large ? theme.spacing.xs : theme.spacing.md,
          minHeight: theme.sizes.target,
          paddingLeft: theme.spacing.md,
          paddingVertical: large ? theme.spacing.xs : undefined,
          borderTopWidth: StyleSheet.hairlineWidth,
          borderTopColor: theme.colors.border,
        },
      ]}
    >
      <ThemedText size="caption" color="textMuted" style={large ? null : styles.text}>
        {resemblesText(dismissed.title)}
      </ThemedText>
      {!held ? null : (
        <Turned face={isDismissed}>
          {isDismissed ? (
            <RowAction
              label={closeTexts.putBack}
              accessibilityLabel={`${closeTexts.putBack}, ${dismissed.title}`}
              onPress={() =>
                void putBack(marked).then(
                  // The button leaves for « Remis »: VoiceOver is told.
                  () => AccessibilityInfo.announceForAccessibility(putBackText(dismissed.title)),
                  () => tell({ title: followTexts.notKept, message: followTexts.notKeptHint }),
                )
              }
            />
          ) : (
            <ThemedText size="callout" color="textMuted">
              {closeTexts.putBackDone}
            </ThemedText>
          )}
        </Turned>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  line: {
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
