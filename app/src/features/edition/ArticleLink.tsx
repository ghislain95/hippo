import { Pressable, StyleSheet, View } from 'react-native';

import { isOpenable } from '@/ui/links';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import type { NamedArticle } from './stories';

type Props = {
  named: NamedArticle;
  /** Its title above its medium, for an event without text; its medium alone otherwise. */
  withTitle?: boolean;
  onOpen: (url: string) => void;
};

/** An article of an event, opened outside the app; plain text when its link is not a web one (RG-02). */
export function ArticleLink({ named: { article, name }, withTitle = false, onOpen }: Props) {
  const theme = useTheme();
  const openable = isOpenable(article.url);
  const text = withTitle ? (
    <>
      <ThemedText color={openable ? 'accent' : 'text'}>{article.title}</ThemedText>
      <ThemedText size="caption" color="textMuted">
        {name}
      </ThemedText>
    </>
  ) : (
    <ThemedText size="callout" color={openable ? 'accent' : 'textMuted'}>
      {name}
    </ThemedText>
  );
  const box = {
    gap: theme.spacing.xxs,
    minWidth: theme.sizes.target,
    minHeight: theme.sizes.target,
    paddingVertical: theme.spacing.xs,
  };
  if (!openable) {
    return <View style={[styles.box, box]}>{text}</View>;
  }
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${name}, ${article.title}`}
      onPress={() => onOpen(article.url)}
      style={({ pressed }) => [styles.box, box, { opacity: pressed ? 0.6 : 1 }]}
    >
      {text}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: {
    flexShrink: 1,
    justifyContent: 'center',
  },
});
