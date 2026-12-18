// How the screen of an event names it in its route (edition-redesign design D11). Pure.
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
