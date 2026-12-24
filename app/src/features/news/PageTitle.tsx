import { StyleSheet, View } from 'react-native';

import { Badge } from '@/ui/Badge';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { Title } from '@/ui/Title';
import { useTheme } from '@/ui/theme/useTheme';

import type { Look } from './looks';
import { languageBadge } from './texts';
import { TopicIcon } from './TopicIcon';

type Props = { name: string; look?: Look; language?: string | null };

/**
 * The name of a topic or of a source at the top of its page, whole: the large title of iOS would
 * cut it at the end of its line.
 */
export function PageTitle({ name, look, language = null }: Props) {
  const theme = useTheme();
  const large = useAccessibilityTextSize();
  const badge = languageBadge(language);
  return (
    <View style={[styles.title, { columnGap: theme.spacing.md, rowGap: theme.spacing.xs }]}>
      {look === undefined ? null : <TopicIcon {...look} />}
      <Title
        testID="news-name"
        // A heading does not hold in the width at the accessibility text sizes.
        size={large ? 'body' : 'heading'}
        accessibilityRole="header"
        style={styles.name}
      >
        {name}
      </Title>
      {badge === null ? null : <Badge label={badge} color="textMuted" />}
    </View>
  );
}

const styles = StyleSheet.create({
  title: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  name: {
    flexShrink: 1,
  },
});
