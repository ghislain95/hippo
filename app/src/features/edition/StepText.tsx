import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { formatDateAlone, shiftDay } from '@/ui/dates';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { Disagreement } from './Disagreement';
import { RowAction } from './RowAction';
import { SourceTag } from './SourceTag';
import { sentencesOf, type EditionStory, type ToldSentence } from './stories';
import { controlLabel, followedTexts, previousLabel } from './texts';

type Props = {
  /** A next step of `followed`: it carries `follow`. */
  story: EditionStory;
  /** The day of its edition, to say « Hier » of the step before. */
  date: string;
  /** A tag is touched: the media unfold, its articles marked. */
  onTag: (sentence: ToldSentence) => void;
};

/**
 * What a next step tells after its facts (RG-129, news-follow design D14, edition-redesign design
 * D11): what the media disagree on, each sentence with its tag, then the step before as the thread
 * keeps it, and « Voir le fil ». Whole by itself: it names the thread by the step's `follow`.
 */
export function StepText({ story, date, onTag }: Props) {
  const theme = useTheme();
  const router = useRouter();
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
      <Disagreement
        sentences={sentencesOf(story).filter(({ kind }) => kind === 'disagreement')}
        sources={(sentence) => <SourceTag sentence={sentence} onPress={onTag} />}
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
