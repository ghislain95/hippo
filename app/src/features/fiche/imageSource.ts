import type { ImageURISource } from 'react-native';

import { readConfig } from '@/config';

/**
 * The source of an asset (design D15): `/api/assets/{id}` with the build's token, kept by the
 * system's URL cache in `Library/Caches` (`force-cache`: the server says it never changes).
 * The token is never logged.
 */
export function assetSource(assetId: string): ImageURISource {
  const { apiUrl, apiToken } = readConfig();
  return {
    uri: `${apiUrl}/api/assets/${encodeURIComponent(assetId)}`,
    headers: { Authorization: `Bearer ${apiToken}` },
    cache: 'force-cache',
  };
}
