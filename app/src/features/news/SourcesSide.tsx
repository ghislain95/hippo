import { useRouter } from 'expo-router';

import { RowGroup } from '@/ui/RowGroup';
import { useNow } from '@/ui/useNow';

import { sourceGroups, type NewsChoices, type NewsFeed } from './choices';
import { EmptyRow } from './EmptyRow';
import { GENERAL_LOOK } from './looks';
import { NewsRow } from './NewsRow';
import { PlusHeading } from './PlusHeading';
import { feedLabel, newsTexts, sourceCount, spoken, stateText, usersText } from './texts';
import { TopicIcon } from './TopicIcon';

type Props = { choices: NewsChoices; editable: boolean };

/** The side « Sources »: each one once, by what there is to know of it, with the topics it serves. */
export function SourcesSide({ choices, editable }: Props) {
  const router = useRouter();
  const now = useNow();
  const { failing, general, used, unused, cut } = sourceGroups(choices);

  /** Under a title that tells the state already, it is not told again. */
  const rows = (feeds: NewsFeed[], tellsState: boolean) =>
    feeds.map((feed) => {
      const users = feed.section === 'general' ? newsTexts.news : usersText(choices, feed.id);
      return (
        <NewsRow
          key={feed.id}
          name={feed.name}
          language={feed.language}
          caption={users}
          state={tellsState ? stateText(feed, now) : null}
          // A silent source is no alert.
          alert={feed.status === 'failing'}
          label={feedLabel(feed, users, now)}
          onPress={() =>
            router.navigate({ pathname: '/news/feed/[id]', params: { id: String(feed.id) } })
          }
        />
      );
    });

  return (
    <>
      <PlusHeading
        title={newsTexts.yourSources}
        plus={newsTexts.add}
        disabled={!editable}
        onPress={() => router.navigate('/news-feed')}
      />
      {choices.feeds.length === 0 ? (
        <RowGroup>
          <EmptyRow text={newsTexts.noSourceYet} />
        </RowGroup>
      ) : null}
      {failing.length === 0 ? null : (
        <RowGroup title={newsTexts.toWatch}>{rows(failing, true)}</RowGroup>
      )}
      {general.length === 0 ? null : (
        <RowGroup title={newsTexts.news}>
          <NewsRow
            name={sourceCount(general.length)}
            caption={general.map(({ name }) => name).join(', ')}
            captionLines={2}
            label={spoken(newsTexts.general, sourceCount(general.length))}
            leading={<TopicIcon {...GENERAL_LOOK} />}
            onPress={() => router.navigate('/news/general')}
          />
        </RowGroup>
      )}
      {used.length === 0 ? null : <RowGroup title={newsTexts.used}>{rows(used, true)}</RowGroup>}
      {unused.length === 0 ? null : (
        <RowGroup title={newsTexts.unused} footnote={newsTexts.needsTopic}>
          {rows(unused, false)}
        </RowGroup>
      )}
      {cut.length === 0 ? null : <RowGroup title={newsTexts.cutGroup}>{rows(cut, false)}</RowGroup>}
    </>
  );
}
