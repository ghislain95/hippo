// The state of the events of an edition as the screens show it (edition-redesign design D4, D5,
// D14): the states the server last told, the finish waiting, then the marks waiting, laid over at
// each read, never stored. No log in this module.
import {
  editionAndStatesOf,
  storiesOf,
  type Edition,
  type EditionStoryState,
  type StoredEdition,
} from '@/features/offline/editions';
import type { MarkedStory, QueuedStoryMark } from '@/features/offline/queue/StoryMarks';
import type { Stores } from '@/features/offline/sync';

/** Whether an event is read, and dismissed (« Pas pour moi », RG-133). */
export type StoryState = { read: boolean; dismissed: boolean };

/**
 * The state of each event of an edition, by its `id`. An event without `id` (an edition of a server
 * older than the marks) is not in it: it is shown neither read nor dismissed, and offers no mark.
 */
export type StoryStates = Readonly<Record<number, StoryState>>;

/** An edition of the copy, with the state of its events as the screens show it. */
export type ShownEdition = StoredEdition & {
  states: StoryStates;
  /**
   * Whether the server told the states of its events (a list or the edition): until then, a server
   * older than them, an event shown not dismissed may be (dismiss-learns design D8).
   */
  statesKnown: boolean;
};

/** What an event is until its state is known: neither read nor dismissed (offline-cache). */
export const UNMARKED: StoryState = { read: false, dismissed: false };

/** The state of an event, `UNMARKED` when the edition tells none of it. */
export function stateOf(states: StoryStates, story: { id?: number }): StoryState {
  return story.id === undefined ? UNMARKED : (states[story.id] ?? UNMARKED);
}

/**
 * The event as a mark names it (D1); null for an event without `id`, which offers neither read,
 * unread, dismiss nor put back (D9).
 */
export function markedStory(
  { date, made_at }: Pick<Edition, 'date' | 'made_at'>,
  story: { id?: number },
): MarkedStory | null {
  return story.id === undefined ? null : { date, madeAt: made_at, storyId: story.id };
}

/**
 * The states of the events of `edition` (pure): those the server last told (`held`, null until
 * known), then every event read when its finish waits in the queue, then the marks waiting of that
 * edition as it was made, in the order written (D14). « J'ai terminé » drops the marks « unread »
 * made before it (D5): those left are after it.
 */
export function laidOverStates(
  edition: Edition,
  held: readonly EditionStoryState[] | null,
  finished: boolean,
  marks: readonly QueuedStoryMark[],
): StoryStates {
  const states: Record<number, StoryState> = {};
  for (const { id } of storiesOf(edition)) {
    // A server older than the marks answers no id.
    if (typeof id === 'number') {
      states[id] = { ...UNMARKED };
    }
  }
  for (const { id, read, dismissed } of held ?? []) {
    if (states[id] !== undefined) {
      states[id] = { read, dismissed };
    }
  }
  if (finished) {
    for (const state of Object.values(states)) {
      state.read = true;
    }
  }
  for (const mark of marks) {
    const state = states[mark.storyId];
    if (mark.date === edition.date && mark.madeAt === edition.made_at && state !== undefined) {
      state[mark.field] = mark.value;
    }
  }
  return states;
}

/**
 * The edition of `date` as the screens show it; null when the copy does not hold it. The queue is
 * read first: a mark that leaves it in between is shown twice, never zero times.
 */
export async function shownEditionOf(
  { db, editionReads, marks }: Pick<Stores, 'db' | 'editionReads' | 'marks'>,
  date: string,
): Promise<ShownEdition | null> {
  const waiting = await marks.all();
  const finished = (await editionReads.days()).has(date);
  const held = await editionAndStatesOf(db, date);
  if (held === null) {
    return null;
  }
  const { edition, read, states } = held;
  return {
    edition,
    read,
    states: laidOverStates(edition, states, finished, waiting),
    statesKnown: states !== null,
  };
}

/** Where a dismissed event is: « Tu suis », « Actualités » or « Ta veille ». */
export type DismissedStory = {
  edition: Edition;
  story: Edition['general'][number];
  section: 'followed' | 'general' | 'tech';
};

/**
 * The dismissed events of editions as the screens show them (pure, dismiss-learns design D8): the
 * editions in the order given, then the order of each edition.
 */
export function dismissedOf(editions: readonly ShownEdition[]): DismissedStory[] {
  return editions.flatMap(({ edition, states }) =>
    (
      [
        ['followed', edition.followed ?? []],
        ['general', edition.general],
        ['tech', edition.tech],
      ] as const
    ).flatMap(([section, stories]) =>
      stories
        .filter((story) => stateOf(states, story).dismissed)
        .map((story) => ({ edition, story, section })),
    ),
  );
}
