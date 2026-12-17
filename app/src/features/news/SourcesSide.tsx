import { useRouter } from 'expo-router';

import { SettingsSection } from '@/features/settings/SettingsSection';
import { useNow } from '@/ui/useNow';

import { ActionRow } from './ActionRow';
import { sourceGroups, type NewsChoices, type NewsFeed } from './choices';
import { GENERAL_LOOK } from './looks';
import { NewsRow } from './NewsRow';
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
      <SettingsSection footnote={choices.feeds.length === 0 ? newsTexts.noSource : undefined}>
        <ActionRow
          label={newsTexts.add}
          icon="plus"
          disabled={!editable}
          onPress={() => router.navigate('/news-feed')}
        />
      </SettingsSection>
      {failing.length === 0 ? null : (
        <SettingsSection title={newsTexts.toWatch}>{rows(failing, true)}</SettingsSection>
      )}
      {general.length === 0 ? null : (
        <SettingsSection title={newsTexts.news}>
          <NewsRow
            name={sourceCount(general.length)}
            caption={general.map(({ name }) => name).join(', ')}
            captionLines={2}
            label={spoken(newsTexts.general, sourceCount(general.length))}
            leading={<TopicIcon {...GENERAL_LOOK} />}
            onPress={() => router.navigate('/news/general')}
          />
        </SettingsSection>
      )}
      {used.length === 0 ? null : (
        <SettingsSection title={newsTexts.used}>{rows(used, true)}</SettingsSection>
      )}
      {unused.length === 0 ? null : (
        <SettingsSection title={newsTexts.unused} footnote={newsTexts.needsTopic}>
          {rows(unused, false)}
        </SettingsSection>
      )}
      {cut.length === 0 ? null : (
        <SettingsSection title={newsTexts.cutGroup}>{rows(cut, false)}</SettingsSection>
      )}
    </>
  );
}
