import { useSyncSelector } from '@/features/offline/useSyncState';
import { Notice } from '@/ui/Notice';

/** Why everything is copied again, while a full resync runs over a copy (RG-98). */
export function ResyncNotice() {
  const resyncing = useSyncSelector((state) => state.kind === 'resyncing');

  return resyncing ? (
    <Notice text="La copie locale ne correspond plus au serveur (sauvegarde restaurée ou plus de 30 jours sans synchro). Hippo la recopie en entier." />
  ) : null;
}
