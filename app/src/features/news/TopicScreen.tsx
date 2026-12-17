import { useNavigation, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable } from 'react-native';

import { confirm } from '@/features/classification/dialogs';
import { SettingsSection } from '@/features/settings/SettingsSection';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { useNow } from '@/ui/useNow';

import { ActionRow } from './ActionRow';
import { topicOf, topicRows, type NewsChoices, type NewsTopic, type SourceRow } from './choices';
import { EmptyRow } from './EmptyRow';
import { lookOf } from './looks';
import { NewsPage } from './NewsPage';
import { PageTitle } from './PageTitle';
import { SourceSwitch } from './SourceSwitch';
import { newsTexts, stopConfirmation } from './texts';
import { useNewsWrites, wasDone } from './useNewsWrites';

/** The page of a topic (RG-126): its words, its sources and those proposed for it, and its end. */
export function TopicScreen({ topicId }: { topicId: number }) {
  /** Being stopped: still drawn while the page of the watch comes back. */
  const [stopping, setStopping] = useState<NewsTopic | null>(null);
  return (
    <NewsPage testID="news-topic-screen">
      {(choices, editable) => {
        const topic = topicOf(choices, topicId) ?? stopping;
        return topic === null ? (
          <ThemedText color="textMuted">{newsTexts.topicGone}</ThemedText>
        ) : (
          <TopicPage choices={choices} topic={topic} editable={editable} onStopping={setStopping} />
        );
      }}
    </NewsPage>
  );
}

type Props = {
  choices: NewsChoices;
  topic: NewsTopic;
  editable: boolean;
  onStopping: (topic: NewsTopic | null) => void;
};

const sameKeys = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((key, i) => key === b[i]);

function TopicPage({ choices, topic, editable, onStopping }: Props) {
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
    if (!(await confirm(stopConfirmation(topic.name)))) {
      return;
    }
    onStopping(topic);
    if (!wasDone(await writes.unfollowTopic(topic.id), 'topic')) {
      onStopping(null);
    } else if (navigation.isFocused()) {
      router.dismissTo('/news');
    }
  };

  const params = { id: String(topic.id) };
  return (
    <>
      <PageTitle name={topic.name} look={lookOf(topic.key)} />
      <SettingsSection title={newsTexts.words}>
        <Words
          text={topic.text}
          disabled={!editable}
          onPress={() => router.navigate({ pathname: '/news-topic', params })}
        />
      </SettingsSection>
      <SettingsSection title={newsTexts.itsSources} footnote={newsTexts.retainedMeaning}>
        {topic.feed_ids.length === 0 ? <EmptyRow text={newsTexts.withoutSource} /> : null}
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
      </SettingsSection>
      <SettingsSection footnote={newsTexts.sorting}>
        <ActionRow
          label={newsTexts.stop}
          destructive
          disabled={!editable}
          onPress={() => void stop()}
        />
      </SettingsSection>
    </>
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
