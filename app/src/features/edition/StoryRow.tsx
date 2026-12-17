import { memo, useState, type Ref } from 'react';
import { Pressable, StyleSheet, View, type ViewInstance } from 'react-native';

import { FoldArrow } from '@/ui/FoldArrow';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import type { EditionStory } from './stories';
import { StoryText } from './StoryText';
import { captionOf, labelOf } from './texts';

/** The most lines of a folded title, which may be the 300 characters of an article's. */
const FOLDED_LINES = 4;

type Props = {
  story: EditionStory;
  tech: boolean;
  /** The first of its section: on the front page for a topic, and without a line above it. */
  first: boolean;
  reducedMotion: boolean;
  /** Its button. */
  ref?: Ref<ViewInstance>;
};

/**
 * An event of an edition (RG-122): its title and its caption as one button, which unfolds what it
 * tells in place. Unfolded as long as it is drawn: nothing is stored.
 */
export const StoryRow = memo(function StoryRow({ story, tech, first, reducedMotion, ref }: Props) {
  const theme = useTheme();
  const large = useAccessibilityTextSize();
  const [expanded, setExpanded] = useState(false);
  const { strong, rest } = captionOf(story, { tech, first });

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
        accessibilityLabel={labelOf(story, { tech, first })}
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
          <ThemedText testID="edition-story-caption" size="caption" color="textMuted">
            {strong === null ? null : (
              <ThemedText size="caption" weight="semibold">
                {strong}
              </ThemedText>
            )}
            {strong === null ? rest.join(' · ') : ` · ${rest.join(' · ')}`}
          </ThemedText>
        </View>
        <FoldArrow expanded={expanded} reducedMotion={reducedMotion} />
      </Pressable>
      {expanded ? <StoryText story={story} /> : null}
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
});
