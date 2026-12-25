// How the screen of an event names it in its route, and walks to its neighbours (edition-redesign
// design D11). Pure.
import { storiesOf } from '@/features/offline/editions';
import { stateOf, type StoryStates } from '@/features/offline/storyStates';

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

/** Where an event is among those the screen of an event walks (« Précédente », « Suivante »). */
export type Walk = {
  /** Its place from 1 among those not dismissed; null for an event dismissed meanwhile. */
  place: number | null;
  /** How many are not dismissed. */
  count: number;
  previous: EditionStory | null;
  next: EditionStory | null;
};

/**
 * The neighbours of `story` (RG-122, RG-133, edition-redesign design D11): the events of the
 * edition in its order, « Tu suis », « Actualités », then « Ta veille », those folded under « Voir
 * les autres » included, the dismissed ones left out. An event dismissed meanwhile keeps its
 * neighbours, without a place.
 */
export function walkOf(edition: Edition, states: StoryStates, story: EditionStory): Walk {
  const shown = storiesOf(edition).filter(
    (one) => one === story || !stateOf(states, one).dismissed,
  );
  const here = shown.indexOf(story);
  const dismissed = here >= 0 && stateOf(states, story).dismissed;
  return {
    place: here < 0 || dismissed ? null : here + 1,
    count: shown.length - (dismissed ? 1 : 0),
    previous: here <= 0 ? null : (shown[here - 1] ?? null),
    next: here < 0 ? null : (shown[here + 1] ?? null),
  };
}

/** Whether the bar of the event has anything to say: a neighbour, or a place. */
export function hasPager({ place, previous, next }: Walk): boolean {
  return place !== null || previous !== null || next !== null;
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
