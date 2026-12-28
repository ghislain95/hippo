import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useContext, useMemo } from 'react';

import type { components } from '@/api/schema.gen';
import type { CategoryNode } from '@/features/offline/categoryTree';
import { SyncContext } from '@/features/offline/useSyncState';
import { listCategories } from '@/features/offline/queries';
import type { SyncEngine } from '@/features/offline/sync';

import { findInTree } from './categoryChanges';
import { stillAwaited, withCreated } from './creation';

type Category = components['schemas']['Category'];

const AWAITED_QUERY_KEY = ['awaitedCategories'] as const;
const NONE: readonly Category[] = [];

/** Resolves once a sync begun from now on has ended up to date. */
function nextSync(engine: SyncEngine): Promise<void> {
  // The one under way may have read the server before.
  const { run: underWay } = engine.getState();
  let begun = underWay;
  return new Promise((resolve) => {
    const stop = engine.subscribe(() => {
      const state = engine.getState();
      if (state.run !== undefined) {
        begun = state.run;
      } else if (
        begun !== underWay &&
        state.kind === 'upToDate' &&
        // One cancelled puts back what it found.
        state !== begun?.before
      ) {
        stop();
        resolve();
      }
    });
  });
}

/** Whether the copy has this category; no when it cannot be read. */
async function isInCopy(engine: SyncEngine, id: number): Promise<boolean> {
  try {
    const db = await engine.database();
    return db !== null && findInTree(await listCategories(db), id) !== null;
  } catch {
    return false;
  }
}

/**
 * Keeps a category the server has just created until the copy, once a sync begun after it has ended, is
 * without it: it was deleted (category-card design D10). Not as soon as the copy has it: a screen may be
 * told of that reading after it is told that nothing is awaited, and would draw neither. In memory only. To
 * be called before that sync is asked.
 */
export function useAwaitCategory(): (created: Category) => void {
  const queryClient = useQueryClient();
  const engine = useContext(SyncContext);
  return useCallback(
    (created: Category) => {
      const change = (next: (now: readonly Category[]) => readonly Category[]) =>
        queryClient.setQueryData<readonly Category[]>(AWAITED_QUERY_KEY, (now) =>
          next(now ?? NONE),
        );
      change((now) => [...now, created]);
      if (engine !== null) {
        void nextSync(engine).then(() => {
          const check = async () => {
            if (!(await isInCopy(engine, created.id))) {
              stop();
              // By its id: the query cache may have copied it.
              change((now) => now.filter(({ id }) => id !== created.id));
            }
          };
          const stop = engine.onApplied(() => void check());
          void check();
        });
      }
    },
    [engine, queryClient],
  );
}

/** The tree of the copy with the categories just created that it does not hold yet, and their ids. */
export function useAwaitedCategories(tree: CategoryNode[]): {
  tree: CategoryNode[];
  awaited: ReadonlySet<number>;
} {
  const { data = NONE } = useQuery<readonly Category[]>({
    queryKey: AWAITED_QUERY_KEY,
    queryFn: skipToken,
    staleTime: Infinity,
    gcTime: Infinity,
  });
  return useMemo(() => {
    const awaited = stillAwaited(data, tree);
    return {
      tree: awaited.reduce(withCreated, tree),
      awaited: new Set(awaited.map(({ id }) => id)),
    };
  }, [data, tree]);
}
