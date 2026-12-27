import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { usePillRadius } from '@/ui/usePillRadius';

import { initialOf } from './MediaInitials';
import type { ToldSentence } from './stories';
import { storyTexts, tagLabel, tagText } from './texts';

type Props = {
  sentence: ToldSentence;
  /** Unfolds the media, the articles of the sentence marked. */
  onPress: (sentence: ToldSentence) => void;
};

/** The media of a sentence, each once, in the order of its sources. */
export const tagMediaOf = ({ articles }: ToldSentence): string[] => [
  ...new Set(articles.map(({ article }) => article.media)),
];

/**
 * What follows a sentence on the screen of an event (RG-119, edition-redesign design D11): the
 * initial and the name of its first medium, and « +N » for the others; it unfolds the list of the
 * media, its articles marked. A sentence of no known article has none.
 */
export function SourceTag({ sentence, onPress }: Props) {
  const theme = useTheme();
  const borderRadius = usePillRadius();
  const { fontScale } = useWindowDimensions();
  const media = tagMediaOf(sentence);
  if (media.length === 0) {
    return null;
  }
  return (
    <Pressable
      testID="source-tag"
      accessibilityRole="button"
      accessibilityLabel={tagLabel(media)}
      accessibilityHint={storyTexts.tagHint}
      onPress={() => onPress(sentence)}
      // The capsule is smaller than the target, which reaches 44 points around it.
      style={({ pressed }) => [
        styles.target,
        { minHeight: theme.sizes.target, opacity: pressed ? 0.6 : 1 },
      ]}
    >
      <View
        style={[
          styles.capsule,
          {
            gap: theme.spacing.xs,
            paddingLeft: theme.spacing.xxs,
            paddingRight: theme.spacing.sm,
            paddingVertical: theme.spacing.xxs,
            borderRadius,
            borderColor: theme.colors.border,
            backgroundColor: theme.colors.surface,
          },
        ]}
      >
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[
            styles.initial,
            {
              width: theme.sizes.initial * fontScale,
              height: theme.sizes.initial * fontScale,
              borderRadius: theme.radius.pill,
              backgroundColor: theme.colors.background,
            },
          ]}
        >
          <ThemedText size="caption" weight="semibold" color="textMuted">
            {initialOf(media[0]!)}
          </ThemedText>
        </View>
        <ThemedText size="caption" weight="semibold" color="accent" style={styles.name}>
          {tagText(media)}
        </ThemedText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  target: {
    alignSelf: 'flex-start',
    justifyContent: 'center',
    maxWidth: '100%',
  },
  capsule: {
    alignItems: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    maxWidth: '100%',
  },
  initial: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: {
    flexShrink: 1,
  },
});
