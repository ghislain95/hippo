// Tells the review that « Bien rangé » was pressed in a fiche opened from one of its cards
// (review-deck design D7): the fiche is another screen of the stack, and a route has no result.

type Listener = (itemId: string) => void;

const listeners = new Set<Listener>();

/** Tells every listener; called by the bar of the fiche just before it closes it. */
export function announcePassed(itemId: string): void {
  for (const listener of [...listeners]) {
    listener(itemId);
  }
}

/** Listens to the items settled in their fiche; returns what stops it, for an effect's cleanup. */
export function onPassed(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
