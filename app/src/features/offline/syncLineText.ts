import type { SyncState } from '@/features/offline/sync';
import { formatCopyDate } from '@/ui/dates';

/** What the sync line says (specs/app-shell); null when it says nothing. */
export function syncLineText(state: SyncState, now: number): string | null {
  switch (state.kind) {
    case 'never':
      return null;
    case 'upToDate':
      return 'À jour';
    case 'syncing': {
      const items = state.itemsReceived ?? 0;
      return items === 0
        ? 'Synchronisation…'
        : `Synchronisation… ${items} ${items === 1 ? 'élément' : 'éléments'}`;
    }
    case 'resyncing':
      return 'Resynchronisation complète…';
    case 'offline':
      return state.lastSuccessMs === null
        ? 'Hors ligne'
        : `Hors ligne · copie ${formatCopyDate(state.lastSuccessMs, now)}`;
    case 'tokenRefused':
      return "Accès refusé : reconstruis l'appli";
    case 'failed':
      return 'Synchronisation en échec';
    case 'unavailable':
      return 'Copie locale indisponible';
  }
}
