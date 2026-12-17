import { useEffect, useRef, useState } from 'react';

import { bounded } from '@/api/bounded';
import { apiClient } from '@/api/client';
import { failureOutcome, outcomeOf, type WriteOutcome } from '@/features/classification/problems';

import type { FoundFeed } from './choices';
import { SITE_TIMEOUT_MS } from './useNewsWrites';

export type Search =
  | { kind: 'idle' }
  | { kind: 'searching' }
  | { kind: 'found'; feed: FoundFeed }
  | { kind: 'failed'; outcome: WriteOutcome<FoundFeed> };

const IDLE: Search = { kind: 'idle' };

/**
 * Looks for the feed of a site (news-sources design D7), which writes nothing: one search at a time,
 * given up after 40 seconds, cancelled by `stop` and with the sheet that asked for it.
 */
export function useFeedLookup(): {
  search: Search;
  look: (address: string) => Promise<void>;
  stop: () => void;
} {
  const [search, setSearch] = useState<Search>(IDLE);
  const running = useRef<AbortController | null>(null);

  useEffect(
    () => () => {
      running.current?.abort();
      running.current = null;
    },
    [],
  );

  const look = async (address: string) => {
    if (running.current !== null) {
      return;
    }
    const controller = new AbortController();
    running.current = controller;
    setSearch({ kind: 'searching' });
    const outcome = await bounded(controller.signal, SITE_TIMEOUT_MS, (signal) =>
      apiClient.POST('/api/news/feeds/lookup', { body: { address }, signal }),
    ).then((answer) => outcomeOf<FoundFeed>(answer), failureOutcome);
    // Stopped meanwhile: nothing is said of it.
    if (running.current === controller) {
      running.current = null;
      setSearch(
        outcome.kind === 'done'
          ? { kind: 'found', feed: outcome.data }
          : { kind: 'failed', outcome },
      );
    }
  };

  const stop = () => {
    running.current?.abort();
    running.current = null;
    setSearch(IDLE);
  };

  return { search, look, stop };
}
