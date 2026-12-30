import { useState, type Ref } from 'react';
import { Pressable, StyleSheet, View, type ViewInstance } from 'react-native';

import { markedStory, useStoryMarks } from '@/features/offline/useEditions';
import { tell } from '@/features/classification/dialogs';
import { followTexts } from '@/features/follow/texts';
import { FoldArrow } from '@/ui/FoldArrow';
import { Fold } from '@/ui/motion/Fold';
import { FoldRows } from '@/ui/motion/FoldRows';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { RowAction } from './RowAction';
import type { Edition, EditionStory } from './stories';
import { controlLabel, dismissedCount, dismissedTexts } from './texts';

type Props = {
  /** The dismissed events of the section, in the order of the edition. */
  stories: EditionStory[];
  edition: Edition;
  /** The first line of its section: no hairline above it. */
  first: boolean;
  reducedMotion: boolean;
  /** The line, for the focus of VoiceOver once the last event of the section is dismissed. */
  ref?: Ref<ViewInstance>;
};

/**
 * The bottom of a section that holds dismissed events (RG-133, edition-redesign design D12):
 * « 2 écartées · Revoir », which shows them, each with its title and « Remettre », which puts it
 * back at its place, still read.
 */
export function DismissedLine({ stories, edition, first, reducedMotion, ref }: Props) {
  const theme = useTheme();
  const large = useAccessibilityTextSize();
  const { putBack } = useStoryMarks();
  const [open, setOpen] = useState(false);
  const count = dismissedCount(stories.length);

  const remettre = (story: EditionStory) => {
    const marked = markedStory(edition, story);
    if (marked !== null) {
      putBack(marked).catch(() =>
        tell({ title: followTexts.notKept, message: followTexts.notKeptHint }),
      );
    }
  };

  return (
    <View
      style={{
        borderTopWidth: first ? 0 : StyleSheet.hairlineWidth,
        borderTopColor: theme.colors.border,
      }}
    >
      <Pressable
        ref={ref}
        testID="dismissed-line"
        accessibilityRole="button"
        accessibilityLabel={`${count}, ${dismissedTexts.review}`}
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
            {dismissedTexts.review}
          </ThemedText>
        </ThemedText>
        <FoldArrow expanded={open} reducedMotion={reducedMotion} />
      </Pressable>
      <Fold open={open}>
        <FoldRows>
          {stories.map((story) => (
            <View
              key={story.id ?? story.title}
              testID="dismissed-story"
              style={[
                // At the accessibility text sizes « Remettre » is under the title, which needs all
                // the line.
                large ? styles.stacked : styles.line,
                {
                  gap: large ? theme.spacing.xs : theme.spacing.md,
                  paddingLeft: theme.spacing.lg,
                  paddingVertical: large ? theme.spacing.xs : undefined,
                  borderTopWidth: StyleSheet.hairlineWidth,
                  borderTopColor: theme.colors.border,
                },
              ]}
            >
              <ThemedText size="callout" color="textMuted" style={large ? null : styles.text}>
                {story.title}
              </ThemedText>
              <RowAction
                label={dismissedTexts.putBack}
                accessibilityLabel={controlLabel(dismissedTexts.putBack, story)}
                onPress={() => remettre(story)}
              />
            </View>
          ))}
        </FoldRows>
      </Fold>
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
