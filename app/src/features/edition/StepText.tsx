import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { formatDateAlone, shiftDay } from '@/ui/dates';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { ArticleLink } from './ArticleLink';
import { Disagreement } from './Disagreement';
import { RowAction } from './RowAction';
import { SourceLinks } from './SourceLinks';
import { articlesOf, otherArticles, sentencesOf, type EditionStory } from './stories';
import { controlLabel, editionTexts, followedTexts, previousLabel } from './texts';

type Props = {
  /** A next step of `followed`: it carries `follow`. */
  story: EditionStory;
  /** The day of its edition, to say « Hier » of the step before. */
  date: string;
  onOpen: (url: string) => void;
};

/**
 * What an unfolded next step tells (RG-129, news-follow design D14): its facts with their media,
 * or the title and the medium of each of its articles without a sentence, then what the media
 * disagree on, then the step before as the thread keeps it, and « Voir le fil ». Whole by itself:
 * it names the thread by the step's `follow`.
 */
export function StepText({ story, date, onOpen }: Props) {
  const theme = useTheme();
  const router = useRouter();
  const sentences = sentencesOf(story);
  const previous = story.follow?.previous ?? null;
  const id = story.follow?.id;
  const previousDay =
    previous === null
      ? null
      : previous.date === shiftDay(date, -1)
        ? followedTexts.yesterday
        : (formatDateAlone(previous.date) ?? previous.date);

  return (
    <View>
      {sentences.length === 0
        ? articlesOf(story).map((named) => (
            <ArticleLink key={named.name} named={named} withTitle onOpen={onOpen} />
          ))
        : null}
      {sentences
        .filter(({ kind }) => kind === 'fact')
        .map(({ text, articles }, index) => (
          <View key={index}>
            <ThemedText>{text}</ThemedText>
            <SourceLinks articles={articles} onOpen={onOpen} />
          </View>
        ))}
      <SourceLinks articles={otherArticles(story)} intro={editionTexts.alsoIn} onOpen={onOpen} />
      <Disagreement
        sentences={sentences.filter(({ kind }) => kind === 'disagreement')}
        onOpen={onOpen}
      />
      {previous === null || previousDay === null ? null : (
        <View
          testID="previous-step"
          // Read at once: « Avant, hier : <its title> ».
          accessible
          accessibilityLabel={previousLabel(previousDay, previous.title)}
          style={{
            gap: theme.spacing.xxs,
            marginTop: theme.spacing.sm,
            paddingLeft: theme.spacing.md,
            borderLeftWidth: theme.sizes.thinBar,
            borderLeftColor: theme.colors.border,
          }}
        >
          <ThemedText size="caption" weight="semibold" color="textMuted">
            {previousDay}
          </ThemedText>
          <ThemedText size="callout" color="textMuted">
            {previous.title}
          </ThemedText>
        </View>
      )}
      {id === undefined ? null : (
        <View style={{ alignItems: 'flex-start' }}>
          <RowAction
            label={followedTexts.thread}
            accessibilityLabel={controlLabel(followedTexts.thread, story)}
            onPress={() => router.navigate({ pathname: '/follows/[id]', params: { id } })}
          />
        </View>
      )}
    </View>
  );
}
