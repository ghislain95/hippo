// What the row of a source with a switch says (news-sources design D11). Pure.
import type { NewsFeed, SourceRow } from './choices';
import { languageText, lowerFirst, paceText, retainedText, spoken, stateText } from './texts';

type Said = { caption: string | null; state: string | null; alert: boolean; label: string };

/** Where a source is cut, unused or failing, that alone: its figures would only blur it. */
export function sourceRowTexts(
  { name, language, note, feed, proposed }: SourceRow,
  now: number,
): Said {
  const state = feed === null ? null : stateText(feed, now);
  const figures =
    feed === null
      ? [note, paceText(proposed?.articles_per_week ?? null)]
      : [note, paceText(feed.articles_per_week), retainedText(feed.retained)];
  const usual = figures.filter((part) => part !== null);
  return {
    caption: state === null && usual.length > 0 ? usual.join(' · ') : null,
    state,
    alert: feed?.status === 'failing',
    label: spoken(
      name,
      languageText(language),
      ...(state === null ? usual : [state]).map(lowerFirst),
    ),
  };
}

/** The row of a source the user has, on when it is not cut. */
export const heldRow = (feed: NewsFeed): SourceRow => ({
  key: `#${feed.id}`,
  name: feed.name,
  language: feed.language,
  note: null,
  feed,
  proposed: null,
  on: feed.status !== 'cut',
});
