import { useQuery } from '@tanstack/react-query';

import { bounded, READ_TIMEOUT_MS } from '@/api/bounded';
import { apiClient, type ApiClient } from '@/api/client';

/** Without an answer for this long, the server is unreachable (library design D10). */
export const HEALTH_TIMEOUT_MS = READ_TIMEOUT_MS;

/** Whether it answered; `pending` until it did, or did not. */
export type ServerHealth = 'pending' | 'success' | 'error';

/** State of the server, from GET /healthz: asked each time it is shown, and never kept. */
export function useHealth(client: ApiClient = apiClient) {
  return useQuery({
    queryKey: ['health'],
    queryFn: ({ signal }) =>
      bounded(signal, HEALTH_TIMEOUT_MS, async (bound) => {
        const { data, error, response } = await client.GET('/healthz', { signal: bound });
        if (error || !data) {
          throw new Error(`Health check failed with status ${response.status}`);
        }
        return data;
      }),
    retry: false,
    networkMode: 'always',
    gcTime: 0,
  });
}
