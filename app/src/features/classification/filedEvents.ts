// Tells the review what « Ranger » did of an item (filing-sheet design D7): its sheet is above the
// tabs, outside the tree of the review, and a route has no result.

export type FiledEvent =
  /**
   * The button of the sheet wrote all of it. `late`: the sheet was pulled down meanwhile, and what is
   * over the review now, if anything, is another screen. `changed`: something was written; the button also
   * leaves an item as it is (« Garder dans À trier »).
   */
  | { kind: 'filed'; itemId: string; late: boolean; changed: boolean }
  /** « Annuler » in its message was pressed. */
  | { kind: 'unfiled'; itemId: string };

type Listener = (event: FiledEvent) => void;

const listeners = new Set<Listener>();

/** Tells every listener; called by the sheet right before it closes, and by its message. */
export function announceFiled(event: FiledEvent): void {
  for (const listener of [...listeners]) {
    listener(event);
  }
}

/** Listens to the items filed; returns what stops it, for an effect's cleanup. */
export function onFiled(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
