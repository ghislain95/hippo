// What an event of an edition is made of (news-today design D6). Pure.
import type { components } from '@/api/schema.gen';
import type { StoredEdition } from '@/features/offline/editions';

export type Edition = components['schemas']['Edition'];
export type EditionStory = components['schemas']['EditionStory'];
export type EditionArticle = components['schemas']['EditionArticle'];

/** An article of an event, and the name it has everywhere in it: « Octet », « Octet (2) ». */
export type NamedArticle = { article: EditionArticle; name: string };

/** The media that tell the event, each once. */
export function mediaOf({ articles }: EditionStory): string[] {
  return [...new Set(articles.map(({ media }) => media))];
}

/** The articles of the event, those of one medium told apart by their rank. */
export function articlesOf({ articles }: EditionStory): NamedArticle[] {
  const seen = new Map<string, number>();
  return articles.map((article) => {
    const rank = (seen.get(article.media) ?? 0) + 1;
    seen.set(article.media, rank);
    return { article, name: rank === 1 ? article.media : `${article.media} (${rank})` };
  });
}

/** The sentences of the event, each with the articles it comes from (RG-119). */
export function sentencesOf(story: EditionStory): { text: string; articles: NamedArticle[] }[] {
  const articles = articlesOf(story);
  return story.sentences.map(({ text, sources }) => ({
    text,
    // Positions from 1; one that is no article is left out.
    articles: [...new Set(sources)].flatMap((source) => articles[source - 1] ?? []),
  }));
}

/** The articles that no sentence names; none for an event without a sentence, which shows them all. */
export function otherArticles(story: EditionStory): NamedArticle[] {
  if (story.sentences.length === 0) {
    return [];
  }
  const cited = new Set(story.sentences.flatMap(({ sources }) => sources));
  return articlesOf(story).filter((_, index) => !cited.has(index + 1));
}

/** How many of `count` events are folded beyond `limit`: never one alone (RG-122). */
export function surplusOf(count: number, limit: number): number {
  return count - limit >= 2 ? count - limit : 0;
}

export function eventsOf({ general, tech }: Edition): number {
  return general.length + tech.length;
}

/** An edition with something to read that was not finished: an empty one is not (RG-122). */
export function isToRead(stored: StoredEdition | null): boolean {
  return stored !== null && !stored.read && eventsOf(stored.edition) > 0;
}
