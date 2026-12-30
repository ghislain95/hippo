import { useRouter } from 'expo-router';
import { useState } from 'react';

import { Fold } from '@/ui/motion/Fold';
import { RowGroup } from '@/ui/RowGroup';
import { useTheme } from '@/ui/theme/useTheme';
import { useNow } from '@/ui/useNow';

import { ActionRow } from './ActionRow';
import { generalGroups, type NewsChoices, type NewsFeed, type SourceRow } from './choices';
import { GENERAL_LOOK } from './looks';
import { NewsPage } from './NewsPage';
import { PageTitle } from './PageTitle';
import { heldRow } from './sources';
import { SourceSwitch } from './SourceSwitch';
import { newsTexts } from './texts';
import { useNewsWrites, wasDone } from './useNewsWrites';

/** « Actualité générale » (RG-112, RG-127): its sources by language, each cut or turned on. */
export function GeneralScreen() {
  return (
    <NewsPage testID="news-general-screen">
      {(choices, editable) => <GeneralPage choices={choices} editable={editable} />}
    </NewsPage>
  );
}

function GeneralPage({ choices, editable }: { choices: NewsChoices; editable: boolean }) {
  const theme = useTheme();
  const router = useRouter();
  const now = useNow();
  const writes = useNewsWrites();
  // Those proposed when the page opened: one added stays in its place.
  const [proposedKeys] = useState(() =>
    choices.catalogue.general.filter(({ feed_id }) => feed_id === null).map(({ key }) => key),
  );
  const groups = generalGroups(choices, proposedKeys);

  const change = async ({ feed, key }: SourceRow, active: boolean) =>
    wasDone(
      feed === null
        ? await writes.addFeed({ catalogue_feed: key, section: 'general', topic_ids: [] })
        : await writes.updateFeed({ id: feed.id, body: { active } }),
      'feed',
    );

  const section = (title: string, rows: SourceRow[], footnote?: string) => (
    <Fold open={rows.length > 0} gap={theme.spacing.lg}>
      <RowGroup title={title} footnote={footnote}>
        {rows.map((row) => (
          <SourceSwitch
            key={row.key}
            row={row}
            now={now}
            disabled={!editable}
            onChange={(on) => change(row, on)}
            languageTold={title === newsTexts.inEnglish}
          />
        ))}
      </RowGroup>
    </Fold>
  );
  const held = (title: string, feeds: NewsFeed[], footnote?: string) =>
    section(title, feeds.map(heldRow), footnote);

  return (
    <>
      <PageTitle name={newsTexts.general} look={GENERAL_LOOK} />
      {held(newsTexts.inFrench, groups.french)}
      {held(newsTexts.inEnglish, groups.english)}
      {held(newsTexts.otherLanguages, groups.others)}
      {held(newsTexts.linkOnly, groups.linkOnly, newsTexts.linkOnlyNote)}
      {section(newsTexts.proposedSources, groups.proposed)}
      <RowGroup footnote={choices.feeds.length === 0 ? newsTexts.noSource : undefined}>
        <ActionRow
          label={newsTexts.add}
          icon="plus"
          disabled={!editable}
          onPress={() => router.navigate({ pathname: '/news-feed', params: { general: '1' } })}
        />
      </RowGroup>
    </>
  );
}
