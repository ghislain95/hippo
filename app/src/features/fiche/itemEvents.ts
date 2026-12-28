// Tells the screens under a fiche what became of its item (review-later design D3): a fiche, its note and
// the failures of Réglages are other screens of the stack, and a route has no result.

/** What the server has accepted: the item is deleted, or it is to be analysed again tonight. */
export type ItemEvent = { itemId: string; kind: 'deleted' | 'analysisAsked' };

type Listener = (event: ItemEvent) => void;

const listeners = new Set<Listener>();

/** Tells every listener; called by the actions of the fiche once the server has answered. */
export function announceItem(event: ItemEvent): void {
  for (const listener of [...listeners]) {
    listener(event);
  }
}

/** Listens to what becomes of the items; returns what stops it, for an effect's cleanup. */
export function onItem(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
