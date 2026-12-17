import { Pressable, StyleSheet, View } from 'react-native';

import { isOpenable } from '@/ui/links';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { AiMark } from './AiMark';
import { acceptsAi } from './keep';
import type { NamedArticle } from './stories';
import { editionTexts } from './texts';

type Props = {
  named: NamedArticle;
  /** Its title above its medium, for an event without text; its medium alone otherwise. */
  withTitle?: boolean;
  onOpen: (url: string) => void;
};

/**
 * An article of an event, opened outside the app; plain text when its link is not a web one (RG-02).
 * Its medium is marked when it accepts the AI (RG-122).
 */
export function ArticleLink({ named: { article, name }, withTitle = false, onOpen }: Props) {
  const theme = useTheme();
  const openable = isOpenable(article.url);
  const marked = acceptsAi(article) === true;
  const label = [name, marked ? editionTexts.markLabel : null, article.title]
    .filter((part) => part !== null)
    .join(', ');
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
        {marked ? <AiMark /> : null}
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
