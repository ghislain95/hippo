import { useEffect, useRef } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, View, type ViewInstance } from 'react-native';
import Animated from 'react-native-reanimated';

import { Icon } from '@/ui/Icon';
import { Fold } from '@/ui/motion/Fold';
import { transitionOf } from '@/ui/motion/movements';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { useReducedMotion } from '@/ui/useReducedMotion';

import { ArticleRow } from './ArticleRow';
import { acceptsAi } from './keep';
import { mediaOf, type EditionArticle, type EditionStory } from './stories';
import { mediaListText } from './texts';

type Props = {
  story: EditionStory;
  unfolded: boolean;
  /** A tag unfolded it: its card then scrolls to it, and has to know how high it is. */
  still: boolean;
  onToggle: () => void;
  /** The articles of the sentence whose tag was touched. */
  marked: readonly EditionArticle[];
  /** Changes each time a tag unfolds it: VoiceOver goes to its title. */
  focusWhen: number;
  onOpen: (url: string) => void;
};

/** How many media have an article the AI read; null when the server does not tell. */
function readByAi(story: EditionStory): number | null {
  if (story.articles.some((article) => acceptsAi(article) === null)) {
    return null;
  }
  return new Set(story.articles.filter((article) => acceptsAi(article)).map(({ media }) => media))
    .size;
}

/**
 * « Les N médias · K lus par l'IA », folded, then every article of the event in its order, each
 * saying what the AI did of it (RG-112, RG-116, RG-121, RG-122, edition-redesign design D11).
 */
export function MediaList({ story, unfolded, still, onToggle, marked, focusWhen, onOpen }: Props) {
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
  const title = useRef<ViewInstance>(null);
  useEffect(() => {
    if (focusWhen === 0) {
      return;
    }
    // After this render, once the rows are drawn (as `useFocusWhen`).
    const sending = setTimeout(() => {
      if (title.current !== null) {
        AccessibilityInfo.sendAccessibilityEvent(title.current, 'focus');
      }
    }, 0);
    return () => clearTimeout(sending);
  }, [focusWhen]);
  const text = mediaListText(mediaOf(story).length, readByAi(story));

  return (
    <View
      testID="media-list"
      style={[
        styles.card,
        {
          borderRadius: theme.radius.card,
          borderColor: theme.colors.border,
          backgroundColor: theme.colors.surface,
        },
      ]}
    >
      <Pressable
        ref={title}
        accessibilityRole="button"
        accessibilityLabel={text}
        accessibilityState={{ expanded: unfolded }}
        onPress={onToggle}
        style={({ pressed }) => [
          styles.title,
          {
            gap: theme.spacing.sm,
            minHeight: theme.sizes.target,
            paddingHorizontal: theme.spacing.md,
            paddingVertical: theme.spacing.md,
            backgroundColor: pressed ? theme.colors.border : undefined,
          },
        ]}
      >
        <ThemedText size="callout" weight="semibold" style={styles.titleText}>
          {text}
        </ThemedText>
        <Animated.View
          style={[
            { transform: [{ rotate: unfolded ? '180deg' : '0deg' }] },
            reducedMotion || still ? null : transitionOf(unfolded ? 'unfold' : 'fold', 'transform'),
          ]}
        >
          <Icon name="chevron.down" />
        </Animated.View>
      </Pressable>
      <Fold open={unfolded} still={still}>
        {story.articles.map((article, index) => (
          <ArticleRow
            key={index}
            article={article}
            marked={marked.includes(article)}
            onOpen={onOpen}
          />
        ))}
      </Fold>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  title: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  titleText: {
    flex: 1,
  },
});
