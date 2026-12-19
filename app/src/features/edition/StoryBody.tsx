import { View } from 'react-native';

import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { SourceTag } from './SourceTag';
import { StepText } from './StepText';
import { sentencesOf, type EditionStory, type ToldSentence } from './stories';

type Props = {
  story: EditionStory;
  /** The day of its edition. */
  date: string;
  /** A tag is touched: the media unfold, its articles marked. */
  onTag: (sentence: ToldSentence) => void;
};

/**
 * What an event tells (RG-119, RG-122, RG-129, edition-redesign design D11): each sentence, in the
 * size of the body, followed by the tag of its media; for a next step, its facts, then what the
 * media disagree on, the step before and « Voir le fil ». An event without sentence tells nothing
 * here: its articles are the list of its media.
 */
export function StoryBody({ story, date, onTag }: Props) {
  const theme = useTheme();
  const step = story.follow != null;
  // A disagreement is told apart, in a next step only (RG-129).
  const told = sentencesOf(story).filter(({ kind }) => !step || kind === 'fact');
  return (
    <View testID="story-body" style={{ gap: theme.spacing.sm }}>
      {told.map((sentence, index) => (
        <View key={index}>
          <ThemedText size="body">{sentence.text}</ThemedText>
          <SourceTag sentence={sentence} onPress={onTag} />
        </View>
      ))}
      {step ? <StepText story={story} date={date} onTag={onTag} /> : null}
    </View>
  );
}
