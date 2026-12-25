import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { tint } from '@/ui/colour';
import { Icon } from '@/ui/Icon';
import { isOpenable } from '@/ui/links';
import { Pressable } from '@/ui/motion/Pressable';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { acceptsAi } from './keep';
import { initialOf } from './MediaInitials';
import type { EditionArticle } from './stories';
import { storyTexts } from './texts';

type Props = {
  article: EditionArticle;
  /** A sentence whose tag was touched comes from it. */
  marked: boolean;
  onOpen: (url: string) => void;
};

/** What the AI did of an article; null when the server does not tell. */
function aiText(article: EditionArticle): string | null {
  const accepts = acceptsAi(article);
  return accepts === null ? null : accepts ? storyTexts.readByAi : storyTexts.titleOnly;
}

/** « Octet, Le marais gagne du terrain, lu par l'IA ». */
export function articleLabel(article: EditionArticle): string {
  const said = aiText(article);
  return [article.media, article.title, said === null ? null : lowered(said)]
    .filter((part) => part !== null)
    .join(', ');
}

const lowered = (text: string) => `${text.charAt(0).toLowerCase()}${text.slice(1)}`;

/**
 * An article of an event in the list of its media (RG-02, RG-112, RG-122, edition-redesign design
 * D11): the initial and the name of its medium, its title, what the AI did of it, and, for a web
 * link only, the mark that it opens outside the app. Any other link is plain text.
 */
export function ArticleRow({ article, marked, onOpen }: Props) {
  const theme = useTheme();
  const { fontScale } = useWindowDimensions();
  const openable = isOpenable(article.url);
  const said = aiText(article);
  const size = theme.sizes.initial * fontScale;
  const content = (
    <>
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[
          styles.initial,
          {
            width: size,
            height: size,
            borderRadius: theme.radius.pill,
            backgroundColor: theme.colors.background,
            borderColor: theme.colors.border,
          },
        ]}
      >
        <ThemedText size="caption" weight="semibold" color="textMuted">
          {initialOf(article.media)}
        </ThemedText>
      </View>
      <View style={[styles.texts, { gap: theme.spacing.xxs }]}>
        <ThemedText size="caption" weight="semibold" color="textMuted">
          {article.media}
        </ThemedText>
        <ThemedText size="callout" color={openable ? 'text' : 'textMuted'}>
          {article.title}
        </ThemedText>
        {said === null ? null : (
          <ThemedText size="caption" color="textMuted">
            {said}
          </ThemedText>
        )}
      </View>
      {openable ? <Icon name="arrow.up.right" size="callout" color="accent" /> : null}
    </>
  );
  const box = {
    gap: theme.spacing.md,
    minHeight: theme.sizes.target,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.md,
    // Under the title of the list, or the article before.
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: theme.colors.border,
    // At `MAX_TINT`, as the box of the disagreements: its texts keep their contrast.
    backgroundColor: marked ? tint(theme.colors.accent, theme.colors.surface) : undefined,
  };
  if (!openable) {
    return (
      <View
        testID="article-row"
        accessible
        accessibilityLabel={articleLabel(article)}
        accessibilityState={{ selected: marked }}
        style={[styles.row, box]}
      >
        {content}
      </View>
    );
  }
  return (
    <Pressable
      testID="article-row"
      accessibilityRole="link"
      accessibilityLabel={articleLabel(article)}
      accessibilityState={{ selected: marked }}
      onPress={() => onOpen(article.url)}
      drop={null}
      style={({ pressed }) => [styles.row, box, pressed ? { opacity: 0.6 } : null]}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    alignItems: 'flex-start',
    flexDirection: 'row',
  },
  initial: {
    alignItems: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    justifyContent: 'center',
  },
  texts: {
    flex: 1,
  },
});
