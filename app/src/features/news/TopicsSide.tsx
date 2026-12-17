import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { SettingsSection } from '@/features/settings/SettingsSection';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { ActionRow } from './ActionRow';
import { proposedTopics, sourceGroups, type NewsChoices, type NewsTopic } from './choices';
import { EmptyRow } from './EmptyRow';
import { GENERAL_LOOK, lookOf } from './looks';
import { NewsRow } from './NewsRow';
import { costText, failingCount, newsTexts, sourceCount, spoken } from './texts';
import { TopicIcon } from './TopicIcon';

type Props = { choices: NewsChoices; editable: boolean };

/** The words of a topic are read in full on its page: here, how they start. */
const WORDS_LINES = 1;
/** How many sources tell what a proposal is about. */
const EXAMPLES = 3;

/** The side « Thèmes »: the general news, the topics followed, those proposed, what it costs. */
export function TopicsSide({ choices, editable }: Props) {
  const router = useRouter();
  const { general, failing } = sourceGroups(choices);
  const generalFailing = failing.filter(({ section }) => section === 'general').length;
  const generalWarning = generalFailing === 0 ? null : failingCount(generalFailing);
  return (
    <>
      <SettingsSection title={newsTexts.news}>
        <NewsRow
          name={newsTexts.general}
          caption={sourceCount(general.length)}
          state={generalWarning}
          alert
          label={spoken(newsTexts.general, sourceCount(general.length), generalWarning)}
          leading={<TopicIcon {...GENERAL_LOOK} />}
          onPress={() => router.navigate('/news/general')}
        />
      </SettingsSection>
      <SettingsSection title={newsTexts.followed} footnote={newsTexts.perMorning}>
        {choices.topics.length === 0 ? <EmptyRow text={newsTexts.noTopic} /> : null}
        {choices.topics.map((topic) => (
          <TopicRow key={topic.id} topic={topic} />
        ))}
        <ActionRow
          label={newsTexts.create}
          icon="plus"
          disabled={!editable}
          onPress={() => router.navigate('/news-topic')}
        />
      </SettingsSection>
      <Proposals choices={choices} editable={editable} />
      <Cost choices={choices} />
    </>
  );
}

function TopicRow({ topic }: { topic: NewsTopic }) {
  const router = useRouter();
  return (
    <NewsRow
      name={topic.name}
      caption={topic.text}
      captionLines={WORDS_LINES}
      label={spoken(topic.name, sourceCount(topic.feed_ids.length))}
      leading={<TopicIcon {...lookOf(topic.key)} />}
      onPress={() =>
        router.navigate({ pathname: '/news/topic/[id]', params: { id: String(topic.id) } })
      }
    />
  );
}

function Proposals({ choices, editable }: Props) {
  const router = useRouter();
  const proposals = proposedTopics(choices);
  if (proposals.length === 0) {
    return null;
  }
  return (
    <SettingsSection title={newsTexts.proposed}>
      {proposals.map(({ key, name, feeds }) => {
        const examples = feeds.slice(0, EXAMPLES).map((feed) => feed.name);
        return (
          <NewsRow
            key={key}
            name={name}
            caption={examples.length === 0 ? null : examples.join(', ')}
            label={spoken(name, ...examples)}
            hint={newsTexts.proposedHint}
            leading={<TopicIcon {...lookOf(key)} />}
            trailing="plus"
            disabled={!editable}
            onPress={() => router.navigate({ pathname: '/news-topic', params: { key } })}
          />
        );
      })}
    </SettingsSection>
  );
}

function Cost({ choices }: { choices: NewsChoices }) {
  const theme = useTheme();
  const cost = costText(choices);
  return (
    <SettingsSection title={newsTexts.cost} footnote={newsTexts.costNote}>
      <View
        accessible
        accessibilityLabel={spoken(newsTexts.cost, cost)}
        style={[
          styles.cost,
          {
            minHeight: theme.sizes.target,
            paddingHorizontal: theme.spacing.lg,
            paddingVertical: theme.spacing.md,
          },
        ]}
      >
        <ThemedText weight="semibold">{cost}</ThemedText>
      </View>
    </SettingsSection>
  );
}

const styles = StyleSheet.create({
  cost: {
    justifyContent: 'center',
  },
});
