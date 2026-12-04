import { useQuery } from '@tanstack/react-query';

import { apiClient, type ApiClient } from '@/api/client';

/** Without an answer for this long, the server is unreachable (library design D10). */
export const HEALTH_TIMEOUT_MS = 10_000;

/** State of the server, from GET /healthz: asked each time it is shown, and never kept. */
export function useHealth(client: ApiClient = apiClient) {
  return useQuery({
    queryKey: ['health'],
    queryFn: async ({ signal }) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), HEALTH_TIMEOUT_MS);
      // No longer shown: the timer does not wait for the request to end.
      const abort = () => {
        clearTimeout(timer);
        controller.abort();
      };
      signal.addEventListener('abort', abort);
      try {
        const { data, error, response } = await client.GET('/healthz', {
          signal: controller.signal,
        });
        if (error || !data) {
          throw new Error(`Health check failed with status ${response.status}`);
        }
        return data;
      } finally {
        clearTimeout(timer);
        signal.removeEventListener('abort', abort);
      }
    },
    retry: false,
    networkMode: 'always',
    gcTime: 0,
  });
}
