// What an event of an edition is made of (news-today design D6). Pure.
import type { components } from '@/api/schema.gen';
import type { StoredEdition } from '@/features/offline/editions';

export type Edition = components['schemas']['Edition'];
export type EditionStory = components['schemas']['EditionStory'];
export type EditionArticle = components['schemas']['EditionArticle'];

/** An article of an event, and the name it has everywhere in it: « Octet », « Octet (2) ». */
export type NamedArticle = { article: EditionArticle; name: string };

/**
 * A line of a card, named by its event's identifier for `useLineFocus` and React; an older server
 * gives none, and its edition never changes once made: its place then.
 */
export const lineKey = (story: { id?: number }, index: number): string =>
  story.id === undefined ? `@${index}` : String(story.id);

/** The media that tell the event, each once. */
export function mediaOf({ articles }: EditionStory): string[] {
  return [...new Set(articles.map(({ media }) => media))];
}

/** The articles of the event, those of one medium told apart by their rank. */
export function articlesOf({ articles }: Pick<EditionStory, 'articles'>): NamedArticle[] {
  const seen = new Map<string, number>();
  return articles.map((article) => {
    const rank = (seen.get(article.media) ?? 0) + 1;
    seen.set(article.media, rank);
    return { article, name: rank === 1 ? article.media : `${article.media} (${rank})` };
  });
}

/** A sentence of an event, with the articles it comes from. */
export type ToldSentence = {
  text: string;
  /** `disagreement` in a next step only (RG-129); a sentence of an older server is a fact. */
  kind: 'fact' | 'disagreement';
  articles: NamedArticle[];
};

/** The sentences of the event, each with the articles it comes from (RG-119). */
export function sentencesOf(story: Pick<EditionStory, 'sentences' | 'articles'>): ToldSentence[] {
  const articles = articlesOf(story);
  return story.sentences.map(({ text, kind, sources }) => ({
    text,
    kind: kind === 'disagreement' ? 'disagreement' : 'fact',
    // Positions from 1; one that is no article is left out.
    articles: [...new Set(sources)].flatMap((source) => articles[source - 1] ?? []),
  }));
}

/** How many of `count` events are folded beyond `limit`: never one alone (RG-122). */
export function surplusOf(count: number, limit: number): number {
  return count - limit >= 2 ? count - limit : 0;
}

/** Its events, the next steps of « Tu suis » included (news-follow design D14). */
export function eventsOf({ followed, general, tech }: Edition): number {
  // `followed` is missing from an edition of a server older than the follows.
  return (followed?.length ?? 0) + general.length + tech.length;
}

/** An edition with something to read that was not finished: an empty one is not (RG-122). */
export function isToRead(stored: StoredEdition | null): boolean {
  return stored !== null && !stored.read && eventsOf(stored.edition) > 0;
}
