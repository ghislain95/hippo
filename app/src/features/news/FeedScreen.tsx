import { useState } from 'react';
import { View } from 'react-native';

import { SettingsRow } from '@/features/settings/SettingsRow';
import { FoldRows } from '@/ui/motion/FoldRows';
import { RowGroup } from '@/ui/RowGroup';
import { stateIcons } from '@/ui/stateIcons';
import { StateMessage } from '@/ui/StateMessage';
import { useTheme } from '@/ui/theme/useTheme';
import { useFocusWhen } from '@/ui/useFocusWhen';
import { useNow } from '@/ui/useNow';

import { canServe, feedOf, type NewsChoices, type NewsFeed } from './choices';
import { EmptyRow } from './EmptyRow';
import { FeedTrouble } from './FeedTrouble';
import { NewsPage } from './NewsPage';
import { PageTitle } from './PageTitle';
import { SwitchRow } from './SwitchRow';
import { describeFound, factsOf, newsTexts, stateText } from './texts';
import { TopicTick } from './TopicTick';
import { useNewsWrites, wasDone } from './useNewsWrites';

/** The page of a source (RG-111, RG-127): read or not, for which topics, what it brings. */
export function FeedScreen({ feedId }: { feedId: number }) {
  return (
    <NewsPage testID="news-feed-screen">
      {(choices, editable) => {
        const feed = feedOf(choices, feedId);
        return feed === null ? (
          <StateMessage icon={stateIcons.gone} title={newsTexts.feedGone} />
        ) : (
          <FeedPage choices={choices} feed={feed} editable={editable} />
        );
      }}
    </NewsPage>
  );
}

type Props = { choices: NewsChoices; feed: NewsFeed; editable: boolean };

function FeedPage({ choices, feed, editable }: Props) {
  const theme = useTheme();
  const now = useNow();
  const writes = useNewsWrites();
  const isTroubled = feed.status === 'failing' || feed.status === 'silent';
  // The control pressed is gone with the trouble, or with its end: what takes its place is read.
  const [settled, setSettled] = useState(false);
  const [found, setFound] = useState(false);
  const readSwitch = useFocusWhen(settled && !isTroubled);
  const trouble = useFocusWhen(found && isTroubled);

  const setActive = async (active: boolean) => {
    const outcome = await writes.updateFeed({ id: feed.id, body: { active } });
    if (outcome.kind === 'done') {
      setSettled(!active && isTroubled);
      setFound(outcome.data.status === 'failing' || outcome.data.status === 'silent');
    }
    return wasDone(outcome, 'feed');
  };

  return (
    <>
      <PageTitle name={feed.name} language={feed.language} />
      {/* What is wrong gives its place to the switch, and the other way round. */}
      <FoldRows gap={theme.spacing.lg}>
        {isTroubled ? (
          <View key="trouble" style={{ gap: theme.spacing.lg }}>
            <FeedTrouble
              ref={trouble}
              feed={feed}
              now={now}
              editable={editable}
              onCut={() => setActive(false)}
              onRetried={() => setSettled(true)}
            />
          </View>
        ) : (
          <RowGroup key="read">
            <SwitchRow
              ref={readSwitch}
              name={newsTexts.read}
              // Whatever its state: what is below would move under the finger.
              caption={describeFound(feed)}
              label={newsTexts.read}
              switchLabel={newsTexts.read}
              on={feed.status !== 'cut'}
              disabled={!editable}
              onChange={setActive}
            />
          </RowGroup>
        )}
      </FoldRows>
      {feed.section === 'general' ? null : (
        <Topics choices={choices} feed={feed} editable={editable} now={now} />
      )}
      <RowGroup
        title={newsTexts.facts}
        footnote={feed.link_only ? newsTexts.linkOnlyFeed : undefined}
      >
        {factsOf(feed, now).map(([label, value]) => (
          <SettingsRow key={label} label={label} value={value} />
        ))}
      </RowGroup>
    </>
  );
}

/** The topics a source may serve, ticked when it does. */
function Topics({ choices, feed, editable, now }: Props & { now: number }) {
  const writes = useNewsWrites();
  const serves = (feedIds: readonly number[]) => feedIds.includes(feed.id);
  const topics = choices.topics.filter(
    (topic) => serves(topic.feed_ids) || canServe(choices, feed, topic),
  );
  // Said here: the switch above tells whether it is cut, not that nothing uses it.
  const unread =
    feed.status === 'unused'
      ? `${stateText(feed, now) ?? ''}.`
      : feed.link_only
        ? null
        : newsTexts.needsTopic;
  return (
    <RowGroup
      title={newsTexts.usedBy}
      footnote={[unread, feed.link_only ? newsTexts.linkOnlyTopics : null]
        .filter((part) => part !== null)
        .join(' ')}
    >
      {topics.length === 0 ? <EmptyRow text={newsTexts.noTopicForIt} /> : null}
      {topics.map((topic) => (
        <TopicTick
          key={topic.id}
          topic={topic}
          ticked={serves(topic.feed_ids)}
          disabled={!editable}
          onChange={async (linked) =>
            wasDone(await writes.changeLink({ topicId: topic.id, feedId: feed.id, linked }), 'link')
          }
        />
      ))}
    </RowGroup>
  );
}
