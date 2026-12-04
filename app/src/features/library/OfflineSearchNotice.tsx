import { useSyncSelector } from '@/features/offline/useSyncState';
import { formatSyncedAt } from '@/ui/dates';
import { Notice } from '@/ui/Notice';
import { useNow } from '@/ui/useNow';

/** What a search reads when the server is unreachable, and how old it is (RG-97). */
export function OfflineSearchNotice() {
  const now = useNow();
  const offline = useSyncSelector((state) => state.kind === 'offline');
  const lastSuccessMs = useSyncSelector((state) => state.lastSuccessMs);

  if (!offline || lastSuccessMs === null) {
    return null;
  }
  return (
    <Notice
      icon="icloud.slash"
      text={`Hors ligne · résultats depuis la copie locale, synchronisée ${formatSyncedAt(lastSuccessMs, now)}`}
    />
  );
}
