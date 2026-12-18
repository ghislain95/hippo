import { useContext, useMemo } from 'react';

import { heldMornings, type HeldMornings } from '@/features/offline/editions';
import type { MarkedStory } from '@/features/offline/queue/StoryMarks';
import type { ShownEdition } from '@/features/offline/storyStates';
import type { SyncEngine } from '@/features/offline/sync';
import { useCopyQuery, type CopyQuery } from '@/features/offline/useCopyQuery';
import { SyncContext } from '@/features/offline/useSyncState';

export type { MarkedStory } from '@/features/offline/queue/StoryMarks';
export {
  markedStory,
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
 * The mornings of the copy for an edition day, and the edition of that day with the state of its
 * events, the marks waiting laid over (edition-redesign design D14), read together.
 */
export function useEditionOfDay(
  day: string,
): CopyQuery<HeldMornings & { edition: ShownEdition | null }> {
  const engine = useEngine();
  return useCopyQuery(['editions', day], async (db) => ({
    ...(await heldMornings(db, day)),
    edition: await engine.shownEdition(day),
  }));
}

/** The mornings of the copy alone. */
export function useMornings(day: string): CopyQuery<HeldMornings> {
  return useCopyQuery(['mornings', day], (db) => heldMornings(db, day));
}

/** An edition of the copy with the state of its events; null when it does not hold it. */
export function useEdition(date: string): CopyQuery<ShownEdition | null> {
  const engine = useEngine();
  return useCopyQuery(['edition', date], () => engine.shownEdition(date));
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
