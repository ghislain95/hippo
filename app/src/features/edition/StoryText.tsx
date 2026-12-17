import { useState } from 'react';
import { Linking, View } from 'react-native';

import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { useAnnounced } from '@/ui/useAnnounced';

import { ArticleLink } from './ArticleLink';
import type { Kept } from './keep';
import { KeepRow } from './KeepRow';
import { SourceLinks } from './SourceLinks';
import { articlesOf, otherArticles, sentencesOf, type EditionStory } from './stories';
import { editionTexts } from './texts';

type Props = {
  story: EditionStory;
  /** Its article in the library, or about to be; undefined until it is known. */
  kept: Kept | null | undefined;
};

/**
 * What an unfolded event tells (RG-119, RG-122): each sentence followed by its media, then the
 * media no sentence names; without a sentence, the title and the medium of each of its articles.
 * Then who wrote it, and « Garder » (RG-125).
 */
export function StoryText({ story, kept }: Props) {
  const theme = useTheme();
  const [failed, setFailed] = useState(false);
  useAnnounced(failed ? editionTexts.linkFailed : null);

  const open = (url: string) => {
    setFailed(false);
    // The error is not kept: it can hold the address (ADR-0027).
    Linking.openURL(url).catch(() => setFailed(true));
  };
  return (
    <View style={{ paddingHorizontal: theme.spacing.lg, paddingBottom: theme.spacing.sm }}>
      {story.sentences.length === 0
        ? articlesOf(story).map((named) => (
            <ArticleLink key={named.name} named={named} withTitle onOpen={open} />
          ))
        : sentencesOf(story).map(({ text, articles }, index) => (
            <View key={index}>
              <ThemedText>{text}</ThemedText>
              <SourceLinks articles={articles} onOpen={open} />
            </View>
          ))}
      <SourceLinks articles={otherArticles(story)} intro={editionTexts.alsoIn} onOpen={open} />
      {failed ? (
        <ThemedText size="caption" color="danger" accessibilityRole="alert">
          {editionTexts.linkFailed}
        </ThemedText>
      ) : null}
      <ThemedText size="caption" color="textMuted" style={{ marginTop: theme.spacing.xs }}>
        {story.sentences.length === 0 ? editionTexts.byMedia : editionTexts.byAi}
      </ThemedText>
      {kept === undefined ? null : <KeepRow story={story} kept={kept} />}
    </View>
  );
}
