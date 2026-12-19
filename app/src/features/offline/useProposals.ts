import { useContext } from 'react';

import { heldProposals, type LessProposal } from '@/features/offline/proposals';
import type { SyncEngine } from '@/features/offline/sync';
import { useCopyQuery, type CopyQuery } from '@/features/offline/useCopyQuery';
import { SyncContext } from '@/features/offline/useSyncState';

export type { LessProposal } from '@/features/offline/proposals';

/**
 * The proposals of less room the copy holds (RG-141, dismiss-learns design D8), as the last list of
 * the editions answered them, the most dismissed first. Read only: answered online, then
 * `useDropProposal`.
 */
export function useLessProposals(): CopyQuery<LessProposal[]> {
  return useCopyQuery(['proposals'], heldProposals);
}

/**
 * Drops from the copy a proposal the server answered, and tells the screens; never queued. Rejects
 * when the copy is unavailable. The same function at each render.
 */
export function useDropProposal(): SyncEngine['dropProposal'] {
  const engine = useContext(SyncContext);
  if (engine === null) {
    throw new Error('The proposals are answered inside SyncProvider only');
  }
  return engine.dropProposal;
}
