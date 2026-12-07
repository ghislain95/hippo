import { useQuery } from '@tanstack/react-query';
import { useContext } from 'react';

import { bounded, READ_TIMEOUT_MS } from '@/api/bounded';
import { apiClient } from '@/api/client';
import type { components } from '@/api/schema.gen';
import { TabFocusContext } from '@/features/offline/tabFocus';

export type Stats = components['schemas']['Stats'];

export type StatsView = {
  /** The last statistics answered since launch; null without any. */
  stats: Stats | null;
  /** When they were answered. */
  answeredAt: number | null;
  /** The last request failed: `stats` are older than this opening. */
  stale: boolean;
  /** No answer yet and the first request still running. */
  pending: boolean;
};

/**
 * GET /api/stats (settings design D3), shared by Réglages and Aujourd'hui under one key: read at
 * each mount and each return to the tab, bounded like the health check, never retried. The last
 * answer stays in memory for the session (`gcTime: Infinity`), kept by TanStack after a failed
 * read; nothing goes to disk.
 */
export function useStats(): StatsView {
  const query = useQuery({
    queryKey: ['stats'],
    queryFn: ({ signal }) =>
      bounded(signal, READ_TIMEOUT_MS, async (bound) => {
        const { data, error, response } = await apiClient.GET('/api/stats', { signal: bound });
        if (error || !data) {
          // Its kind only: no body, no URL (settings design D8).
          throw new Error(`Statistics failed with status ${response.status}`);
        }
        return data;
      }),
    retry: false,
    networkMode: 'always',
    gcTime: Infinity,
    refetchOnMount: 'always',
    subscribed: useContext(TabFocusContext),
  });
  const stats = query.data ?? null;
  return {
    stats,
    answeredAt: stats === null ? null : query.dataUpdatedAt,
    stale: stats !== null && query.isError,
    pending: stats === null && !query.isError,
  };
}
