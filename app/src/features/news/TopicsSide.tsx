import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { categoryFill } from '@/ui/colour';
import { Fold } from '@/ui/motion/Fold';
import { FoldRows } from '@/ui/motion/FoldRows';
import { RowGroup } from '@/ui/RowGroup';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { proposedTopics, sourceGroups, type NewsChoices, type NewsTopic } from './choices';
import { EmptyRow } from './EmptyRow';
import { FilledCard } from './FilledCard';
import { GENERAL_LOOK, lookOf } from './looks';
import { PlusHeading } from './PlusHeading';
import { ProposedCard } from './ProposedCard';
import { costText, failingCount, newsTexts, sourceCount, spoken } from './texts';
import { WeightGauge } from './WeightGauge';

type Props = { choices: NewsChoices; editable: boolean };

/** How many sources tell what a proposal is about. */
const EXAMPLES = 3;

/** How far the shadow of a card goes, in points. */
const SHADOW = 16;

/**
 * The side « Thèmes » (news-screens design D3): the general news and the topics followed, each a card in
 * its colour, those proposed, paler, then what it costs.
 */
export function TopicsSide({ choices, editable }: Props) {
  const theme = useTheme();
  const router = useRouter();
  const { topics } = choices;
  return (
    <>
      <Cards heading={<RowGroup title={newsTexts.news} />}>
        <GeneralCard choices={choices} />
      </Cards>
      <Cards
        heading={
          <PlusHeading
            title={newsTexts.followed}
            plus={newsTexts.create}
            disabled={!editable}
            onPress={() => router.navigate('/news-topic')}
          />
        }
        footnote={newsTexts.perMorning}
      >
        <FoldRows gap={theme.spacing.md} bleed={SHADOW}>
          {topics.length === 0 ? (
            <RowGroup key="none">
              <EmptyRow text={newsTexts.noTopic} />
            </RowGroup>
          ) : null}
          {topics.map((topic, index) => (
            <TopicCard key={topic.id} topic={topic} editable={editable} order={index + 1} />
          ))}
        </FoldRows>
      </Cards>
      <Proposals choices={choices} editable={editable} after={topics.length + 1} />
      <Cost choices={choices} />
    </>
  );
}

/** What is under a title of the side, a card or a group under the other. */
function Cards({
  heading,
  footnote,
  children,
}: {
  heading: ReactNode;
  footnote?: string;
  children: ReactNode;
}) {
  const theme = useTheme();
  return (
    <View style={{ gap: theme.spacing.md }}>
      {heading}
      {children}
      {footnote === undefined ? null : <RowGroup footnote={footnote} />}
    </View>
  );
}

function GeneralCard({ choices }: { choices: NewsChoices }) {
  const router = useRouter();
  const { general, failing } = sourceGroups(choices);
  const count = failing.filter(({ section }) => section === 'general').length;
  const alert = count === 0 ? null : failingCount(count);
  const sources = sourceCount(general.length);
  return (
    <FilledCard
      testID="general-card"
      id={0}
      symbol={GENERAL_LOOK.symbol}
      colours={categoryFill(GENERAL_LOOK.colour)}
      name={newsTexts.general}
      caption={sources}
      alert={alert}
      label={spoken(newsTexts.general, sources, alert)}
      onPress={() => router.navigate('/news/general')}
      order={0}
    />
  );
}

type TopicProps = { topic: NewsTopic; editable: boolean; order: number };

/** A topic followed: it opens its page, and its weight is set on it (RG-141). */
function TopicCard({ topic, editable, order }: TopicProps) {
  const router = useRouter();
  const { symbol, colour } = lookOf(topic.key);
  const colours = categoryFill(colour);
  const sources = sourceCount(topic.feed_ids.length);
  return (
    <FilledCard
      testID="topic-card"
      id={topic.id}
      symbol={symbol}
      colours={colours}
      name={topic.name}
      caption={sources}
      words={topic.text}
      label={spoken(topic.name, sources)}
      onPress={() =>
        router.navigate({ pathname: '/news/topic/[id]', params: { id: String(topic.id) } })
      }
      order={order}
    >
      <WeightGauge topic={topic} editable={editable} colours={colours} />
    </FilledCard>
  );
}

function Proposals({ choices, editable, after }: Props & { after: number }) {
  const theme = useTheme();
  const router = useRouter();
  const proposals = proposedTopics(choices);
  return (
    <Fold testID="proposals" open={proposals.length > 0} gap={theme.spacing.lg} bleed={SHADOW}>
      <Cards heading={<RowGroup title={newsTexts.proposed} />}>
        <View style={[styles.proposals, { gap: theme.spacing.md }]}>
          {proposals.map(({ key, name, feeds }, index) => (
            <ProposedCard
              key={key}
              look={lookOf(key)}
              name={name}
              examples={feeds.slice(0, EXAMPLES).map((feed) => feed.name)}
              disabled={!editable}
              onPress={() => router.navigate({ pathname: '/news-topic', params: { key } })}
              order={after + index}
            />
          ))}
        </View>
      </Cards>
    </Fold>
  );
}

function Cost({ choices }: { choices: NewsChoices }) {
  const theme = useTheme();
  const cost = costText(choices);
  return (
    <RowGroup title={newsTexts.cost} footnote={newsTexts.costNote}>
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
    </RowGroup>
  );
}

const styles = StyleSheet.create({
  cost: {
    justifyContent: 'center',
  },
  proposals: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
});
