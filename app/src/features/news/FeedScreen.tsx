import { useState } from 'react';

import { SettingsRow } from '@/features/settings/SettingsRow';
import { SettingsSection } from '@/features/settings/SettingsSection';
import { ThemedText } from '@/ui/ThemedText';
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
          <ThemedText color="textMuted">{newsTexts.feedGone}</ThemedText>
        ) : (
          <FeedPage choices={choices} feed={feed} editable={editable} />
        );
      }}
    </NewsPage>
  );
}

type Props = { choices: NewsChoices; feed: NewsFeed; editable: boolean };

function FeedPage({ choices, feed, editable }: Props) {
  const now = useNow();
  const writes = useNewsWrites();
  const isTroubled = feed.status === 'failing' || feed.status === 'silent';
  /** « Réessayer maintenant » or « Couper cette source » was pressed, and is gone with the trouble. */
  const [settled, setSettled] = useState(false);
  const readSwitch = useFocusWhen(settled && !isTroubled);

  const setActive = async (active: boolean) =>
    wasDone(await writes.updateFeed({ id: feed.id, body: { active } }), 'feed');
  const cut = async () => {
    if (await setActive(false)) {
      setSettled(true);
    }
  };

  return (
    <>
      <PageTitle name={feed.name} language={feed.language} />
      {isTroubled ? (
        <FeedTrouble
          feed={feed}
          now={now}
          editable={editable}
          onCut={cut}
          onRetried={() => setSettled(true)}
        />
      ) : (
        <SettingsSection>
          <SwitchRow
            ref={readSwitch}
            name={newsTexts.read}
            caption={describeFound(feed)}
            state={stateText(feed, now)}
            label={newsTexts.read}
            switchLabel={newsTexts.read}
            on={feed.status !== 'cut'}
            disabled={!editable}
            onChange={setActive}
          />
        </SettingsSection>
      )}
      {feed.section === 'general' ? null : (
        <Topics choices={choices} feed={feed} editable={editable} />
      )}
      <SettingsSection
        title={newsTexts.facts}
        footnote={feed.link_only ? newsTexts.linkOnlyFeed : undefined}
      >
        {factsOf(feed, now).map(([label, value]) => (
          <SettingsRow key={label} label={label} value={value} />
        ))}
      </SettingsSection>
    </>
  );
}

/** The topics a source may serve, ticked when it does. */
function Topics({ choices, feed, editable }: Props) {
  const writes = useNewsWrites();
  const serves = (feedIds: readonly number[]) => feedIds.includes(feed.id);
  const topics = choices.topics.filter(
    (topic) => serves(topic.feed_ids) || canServe(choices, feed, topic),
  );
  return (
    <SettingsSection
      title={newsTexts.usedBy}
      footnote={feed.link_only ? newsTexts.linkOnlyTopics : newsTexts.needsTopic}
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
    </SettingsSection>
  );
}
