// How the screen of an event names it in its route, and where it is in its edition (edition-redesign
// design D11). Its neighbours are in `cards.ts`. Pure.
import { storiesOf } from '@/features/offline/editions';

import type { Edition, EditionStory } from './stories';

/**
 * The event in the route `editions/[date]/[story]`: its identifier; for an edition of a server older
 * than the marks, which gives none, its place in the order of the edition, `@3`.
 */
export function storyKey(edition: Edition, story: EditionStory): string {
  return story.id === undefined ? `@${storiesOf(edition).indexOf(story)}` : String(story.id);
}

/** The event a route names in `edition`; null when the edition holds no such event. */
export function storyOfKey(edition: Edition, key: string): EditionStory | null {
  const stories = storiesOf(edition);
  if (key.startsWith('@')) {
    const place = Number(key.slice(1));
    const story = Number.isInteger(place) ? stories[place] : undefined;
    return story !== undefined && story.id === undefined ? story : null;
  }
  return stories.find(({ id }) => id !== undefined && String(id) === key) ?? null;
}

/** Where an event is in its edition, as its overline tells it (`overlineOf`). */
export type Section = {
  /** A next step of « Tu suis ». */
  step: boolean;
  /** Of « Ta veille », or a next step with a topic. */
  tech: boolean;
  /** The first of « Ta veille »: on its front page. */
  first: boolean;
};

/** The section of `story` in `edition`, for its overline on its screen. */
export function sectionOf(edition: Edition, story: EditionStory): Section {
  if ((edition.followed ?? []).includes(story)) {
    // `followed` does not tell the section of a step: one of Ta veille has its topic.
    return { step: true, tech: story.topic !== null, first: false };
  }
  const tech = edition.tech.indexOf(story);
  return { step: false, tech: tech >= 0, first: tech === 0 };
}
