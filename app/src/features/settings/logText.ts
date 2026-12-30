// What the surface at the head of Réglages says of the copy (bare-screens design D5): the words of a
// screen that has no copy to show, where it has the same to say.
import { gateMessages } from '@/features/offline/CopyGate';
import type { SyncState, SyncStateKind } from '@/features/offline/sync';
import { formatAgo } from '@/ui/dates';
import { itemCount } from '@/ui/itemCount';

import { PENDING_LABEL, PENDING_VALUE } from './texts';

export const logTexts = {
  sync: 'Synchroniser',
  /** What VoiceOver reads of it. */
  syncNow: 'Synchroniser maintenant',
} as const;

const RUNNING = 'Synchronisation en cours';

const titles: Record<SyncStateKind, string> = {
  never: 'Jamais synchronisé',
  syncing: RUNNING,
  resyncing: RUNNING,
  upToDate: 'Tout est à jour',
  offline: 'Hors ligne',
  tokenRefused: gateMessages.tokenRefused.title,
  failed: gateMessages.failed.title,
  unavailable: gateMessages.unavailable.title,
};

/** What the copy is worth, in a few words. */
export const logTitle = (kind: SyncStateKind): string => titles[kind];

/** What is under it: a number, when there is one, then its words. */
export type LogLine = { count: number | null; words: string; label: string };

/**
 * « 142 éléments sur l'iPhone, il y a 2 min »: `items` is undefined until the copy answers. A copy that
 * cannot be opened holds nothing that is known: what to do is said instead.
 */
export function logLine(
  { kind, lastSuccessMs }: Pick<SyncState, 'kind' | 'lastSuccessMs'>,
  items: number | undefined,
  now: number,
): LogLine {
  if (kind === 'unavailable') {
    const { text } = gateMessages.unavailable;
    return { count: null, words: text, label: text };
  }
  const when = lastSuccessMs === null ? '' : `, ${formatAgo(lastSuccessMs, now)}`;
  const rest = ` sur l'iPhone${when}`;
  if (items === undefined) {
    return {
      count: null,
      words: `${PENDING_VALUE} éléments${rest}`,
      label: `Éléments${rest} : ${PENDING_LABEL}`,
    };
  }
  const counted = itemCount(items);
  const words = `${counted.slice(String(items).length)}${rest}`;
  return { count: items, words, label: `${counted}${rest}` };
}
