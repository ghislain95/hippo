// Tells the review what was pressed in a fiche opened from one of its cards (review-deck design D7,
// review-later design D3): the fiche is another screen of the stack, and a route has no result.

/** « Bien rangé », or « Plus tard ». */
export type SettledEvent = { itemId: string; kind: 'passed' | 'later' };

type Listener = (event: SettledEvent) => void;

const listeners = new Set<Listener>();

function announce(event: SettledEvent): void {
  for (const listener of [...listeners]) {
    listener(event);
  }
}

/** Tell every listener; called by the bar of the fiche just before it closes it. */
export const announcePassed = (itemId: string): void => announce({ itemId, kind: 'passed' });
export const announceLater = (itemId: string): void => announce({ itemId, kind: 'later' });

/** Listens to the items settled in their fiche; returns what stops it, for an effect's cleanup. */
export function onSettled(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
