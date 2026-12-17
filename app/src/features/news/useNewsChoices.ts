import { useQuery } from '@tanstack/react-query';
import { useContext } from 'react';

import { bounded, READ_TIMEOUT_MS } from '@/api/bounded';
import { apiClient } from '@/api/client';
import { TabFocusContext } from '@/features/offline/tabFocus';

import type { NewsChoices } from './choices';

export const NEWS_QUERY_KEY = ['news'] as const;

/** Why the choices could not be read: no answer, a server without these routes, the token, else. */
export type ReadProblem = 'offline' | 'outdated' | 'tokenRefused' | 'failed';

/** Its kind only: no body, no URL. */
class ReadError extends Error {
  constructor(readonly problem: ReadProblem) {
    super(problem);
  }
}

function problemOf(status: number): ReadProblem {
  switch (status) {
    case 401:
      return 'tokenRefused';
    case 404:
    case 501:
      return 'outdated';
    case 502:
    case 503:
    case 504:
      return 'offline';
    default:
      return 'failed';
  }
}

export type NewsView = {
  /** The last choices answered since launch; null without any. */
  choices: NewsChoices | null;
  /** When they were answered. */
  answeredAt: number;
  /** Why the last read failed: the choices are older than it, and nothing can be changed. */
  problem: ReadProblem | null;
  readAgain: () => Promise<unknown>;
};

/**
 * GET /api/news (news-sources design D11), read at each opening of a screen of « Ta veille »,
 * bounded, never retried. The last answer stays in memory for the session, and nowhere on disk.
 */
export function useNewsChoices(): NewsView {
  const { data, dataUpdatedAt, error, refetch } = useQuery({
    queryKey: NEWS_QUERY_KEY,
    queryFn: async ({ signal }) => {
      const answer = await bounded(signal, READ_TIMEOUT_MS, (bound) =>
        apiClient.GET('/api/news', { signal: bound }),
      ).catch(() => null);
      if (answer === null) {
        throw new ReadError('offline');
      }
      if (answer.data === undefined) {
        throw new ReadError(problemOf(answer.response.status));
      }
      return answer.data;
    },
    retry: false,
    networkMode: 'always',
    gcTime: Infinity,
    refetchOnMount: 'always',
    subscribed: useContext(TabFocusContext),
  });
  return {
    choices: data ?? null,
    answeredAt: dataUpdatedAt,
    problem: error === null ? null : error instanceof ReadError ? error.problem : 'failed',
    readAgain: refetch,
  };
}
