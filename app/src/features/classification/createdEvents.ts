// Tells where a category just created lives that it was, by the card opened over it (category-card design
// D1, D11): « Ranger » or the shelves. The card is another route, and a route has no result.
import type { components } from '@/api/schema.gen';

/** A category the server created. */
export type CreatedEvent = {
  category: components['schemas']['Category'];
  /** Those it is under, from the root. */
  above: readonly number[];
  /** The item whose sheet opened the card, null from anywhere else. Never sent to the server. */
  itemId: string | null;
  /** The card was still there: closed before the answer, it chooses nothing for the item. */
  shown: boolean;
};

/** Answers whether it shows it: the sheet of that item, or the shelves right under the card. */
type Listener = (event: CreatedEvent) => boolean;

const listeners = new Set<Listener>();

/** Tells every screen that shows categories; whether one of them shows it. */
export function announceCreated(event: CreatedEvent): boolean {
  return [...listeners].map((listener) => listener(event)).includes(true);
}

/** Listens to the categories created; returns what stops it, for an effect's cleanup. */
export function onCreated(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
