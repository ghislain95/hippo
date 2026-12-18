import { memo, useState, type Ref } from 'react';
import { Pressable, StyleSheet, View, type ViewInstance } from 'react-native';

import { FOLLOW_ICON } from '@/features/follow/icon';
import { followMark } from '@/features/follow/view';
import { useFollows } from '@/features/offline/useFollows';
import type { KeptPages } from '@/features/offline/useKept';
import { FoldArrow } from '@/ui/FoldArrow';
import { Icon } from '@/ui/Icon';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { foldedText, keptOf } from './keep';
import type { Edition, EditionStory } from './stories';
import { StoryText } from './StoryText';
import { captionOf, labelOf } from './texts';

/** The most lines of a folded title, which may be the 300 characters of an article's. */
const FOLDED_LINES = 4;

type Props = {
  story: EditionStory;
  /** The edition it was read with (news-follow design D14). */
  edition: Edition;
  tech: boolean;
  /** The first of its section: on the front page for a topic, and without a line above it. */
  first: boolean;
  /** « À la une » for the first of a topic; never for a next step of « Tu suis ». */
  front?: boolean;
  reducedMotion: boolean;
  /** The pages of the edition in the library, or about to be; null until it is known. */
  pages: KeptPages | null;
  /** Its button. */
  ref?: Ref<ViewInstance>;
};

/**
 * An event of an edition (RG-122): its title and its caption as one button, which unfolds what it
 * tells in place. Unfolded as long as it is drawn: nothing is stored. Kept, it says so (RG-125);
 * followed, or a next step, too (RG-128, RG-129).
 */
export const StoryRow = memo(function StoryRow({
  story,
  edition,
  tech,
  first,
  front = first,
  reducedMotion,
  pages,
  ref,
}: Props) {
  const theme = useTheme();
  const large = useAccessibilityTextSize();
  const [expanded, setExpanded] = useState(false);
  const { strong, rest } = captionOf(story, { tech, first: front });
  const kept = keptOf(story, pages);
  const mark = kept === null ? null : foldedText(kept);
  const { value: follows } = useFollows();
  const followed = followMark(edition, story, follows ?? null);
  const marks = [followed, mark].filter((part) => part !== null).length;

  return (
    <View
      style={{
        borderTopWidth: first ? 0 : StyleSheet.hairlineWidth,
        borderTopColor: theme.colors.border,
      }}
    >
      <Pressable
        ref={ref}
        accessibilityRole="button"
        accessibilityLabel={labelOf(story, { tech, first: front }, mark, followed)}
        accessibilityState={{ expanded }}
        onPress={() => setExpanded((before) => !before)}
        style={({ pressed }) => [
          styles.row,
          {
            gap: theme.spacing.md,
            minHeight: theme.sizes.target,
            paddingHorizontal: theme.spacing.lg,
            paddingVertical: theme.spacing.md,
            backgroundColor: pressed ? theme.colors.border : undefined,
          },
        ]}
      >
        <View style={[styles.texts, { gap: theme.spacing.xs }]}>
          <ThemedText
            testID="edition-story-title"
            weight="semibold"
            numberOfLines={expanded || large ? undefined : FOLDED_LINES}
          >
            {story.title}
          </ThemedText>
          <View style={[styles.caption, { columnGap: theme.spacing.xs }]}>
            <ThemedText testID="edition-story-caption" size="caption" color="textMuted">
              {strong === null ? null : (
                <ThemedText size="caption" weight="semibold">
                  {strong}
                </ThemedText>
              )}
              {strong === null ? rest.join(' · ') : ` · ${rest.join(' · ')}`}
              {marks > 0 ? ' ·' : null}
            </ThemedText>
            {followed === null ? null : (
              <View style={[styles.mark, { gap: theme.spacing.xs }]}>
                <Icon name={FOLLOW_ICON} color="accent" />
                <ThemedText size="caption" weight="semibold" color="accent" style={styles.markText}>
                  {mark === null ? followed : `${followed} ·`}
                </ThemedText>
              </View>
            )}
            {mark === null ? null : (
              <View style={[styles.mark, { gap: theme.spacing.xs }]}>
                <Icon name="bookmark.fill" color="success" />
                <ThemedText
                  size="caption"
                  weight="semibold"
                  color="success"
                  style={styles.markText}
                >
                  {mark}
                </ThemedText>
              </View>
            )}
          </View>
        </View>
        <FoldArrow expanded={expanded} reducedMotion={reducedMotion} />
      </Pressable>
      {expanded ? (
        <StoryText story={story} edition={edition} kept={pages === null ? undefined : kept} />
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  row: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  texts: {
    flex: 1,
  },
  caption: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  mark: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  markText: {
    flexShrink: 1,
  },
});
