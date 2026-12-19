import { StyleSheet, View } from 'react-native';

import { Icon } from '@/ui/Icon';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { mediaOf, type EditionStory } from './stories';
import { storyTexts, writtenByText } from './texts';

/**
 * Who wrote the text of an event, under its title (RG-116, RG-119, RG-122, edition-redesign design
 * D11): the AI, from how many media, and that it can be wrong; or the titles of the media alone.
 */
export function WrittenBy({ story }: { story: EditionStory }) {
  const theme = useTheme();
  const byAi = story.sentences.length > 0;
  return (
    <View
      testID="written-by"
      accessible
      style={[
        styles.box,
        {
          gap: theme.spacing.sm,
          padding: theme.spacing.md,
          borderRadius: theme.radius.control,
          borderColor: theme.colors.border,
          backgroundColor: theme.colors.surface,
        },
      ]}
    >
      <Icon name={byAi ? 'sparkles' : 'newspaper'} size="callout" color="textMuted" />
      <ThemedText size="caption" color="textMuted" style={styles.text}>
        {byAi ? writtenByText(mediaOf(story).length) : storyTexts.titlesOnly}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    alignItems: 'flex-start',
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
  },
  text: {
    flex: 1,
  },
});
