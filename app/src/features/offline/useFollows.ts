import { useContext, useMemo } from 'react';

import {
  resumeFollowOf,
  stopFollow,
  stopFollowOf,
  type FindFollow,
  type ShownFollow,
} from '@/features/offline/follows';
import type { FollowedEvent, SyncEngine } from '@/features/offline/sync';
import { useCopyQuery, type CopyQuery } from '@/features/offline/useCopyQuery';
import { SyncContext } from '@/features/offline/useSyncState';

function useEngine(): SyncEngine {
  const engine = useContext(SyncContext);
  if (engine === null) {
    throw new Error('The news are followed inside SyncProvider only');
  }
  return engine;
}

/**
 * The followed events as the screens show them (news-follow design D13), the gestures waiting laid
 * over, read once for every screen and event at each change of the copy or of the queue.
 */
export function useFollows(): CopyQuery<ShownFollow[]> {
  const engine = useEngine();
  return useCopyQuery(['follows'], () => engine.follows());
}

export type FollowActions = {
  /** « Suivre » an event; answers the identifier of its followed event. */
  follow: (event: FollowedEvent) => Promise<string>;
  /** « Ne plus suivre », even while « Suivre » is being sent. */
  stop: (id: string) => Promise<void>;
  /** « Suivre » a stopped one again. */
  resume: (id: string) => Promise<void>;
  /** « Annuler » of « Suivre », found again when it is called (news-cards design D12). */
  stopOf: (find: FindFollow) => Promise<void>;
  /** « Annuler » of « Ne plus suivre »; false when ten are followed. */
  resumeOf: (find: FindFollow) => Promise<boolean>;
};

/**
 * The gestures, through the queue, with or without network; each rejects when it cannot be kept.
 */
export function useFollowActions(): FollowActions {
  const engine = useEngine();
  return useMemo(
    () => ({
      follow: engine.follow,
      stop: (id) => stopFollow(engine, id),
      resume: (id) => engine.changeFollow(id, false),
      stopOf: (find) => stopFollowOf(engine, find),
      resumeOf: (find) => resumeFollowOf(engine, find),
    }),
    [engine],
  );
}
