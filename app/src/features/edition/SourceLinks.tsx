import { StyleSheet, View } from 'react-native';

import { useTheme } from '@/ui/theme/useTheme';

import { ArticleLink } from './ArticleLink';
import type { NamedArticle } from './stories';

type Props = {
  articles: NamedArticle[];
  onOpen: (url: string) => void;
};

/** The media a sentence comes from, side by side, each opening its article; nothing without any. */
export function SourceLinks({ articles, onOpen }: Props) {
  const theme = useTheme();
  if (articles.length === 0) {
    return null;
  }
  return (
    <View testID="edition-sources" style={[styles.row, { columnGap: theme.spacing.lg }]}>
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
