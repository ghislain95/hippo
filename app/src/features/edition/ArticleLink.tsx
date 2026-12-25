import { StyleSheet, View } from 'react-native';

import { isOpenable } from '@/ui/links';
import { Pressable } from '@/ui/motion/Pressable';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import type { NamedArticle } from './stories';

type Props = {
  named: NamedArticle;
  /** Its title above its medium, for an event without text; its medium alone otherwise. */
  withTitle?: boolean;
  onOpen: (url: string) => void;
};

/**
 * An article of an event, opened outside the app; plain text when its link is not a web one (RG-02).
 */
export function ArticleLink({ named: { article, name }, withTitle = false, onOpen }: Props) {
  const theme = useTheme();
  const openable = isOpenable(article.url);
  const label = `${name}, ${article.title}`;
  const nameColour = withTitle || !openable ? 'textMuted' : 'accent';
  const content = (
    <>
      {withTitle ? (
        <ThemedText color={openable ? 'accent' : 'text'}>{article.title}</ThemedText>
      ) : null}
      <View style={[styles.name, { gap: theme.spacing.xs }]}>
        <ThemedText
          size={withTitle ? 'caption' : 'callout'}
          color={nameColour}
          style={styles.nameText}
        >
          {name}
        </ThemedText>
      </View>
    </>
  );
  const box = {
    gap: theme.spacing.xxs,
    minWidth: theme.sizes.target,
    minHeight: theme.sizes.target,
    paddingVertical: theme.spacing.xs,
  };
  if (!openable) {
    return (
      <View accessible accessibilityLabel={label} style={[styles.box, box]}>
        {content}
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={label}
      onPress={() => onOpen(article.url)}
      drop={null}
      style={({ pressed }) => [styles.box, box, { opacity: pressed ? 0.6 : 1 }]}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: {
    flexShrink: 1,
    justifyContent: 'center',
  },
  name: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  nameText: {
    flexShrink: 1,
  },
});
