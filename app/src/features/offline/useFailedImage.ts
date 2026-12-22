import { useCallback, useState } from 'react';

import { useSyncSelector } from '@/features/offline/useSyncState';

/**
 * Whether an image of the server did not load, and what tells it. The failure holds until the next
 * sync that succeeds, whatever it came from: the image is then asked again.
 */
export function useFailedImage(): [failed: boolean, onError: () => void] {
  const lastSuccess = useSyncSelector((state) => state.lastSuccessMs);
  /** The last sync that had succeeded when the image failed; null before any. */
  const [failedAfter, setFailedAfter] = useState<{ sync: number | null } | null>(null);
  const failed = failedAfter !== null && failedAfter.sync === lastSuccess;
  return [failed, useCallback(() => setFailedAfter({ sync: lastSuccess }), [lastSuccess])];
}
