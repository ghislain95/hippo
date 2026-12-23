import type { QueryClient } from '@tanstack/react-query';

/** What was opened since the app started, beside what it holds of the copy: one set for each client. */
const opened = new WeakMap<QueryClient, Set<string>>();

/** A new analysis writes another fiche: it was not opened yet. */
const keyOf = (itemId: string, analyzedAt: string | null) => `${itemId} ${analyzedAt ?? ''}`;

/** Whether this fiche was opened since the app started: it does not arrive a second time. */
export const wasOpened = (client: QueryClient, itemId: string, analyzedAt: string | null) =>
  opened.get(client)?.has(keyOf(itemId, analyzedAt)) ?? false;

/** To call once the fiche is on screen. */
export function markOpened(client: QueryClient, itemId: string, analyzedAt: string | null): void {
  const fiches = opened.get(client) ?? new Set();
  opened.set(client, fiches.add(keyOf(itemId, analyzedAt)));
}
