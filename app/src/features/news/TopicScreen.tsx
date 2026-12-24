import { useNavigation, useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { confirm } from '@/features/classification/dialogs';
import { ChoiceSegment, type SegmentOption } from '@/ui/ChoiceSegment';
import { Pressable } from '@/ui/motion/Pressable';
import { RowGroup } from '@/ui/RowGroup';
import { stateIcons } from '@/ui/stateIcons';
import { StateMessage } from '@/ui/StateMessage';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { useNow } from '@/ui/useNow';

import { ActionRow } from './ActionRow';
import {
  topicOf,
  topicRows,
  type NewsChoices,
  type NewsTopic,
  type SourceRow,
  type TopicWeight,
} from './choices';
import { lookOf } from './looks';
import { NewsPage } from './NewsPage';
import { PageTitle } from './PageTitle';
import { SourceSwitch } from './SourceSwitch';
import { newsTexts, stopConfirmation, weightNames } from './texts';
import { useNewsWrites, wasDone } from './useNewsWrites';

/**
 * The page of a topic (RG-126): its words, its place in Ta veille (RG-141), its sources and those
 * proposed for it, and its end.
 */
export function TopicScreen({ topicId }: { topicId: number }) {
  return (
    <NewsPage testID="news-topic-screen">
      {(choices, editable) => {
        const topic = topicOf(choices, topicId);
        return topic === null ? (
          <StateMessage icon={stateIcons.gone} title={newsTexts.topicGone} />
        ) : (
          <TopicPage choices={choices} topic={topic} editable={editable} />
        );
      }}
    </NewsPage>
  );
}

type Props = {
  choices: NewsChoices;
  topic: NewsTopic;
  editable: boolean;
};

const sameKeys = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((key, i) => key === b[i]);

function TopicPage({ choices, topic, editable }: Props) {
  const router = useRouter();
  const navigation = useNavigation();
  const now = useNow();
  const writes = useNewsWrites();
  // The rows drawn since the page opened keep their place, the sources untied since included.
  const [shown, setShown] = useState<string[]>([]);
  const rows = topicRows(choices, topic, shown);
  const keys = rows.map(({ key }) => key);
  if (!sameKeys(keys, shown)) {
    setShown(keys);
  }

  const change = async ({ feed, key }: SourceRow, on: boolean) =>
    wasDone(
      feed === null
        ? await writes.addFeed({ catalogue_feed: key, section: 'tech', topic_ids: [topic.id] })
        : await writes.changeLink({ topicId: topic.id, feedId: feed.id, linked: on }),
      'link',
    );

  const stop = async () => {
    if (writes.refuseWhenBusy() || !(await confirm(stopConfirmation(topic.name)))) {
      return;
    }
    // On another screen meanwhile, that one stays; this one, found again, says that the topic is gone.
    if (wasDone(await writes.unfollowTopic(topic.id), 'topic') && navigation.isFocused()) {
      router.dismissTo('/news');
    }
  };

  const params = { id: String(topic.id) };
  return (
    <>
      <PageTitle name={topic.name} look={lookOf(topic.key)} />
      <RowGroup title={newsTexts.words}>
        <Words
          text={topic.text}
          disabled={!editable}
          onPress={() => router.navigate({ pathname: '/news-topic', params })}
        />
      </RowGroup>
      <Weight topic={topic} editable={editable} />
      <RowGroup
        title={newsTexts.itsSources}
        // Under the rows, which stay in place when the last one is untied.
        footnote={topic.feed_ids.length === 0 ? newsTexts.withoutSource : newsTexts.retainedMeaning}
      >
        {rows.map((row) => (
          <SourceSwitch
            key={row.key}
            row={row}
            now={now}
            disabled={!editable}
            onChange={(on) => change(row, on)}
          />
        ))}
        <ActionRow
          label={newsTexts.add}
          icon="plus"
          disabled={!editable}
          onPress={() =>
            router.navigate({ pathname: '/news-feed', params: { topic: String(topic.id) } })
          }
        />
      </RowGroup>
      <RowGroup footnote={newsTexts.sorting}>
        <ActionRow
          label={newsTexts.stop}
          destructive
          disabled={!editable}
          onPress={() => void stop()}
        />
      </RowGroup>
    </>
  );
}

const WEIGHTS: readonly SegmentOption<TopicWeight>[] = (['more', 'normal', 'less'] as const).map(
  (value) => ({ value, label: weightNames[value] }),
);

/**
 * « Place dans Ta veille » (RG-141, dismiss-learns design D8): « Plus », « Normal », « Moins », sent
 * at once as every change of the page; the choice shows until the server answers, then the topic it
 * answered, or the weight before when it did not.
 */
function Weight({ topic, editable }: { topic: NewsTopic; editable: boolean }) {
  const theme = useTheme();
  const writes = useNewsWrites();
  const [asked, setAsked] = useState<TopicWeight | null>(null);

  const choose = async (weight: TopicWeight) => {
    setAsked(weight);
    wasDone(await writes.updateTopic({ id: topic.id, body: { weight } }), 'topic');
    setAsked(null);
  };

  return (
    <RowGroup title={newsTexts.weight} footnote={newsTexts.weightNote}>
      <View style={{ padding: theme.spacing.sm }}>
        <ChoiceSegment
          label={newsTexts.weight}
          options={WEIGHTS}
          selected={asked ?? topic.weight}
          disabled={!editable}
          onChange={(weight) => void choose(weight)}
        />
      </View>
    </RowGroup>
  );
}

type WordsProps = { text: string; disabled: boolean; onPress: () => void };

/** The words of a topic, whole: they open the form that changes them. */
function Words({ text, disabled, onPress }: WordsProps) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint={newsTexts.wordsHint}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        gap: theme.spacing.sm,
        minHeight: theme.sizes.target,
        paddingHorizontal: theme.spacing.lg,
        paddingVertical: theme.spacing.md,
        backgroundColor: pressed ? theme.colors.border : undefined,
      })}
    >
      <ThemedText>{text}</ThemedText>
      <ThemedText size="callout" color={disabled ? 'textMuted' : 'accent'}>
        {newsTexts.changeWords}
      </ThemedText>
    </Pressable>
  );
}
