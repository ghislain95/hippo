import { useContext, useMemo } from 'react';

import type { components } from '@/api/schema.gen';
import { storiesOf, type Edition } from '@/features/offline/editions';
import {
  isUndoable,
  keepArticle,
  keptPageOf,
  keptPages,
  undoOnce,
  type KeptPage,
} from '@/features/offline/kept';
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
export function useKeptPages(edition: Edition): KeptPages | null {
  const engine = useEngine();
  const { value } = useCopyQuery(['kept', edition.date, edition.made_at], async () => {
    const stores = await engine.stores();
    const urls = storiesOf(edition).flatMap(({ articles }) => articles.map(({ url }) => url));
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
  /**
   * What is known of an article when it is called, for what undoes its keeping, whatever is on the
   * screen by then (news-cards design D12); while its capture is on its way, once it is answered.
   */
  pageOf: (url: string) => Promise<KeptPage | null>;
  isUndoable: (item: Item) => Promise<boolean>;
  /** Runs `undo` for this article, or joins the one under way. */
  undoOnce: (url: string, undo: () => Promise<boolean>) => Promise<boolean>;
} {
  const engine = useEngine();
  return useMemo(
    () => ({
      keep: (url) => keepArticle(engine, url),
      pageOf: (url) => keptPageOf(engine, url),
      undoOnce: (url, undo) => undoOnce(engine, url, undo),
      isUndoable: async (item) => {
        const stores = await engine.stores();
        return stores !== null && isUndoable(stores, item);
      },
    }),
    [engine],
  );
}
