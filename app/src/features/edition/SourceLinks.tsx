import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { ArticleLink } from './ArticleLink';
import type { NamedArticle } from './stories';

type Props = {
  articles: NamedArticle[];
  /** Before them: « Aussi dans ». */
  intro?: string;
  onOpen: (url: string) => void;
};

/** The media a sentence comes from, side by side, each opening its article; nothing without any. */
export function SourceLinks({ articles, intro, onOpen }: Props) {
  const theme = useTheme();
  if (articles.length === 0) {
    return null;
  }
  return (
    <View testID="edition-sources" style={[styles.row, { columnGap: theme.spacing.lg }]}>
      {intro === undefined ? null : (
        <ThemedText size="callout" color="textMuted">
          {intro}
        </ThemedText>
      )}
      {articles.map((named) => (
        // Its name is its own in the event.
        <ArticleLink key={named.name} named={named} onOpen={onOpen} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
});
