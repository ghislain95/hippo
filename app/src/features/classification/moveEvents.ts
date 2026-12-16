// Tells the shelves that a category was moved by « Déplacer vers… » (category-order design D11):
// its sheet is above the tabs, outside the tree of the shelves, and a route has no result.

/** A move accepted: the categories now above the one moved, its root first; none for a root. */
export type MoveEvent = { above: readonly number[] };

type Listener = (event: MoveEvent) => void;

const listeners = new Set<Listener>();

/** Tells every listener; called by the sheet once the server accepted the move. */
export function announceMoved(event: MoveEvent): void {
  for (const listener of [...listeners]) {
    listener(event);
  }
}

/** Listens to the moves accepted; returns what stops it, for an effect's cleanup. */
export function onMoved(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
