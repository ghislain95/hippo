import { useSyncSelector } from '@/features/offline/useSyncState';
import { formatSyncedAt } from '@/ui/dates';
import { Fold } from '@/ui/motion/Fold';
import { Notice } from '@/ui/Notice';
import { useNow } from '@/ui/useNow';

/**
 * What a search reads when the server is unreachable, and how old it is (RG-97). `gap`: that of what it
 * is in.
 */
export function OfflineSearchNotice({ gap }: { gap: number }) {
  const now = useNow();
  const offline = useSyncSelector((state) => state.kind === 'offline');
  const lastSuccessMs = useSyncSelector((state) => state.lastSuccessMs);

  return (
    <Fold open={offline && lastSuccessMs !== null} gap={gap}>
      {lastSuccessMs === null ? null : (
        <Notice
          icon="icloud.slash"
          text={`Hors ligne · résultats depuis la copie locale, synchronisée ${formatSyncedAt(lastSuccessMs, now)}`}
        />
      )}
    </Fold>
  );
}
