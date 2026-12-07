// Tells the screens that a merge was done (review design D9): the merge sheet is above the tabs,
// outside the tree of the screen that opened it, and a route has no result.

/** A merge answered 200: its source, and the name of the target the server answered. */
export type MergeEvent = { kind: 'category' | 'type' | 'tag'; id: string; targetName: string };

type Listener = (event: MergeEvent) => void;

const listeners = new Set<Listener>();

/** Tells every listener; called by the merge sheet once the server answered the merge. */
export function announceMerged(event: MergeEvent): void {
  for (const listener of [...listeners]) {
    listener(event);
  }
}

/** Listens to the merges done; returns what stops it, for an effect's cleanup. */
export function onMerged(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
