import { useContext, useMemo } from 'react';

import {
  heldEditions,
  heldMornings,
  pastMornings,
  type HeldMornings,
  type Morning,
} from '@/features/offline/editions';
import type { MarkedStory } from '@/features/offline/queue/StoryMarks';
import {
  dismissedOf,
  stateOf,
  type DismissedStory,
  type ShownEdition,
} from '@/features/offline/storyStates';
import type { SyncEngine } from '@/features/offline/sync';
import { useCopyQuery, type CopyQuery } from '@/features/offline/useCopyQuery';
import { SyncContext } from '@/features/offline/useSyncState';

export type { MarkedStory } from '@/features/offline/queue/StoryMarks';
export {
  markedStory,
  type DismissedStory,
  stateOf,
  type ShownEdition,
  type StoryState,
  type StoryStates,
} from '@/features/offline/storyStates';

function useEngine(): SyncEngine {
  const engine = useContext(SyncContext);
  if (engine === null) {
    throw new Error('The editions are read inside SyncProvider only');
  }
  return engine;
}

/**
 * The mornings of the copy on `today` (the date in Paris), and the edition Aujourd'hui shows, of
 * `today` or of the day before (edition-redesign design D7), with the state of its events, the marks
 * waiting laid over (D14), read together.
 */
export function useEditionOfDay(
  today: string,
): CopyQuery<HeldMornings & { edition: ShownEdition | null }> {
  const engine = useEngine();
  return useCopyQuery(['editions', today], async (db) => {
    const held = await heldMornings(db, today);
    return { ...held, edition: await engine.shownEdition(held.day) };
  });
}

/** The mornings of the copy alone, on `today`. */
export function useMornings(today: string): CopyQuery<HeldMornings> {
  return useCopyQuery(['mornings', today], (db) => heldMornings(db, today));
}

/** A previous morning, with what its dawn says of it. */
export type PastMorning = Morning & {
  read: boolean;
  /** Of its main event (`mainTitleOf`); null without any left. */
  title: string | null;
};

/**
 * The title of the main event of an edition (bare-screens design D6): the first one that is not
 * dismissed, of « Actualités », then of « Ta veille », then of the next steps of « Tu suis ».
 */
function mainTitleOf({ edition, states }: ShownEdition): string | null {
  const stories = [...edition.general, ...edition.tech, ...(edition.followed ?? [])];
  return stories.find((story) => !stateOf(states, story).dismissed)?.title ?? null;
}

/**
 * The mornings of the copy since `firstDay` but the one Aujourd'hui shows on `today` (RG-124), the latest
 * first: seven at most, each read whole for its dawn, the marks waiting laid over, offline too.
 */
export function usePastMornings(today: string, firstDay: string): CopyQuery<PastMorning[]> {
  const engine = useEngine();
  return useCopyQuery(['past-mornings', today, firstDay], async (db) => {
    const past: PastMorning[] = [];
    for (const morning of pastMornings(await heldMornings(db, today), firstDay)) {
      const shown = await engine.shownEdition(morning.date);
      past.push({
        ...morning,
        read: shown?.read ?? false,
        title: shown === null ? null : mainTitleOf(shown),
      });
    }
    return past;
  });
}

/** An edition of the copy with the state of its events; null when it does not hold it. */
export function useEdition(date: string): CopyQuery<ShownEdition | null> {
  const engine = useEngine();
  return useCopyQuery(['edition', date], () => engine.shownEdition(date));
}

/**
 * The events dismissed in the editions the copy holds since `firstDay` (RG-133, dismiss-learns
 * design D8), the marks waiting laid over, offline too: the latest edition first, then in the order
 * of each edition.
 */
export function useDismissedStories(firstDay: string): CopyQuery<DismissedStory[]> {
  const engine = useEngine();
  return useCopyQuery(['dismissed', firstDay], async (db) => {
    const shown: ShownEdition[] = [];
    for (const { date } of await heldEditions(db)) {
      const edition = date < firstDay ? null : await engine.shownEdition(date);
      if (edition !== null) {
        shown.push(edition);
      }
    }
    return dismissedOf(shown);
  });
}

/**
 * « J'ai terminé » (RG-123), through the queue of `SyncProvider`'s engine, with or without network.
 * Rejects when it cannot be kept. The same function at each render.
 */
export function useFinishEdition(): SyncEngine['finishEdition'] {
  return useEngine().finishEdition;
}

export type StoryMarkActions = {
  /** « Lu » (true) or « Non lu » (false). */
  setRead: (story: MarkedStory, read: boolean) => Promise<void>;
  /** « Pas pour moi » (RG-133): dismissed, and read. */
  dismiss: (story: MarkedStory) => Promise<void>;
  /**
   * « Remettre » a dismissed event, its read state as it is; « Annuler » of a dismissal gives
   * `read`, the state before it (edition-redesign design D4).
   */
  putBack: (story: MarkedStory, read?: boolean) => Promise<void>;
};

/**
 * The marks of the events (RG-123, RG-133), through the queue, with or without network, shown at
 * once; each rejects when it cannot be kept. An event without identifier has none (`markedStory`).
 */
export function useStoryMarks(): StoryMarkActions {
  const engine = useEngine();
  return useMemo(
    () => ({
      setRead: (story, read) => engine.markStory(story, { read }),
      dismiss: (story) => engine.markStory(story, { dismissed: true, read: true }),
      putBack: (story, read) =>
        engine.markStory(
          story,
          read === undefined ? { dismissed: false } : { dismissed: false, read },
        ),
    }),
    [engine],
  );
}
