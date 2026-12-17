// Tells the fiche of a recipe the portions its sheet was closed at by a change of the list
// (shopping-list design D6): the sheet is above the tabs, and a route has no result.

type Listener = (itemId: string, chosen: number) => void;

const listeners = new Set<Listener>();

export function announceSavedPortions(itemId: string, chosen: number): void {
  for (const listener of [...listeners]) {
    listener(itemId, chosen);
  }
}

/** Listens to them; returns what stops it, for an effect's cleanup. */
export function onSavedPortions(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
