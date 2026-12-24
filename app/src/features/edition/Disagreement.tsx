import type { ReactNode } from 'react';
import { View } from 'react-native';

import { tint } from '@/ui/colour';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import type { ToldSentence } from './stories';
import { followedTexts } from './texts';

type Props = {
  /** The disagreements of a step, each with its media; nothing is drawn without any. */
  sentences: readonly ToldSentence[];
  /** What follows each sentence: its links in a thread, its tag on the screen of an event. */
  sources: (sentence: ToldSentence) => ReactNode;
};

/**
 * What the media do not say alike, set apart under its title (RG-129, news-follow design D14): who
 * affirms what, each sentence with its media. Whole by itself: a step of an edition and a step of a
 * thread draw it the same way, but for what follows each sentence.
 */
export function Disagreement({ sentences, sources }: Props) {
  const theme = useTheme();
  if (sentences.length === 0) {
    return null;
  }
  return (
    <View
      testID="disagreement"
      style={{
        gap: theme.spacing.xxs,
        marginVertical: theme.spacing.sm,
        paddingTop: theme.spacing.md,
        paddingHorizontal: theme.spacing.md,
        paddingBottom: theme.spacing.xs,
        borderRadius: theme.radius.control,
        // At `MAX_TINT`: the warning and the texts keep 4.5:1 on it (`Disagreement.test`).
        backgroundColor: tint(theme.colors.warning, theme.colors.surface),
      }}
    >
      <ThemedText size="caption" weight="semibold" color="warning" accessibilityRole="header">
        {followedTexts.disagreement}
      </ThemedText>
      {sentences.map((sentence, index) => (
        <View key={index}>
          <ThemedText>{sentence.text}</ThemedText>
          {sources(sentence)}
        </View>
      ))}
    </View>
  );
}
