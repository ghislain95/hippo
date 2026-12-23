// Tells the fiche which line of its « Sommaire » was pressed (fiche-redesign design D1): the sheet is
// above the tabs, and a route has no result.

export type ContentsChoice = {
  itemId: string;
  /** The analysis of the fiche the line belongs to: the keys of another one mean nothing. */
  on: string | null;
  /** The key of a part, `TOP` or `BACK` (`contents.ts`). */
  key: string;
};

type Listener = (choice: ContentsChoice) => void;

const listeners = new Set<Listener>();

export function announceChoice(choice: ContentsChoice): void {
  for (const listener of [...listeners]) {
    listener(choice);
  }
}

/** Listens to them; returns what stops it, for an effect's cleanup. */
export function onChoice(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
