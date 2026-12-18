import { useState } from 'react';
import { Linking, View } from 'react-native';

import { FollowRow } from '@/features/follow/FollowRow';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { useAnnounced } from '@/ui/useAnnounced';

import { ArticleLink } from './ArticleLink';
import type { Kept } from './keep';
import { KeepRow } from './KeepRow';
import { SourceLinks } from './SourceLinks';
import { StepText } from './StepText';
import { articlesOf, otherArticles, sentencesOf, type Edition, type EditionStory } from './stories';
import { editionTexts } from './texts';

type Props = {
  story: EditionStory;
  /** The edition it was read with: « Suivre » names the event by it. */
  edition: Edition;
  /** Its article in the library, or about to be; undefined until it is known. */
  kept: Kept | null | undefined;
};

/**
 * What an unfolded event tells (RG-119, RG-122): each sentence followed by its media, then the
 * media no sentence names; without a sentence, the title and the medium of each of its articles; a
 * next step as `StepText` tells it (RG-129). Then who wrote it, « Garder » (RG-125) and « Suivre »
 * (RG-128).
 */
export function StoryText({ story, edition, kept }: Props) {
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
      {story.follow != null ? (
        <StepText story={story} date={edition.date} onOpen={open} />
      ) : story.sentences.length === 0 ? (
        articlesOf(story).map((named) => (
          <ArticleLink key={named.name} named={named} withTitle onOpen={open} />
        ))
      ) : (
        <>
          {sentencesOf(story).map(({ text, articles }, index) => (
            <View key={index}>
              <ThemedText>{text}</ThemedText>
              <SourceLinks articles={articles} onOpen={open} />
            </View>
          ))}
          <SourceLinks articles={otherArticles(story)} intro={editionTexts.alsoIn} onOpen={open} />
        </>
      )}
      {failed ? (
        <ThemedText size="caption" color="danger" accessibilityRole="alert">
          {editionTexts.linkFailed}
        </ThemedText>
      ) : null}
      <ThemedText size="caption" color="textMuted" style={{ marginTop: theme.spacing.xs }}>
        {story.sentences.length === 0 ? editionTexts.byMedia : editionTexts.byAi}
      </ThemedText>
      {kept === undefined ? null : <KeepRow story={story} kept={kept} />}
      <FollowRow story={story} edition={edition} />
    </View>
  );
}
