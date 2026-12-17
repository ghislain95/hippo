import { useState } from 'react';

import { byName } from '@/features/offline/categoryTree';
import { SettingsSection } from '@/features/settings/SettingsSection';
import { useNow } from '@/ui/useNow';

import { canServe, feedOf, type NewsChoices, type NewsFeed, type NewsTopic } from './choices';
import { feedLabel, sheetTexts, stateText, usersText } from './texts';
import { TickRow } from './TickRow';
import { useAsked } from './useAsked';
import { useNewsWrites, wasDone } from './useNewsWrites';

type Props = { choices: NewsChoices; topic: NewsTopic; editable: boolean };

/** The sources a topic has not, when the sheet opens: each is tied to it by its tick, at once. */
export function OtherSources({ choices, topic, editable }: Props) {
  const now = useNow();
  const writes = useNewsWrites();
  const [offered] = useState(() =>
    choices.feeds
      .filter((feed) => !topic.feed_ids.includes(feed.id) && canServe(choices, feed, topic))
      .sort(byName)
      .map(({ id }) => id),
  );
  const feeds = offered.flatMap((id) => feedOf(choices, id) ?? []);
  if (feeds.length === 0) {
    return null;
  }
  return (
    <SettingsSection title={sheetTexts.others}>
      {feeds.map((feed) => (
        <SourceTick
          key={feed.id}
          feed={feed}
          users={usersText(choices, feed.id)}
          now={now}
          ticked={topic.feed_ids.includes(feed.id)}
          disabled={!editable}
          onChange={async (linked) =>
            wasDone(await writes.changeLink({ topicId: topic.id, feedId: feed.id, linked }), 'link')
          }
        />
      ))}
    </SettingsSection>
  );
}

type TickProps = {
  feed: NewsFeed;
  users: string | null;
  now: number;
  ticked: boolean;
  disabled: boolean;
  onChange: (ticked: boolean) => Promise<boolean>;
};

function SourceTick({ feed, users, now, ticked, disabled, onChange }: TickProps) {
  const { shown, waiting, toggle } = useAsked(ticked, onChange);
  return (
    <TickRow
      name={feed.name}
      language={feed.language}
      caption={users}
      state={stateText(feed, now)}
      alert={feed.status === 'failing'}
      label={feedLabel(feed, users, now)}
      ticked={shown}
      waiting={waiting}
      disabled={disabled}
      onPress={toggle}
    />
  );
}
