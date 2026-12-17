import { useContext, useMemo } from 'react';

import type { components } from '@/api/schema.gen';
import type { Edition } from '@/features/offline/editions';
import { isUndoable, keepArticle, keptPages, type KeptPage } from '@/features/offline/kept';
import type { SyncEngine } from '@/features/offline/sync';
import { useCopyQuery } from '@/features/offline/useCopyQuery';
import { SyncContext } from '@/features/offline/useSyncState';

type Item = components['schemas']['Item'];

function useEngine(): SyncEngine {
  const engine = useContext(SyncContext);
  if (engine === null) {
    throw new Error('The news items are kept inside SyncProvider only');
  }
  return engine;
}

/** The pages of an edition, by their URL. */
export type KeptPages = ReadonlyMap<string, KeptPage>;

/**
 * Which pages of an edition are in the library or waiting to be, read once for the whole edition at
 * each change of the copy or of the queue; null until it is known. The same map while nothing
 * changes.
 */
export function useKeptPages({ date, made_at, general, tech }: Edition): KeptPages | null {
  const engine = useEngine();
  const { value } = useCopyQuery(['kept', date, made_at], async () => {
    const stores = await engine.stores();
    const urls = [...general, ...tech].flatMap(({ articles }) => articles.map(({ url }) => url));
    return stores === null ? [] : keptPages(stores, urls, engine.isSending);
  });
  return useMemo(
    () => (value === undefined ? null : new Map(value.map((page) => [page.url, page]))),
    [value],
  );
}

/** Keeping an article, and whether the server's item can be deleted without losing anything. */
export function useKeeping(): {
  keep: (url: string) => Promise<void>;
  isUndoable: (item: Item) => Promise<boolean>;
} {
  const engine = useEngine();
  return useMemo(
    () => ({
      keep: (url) => keepArticle(engine, url),
      isUndoable: async (item) => {
        const stores = await engine.stores();
        return stores !== null && isUndoable(stores, item);
      },
    }),
    [engine],
  );
}
