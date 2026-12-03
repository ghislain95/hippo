import { useSyncSelector } from '@/features/offline/useSyncState';

/** What a screen of the copy shows instead of its content, when it cannot show it (design D5). */
export type CopyGateState =
  /** The content, with the explanation of a full resync while one runs. */
  | 'content'
  /** Before the copy is opened. */
  | 'blank'
  | 'firstSync'
  | 'offline'
  | 'tokenRefused'
  | 'failed'
  | 'unavailable';

/**
 * Whether the screen can show its content (library design D5): always with a copy already synced,
 * whatever the error; without one, what prevents it. `unavailable` tells that the screen's own
 * read of the copy failed.
 */
export function useCopyGate(unavailable: boolean): CopyGateState {
  const kind = useSyncSelector((state) => state.kind);
  const synced = useSyncSelector((state) => state.lastSuccessMs !== null);

  if (unavailable || kind === 'unavailable') {
    return 'unavailable';
  }
  if (synced) {
    return 'content';
  }
  switch (kind) {
    case 'offline':
    case 'tokenRefused':
    case 'failed':
      return kind;
    case 'syncing':
      return 'firstSync';
    default:
      return 'blank';
  }
}
