import type { ApiClient } from '@/api/client';
import {
  applyPage,
  replaceCopy,
  reviewDateOf,
  rowsOf,
  storeReviewDate,
  type SyncPage,
} from '@/features/offline/apply';
import type { CacheDb, CacheExecutor } from '@/features/offline/db/CacheDb';
import { createNextCopy, dropNextCopy } from '@/features/offline/schema';

// No log in this module (design D10): an error keeps only its category, never a URL (it holds
// the token), a body, a message or a query.

export type SyncStateKind =
  | 'never'
  | 'syncing'
  | 'upToDate'
  | 'offline'
  | 'resyncing'
  | 'tokenRefused'
  | 'failed'
  | 'unavailable';

/** What the copy is worth, for the screens (design D10). */
export type SyncState = {
  kind: SyncStateKind;
  /** Rows and tombstones of the run's applied pages, while syncing or resyncing. */
  rowsReceived?: number;
  /** Items among them, tombstones excluded. */
  itemsReceived?: number;
  /** When the last sync succeeded, in milliseconds since the Unix epoch. */
  lastSuccessMs: number | null;
};

/** What the copy remembers of its syncs. */
export type StoredSyncState = {
  syncToken: string | null;
  nextCursor: string | null;
  lastSuccessMs: number | null;
};

export const PAGE_LIMIT = 100;
export const PAGE_TIMEOUT_MS = 30_000;
const SYNC_EXPIRED = 'urn:hippo:problem:sync-expired';

export async function readSyncState(db: CacheExecutor): Promise<StoredSyncState> {
  const row = await db.first<{
    sync_token: string | null;
    next_cursor: string | null;
    last_success_ms: number | null;
  }>('SELECT sync_token, next_cursor, last_success_ms FROM sync_state WHERE id = 1');
  return {
    syncToken: row?.sync_token ?? null,
    nextCursor: row?.next_cursor ?? null,
    lastSuccessMs: row?.last_success_ms ?? null,
  };
}

type Outcome =
  | { kind: 'page'; page: SyncPage }
  | { kind: 'offline' }
  | { kind: 'cancelled' }
  | { kind: 'tokenRefused' }
  | { kind: 'expired' }
  | { kind: 'badRequest' }
  | { kind: 'failed' };

export type SyncEngineOptions = {
  /** Opens the copy once; null when it cannot be opened (state « copy unavailable »). */
  openDb: () => Promise<CacheDb | null>;
  client: ApiClient;
  now?: () => number;
  pageTimeoutMs?: number;
};

type Deferred = { promise: Promise<void>; resolve: () => void };

/** One run: its cancel signal and the state it started from, put back when it is cancelled. */
type Run = { controller: AbortController; resting: SyncState };

/**
 * Fills and keeps the copy in step with GET /api/sync (design D8 to D10): one run at a time and
 * at most one follow-up, full, resumed and incremental syncs, errors and cancel, and the state.
 */
export class SyncEngine {
  private readonly options: SyncEngineOptions;
  private readonly now: () => number;
  private state: SyncState = { kind: 'never', lastSuccessMs: null };
  private started = false;
  private readonly listeners = new Set<() => void>();
  private readonly appliedListeners = new Set<() => void>();
  private opened: Promise<CacheDb | null> | null = null;
  private running: Promise<void> | null = null;
  private followUp: Deferred | null = null;
  private controller: AbortController | null = null;

  constructor(options: SyncEngineOptions) {
    this.options = options;
    this.now = options.now ?? Date.now;
  }

  getState = (): SyncState => this.state;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  /**
   * Whether a sync has started since the launch: until then, « up to date » only tells what the
   * copy remembered (library design D5).
   */
  hasStarted = (): boolean => this.started;

  /**
   * Called when the visible copy changed: after an incremental page that holds rows and at the
   * replacement of the copy, not after the pages of the next copy (library design D4).
   */
  onApplied(listener: () => void): () => void {
    this.appliedListeners.add(listener);
    return () => {
      this.appliedListeners.delete(listener);
    };
  }

  /** The copy, opened once; null when it is unavailable. */
  database(): Promise<CacheDb | null> {
    if (this.opened === null) {
      this.opened = this.open();
    }
    return this.opened;
  }

  /**
   * Starts a sync, or, while one runs, marks one follow-up that starts as soon as it ends; the
   * promise resolves when the sync started (or the follow-up) has ended. Never rejects.
   */
  sync = (): Promise<void> => {
    if (this.running === null) {
      return this.start();
    }
    if (this.followUp === null) {
      let resolve: () => void = () => undefined;
      const promise = new Promise<void>((done) => {
        resolve = done;
      });
      this.followUp = { promise, resolve };
    }
    return this.followUp.promise;
  };

  /**
   * Cancels the running sync (the app went to the background): its request is aborted, what it
   * applied stays, the follow-up is dropped and the state goes back to what it was before it.
   */
  cancel = (): void => {
    const followUp = this.followUp;
    this.followUp = null;
    followUp?.resolve();
    this.controller?.abort();
  };

  private publish(state: SyncState): void {
    this.state = state;
    for (const listener of this.listeners) {
      listener();
    }
  }

  private applied(): void {
    for (const listener of this.appliedListeners) {
      listener();
    }
  }

  private async open(): Promise<CacheDb | null> {
    try {
      const db = await this.options.openDb();
      if (db !== null) {
        const stored = await readSyncState(db);
        if (stored.lastSuccessMs !== null && this.state.kind === 'never') {
          this.publish({ kind: 'upToDate', lastSuccessMs: stored.lastSuccessMs });
        }
        return db;
      }
    } catch {
      // Unavailable, below: the error keeps nothing but its category.
    }
    this.publish({ kind: 'unavailable', lastSuccessMs: null });
    return null;
  }

  /** Ends a run with `state`, or with the state it started from when it was cancelled. */
  private settle(run: Run, state: SyncState): void {
    this.publish(run.controller.signal.aborted ? run.resting : state);
  }

  private start(): Promise<void> {
    const controller = new AbortController();
    this.controller = controller;
    const current: Run = { controller, resting: this.state };
    const run = this.runOnce(current)
      .catch(() => {
        this.settle(current, { kind: 'failed', lastSuccessMs: current.resting.lastSuccessMs });
      })
      .finally(() => {
        this.running = null;
        this.controller = null;
        const followUp = this.followUp;
        this.followUp = null;
        if (followUp !== null) {
          void this.start().then(followUp.resolve);
        }
      });
    this.running = run;
    return run;
  }

  private async runOnce(run: Run): Promise<void> {
    const { controller } = run;
    const db = await this.database();
    if (db === null) {
      return;
    }
    run.resting = this.state;
    const resting = run.resting;
    const stored = await readSyncState(db);
    const lastSuccessMs = stored.lastSuccessMs;
    const settle = (state: SyncState) => this.settle(run, state);
    if (controller.signal.aborted) {
      return;
    }

    let token = stored.syncToken;
    // A cursor stored by an interrupted full sync is resumed only without a token, and only
    // while the next copy it continues is there (D8).
    let cursor = token === null && (await hasNextCopy(db)) ? stored.nextCursor : null;
    let resumedCursor = cursor !== null;
    let restarted = false;
    let rows = 0;
    let items = 0;
    // A full sync that will replace a copy already synced is a full resync, whether it starts
    // after a refused token or resumes one cut before (D10).
    const progress = () =>
      this.publish({
        kind: token === null && lastSuccessMs !== null ? 'resyncing' : 'syncing',
        rowsReceived: rows,
        itemsReceived: items,
        lastSuccessMs,
      });
    this.started = true;
    progress();

    for (;;) {
      if (controller.signal.aborted) {
        settle(resting);
        return;
      }
      const full = token === null;
      const outcome = await this.fetchPage(token, cursor, controller.signal);
      if (controller.signal.aborted || outcome.kind === 'cancelled') {
        settle(resting);
        return;
      }
      switch (outcome.kind) {
        case 'page': {
          const { page } = outcome;
          const last = page.next_cursor === null;
          const succeededAt = this.now();
          const firstOfFull = full && cursor === null;
          let reviewDateChanged = false;
          try {
            await db.write(async (tx) => {
              if (full) {
                if (firstOfFull) {
                  await createNextCopy(tx);
                }
                await applyPage(tx, page, 'next');
                if (last) {
                  await replaceCopy(tx);
                }
              } else {
                await applyPage(tx, page, 'live');
              }
              await tx.run(
                last
                  ? 'UPDATE sync_state SET sync_token = ?, next_cursor = NULL, last_success_ms = ? WHERE id = 1'
                  : 'UPDATE sync_state SET next_cursor = ? WHERE id = 1',
                last ? [page.sync_token, succeededAt] : [full ? page.next_cursor : null],
              );
              if (last) {
                // With the token of the last page only: a sync cut before it keeps the date.
                reviewDateChanged = await storeReviewDate(tx, reviewDateOf(page));
              }
            });
          } catch {
            if (full) {
              // A page that cannot be written (storage full, a row out of the contract): the
              // next copy is dropped, the next full sync starts over (D8). If dropping fails too,
              // nothing is lost: the failed page was rolled back, so the next copy and its cursor
              // still match and the next sync resumes them; the state stays « failed ».
              await db.write(abandonNextCopy).catch(() => undefined);
            }
            settle({ kind: 'failed', lastSuccessMs });
            return;
          }
          rows += rowsOf(page);
          items += page.items.length;
          // A new review date alone changes the review block (review design D3).
          if ((full ? last : rowsOf(page) > 0) || reviewDateChanged) {
            this.applied();
          }
          if (last) {
            if (full) {
              // Frees the pages of the replaced copy; a failure here loses nothing.
              await db.write((tx) => tx.exec('PRAGMA incremental_vacuum')).catch(() => undefined);
            }
            this.publish({ kind: 'upToDate', lastSuccessMs: succeededAt });
            return;
          }
          cursor = page.next_cursor;
          resumedCursor = false;
          progress();
          continue;
        }
        case 'expired':
        case 'badRequest': {
          if (!full) {
            // The token is cleared before the full sync starts: an app killed meanwhile syncs
            // fully next time (D10).
            await db.write((tx) =>
              tx.run('UPDATE sync_state SET sync_token = NULL, next_cursor = NULL WHERE id = 1'),
            );
            token = null;
            cursor = null;
            progress();
            continue;
          }
          const canRestart =
            cursor !== null && !restarted && (outcome.kind === 'expired' || resumedCursor);
          if (!canRestart) {
            settle({ kind: 'failed', lastSuccessMs });
            return;
          }
          await db.write(abandonNextCopy);
          cursor = null;
          resumedCursor = false;
          restarted = true;
          // The rows of the abandoned next copy no longer count.
          rows = 0;
          items = 0;
          progress();
          continue;
        }
        case 'offline':
          settle({ kind: 'offline', lastSuccessMs });
          return;
        case 'tokenRefused':
          settle({ kind: 'tokenRefused', lastSuccessMs });
          return;
        case 'failed':
          settle({ kind: 'failed', lastSuccessMs });
          return;
      }
    }
  }

  /** One request, bounded by its own timer; any error is reduced to its category. */
  private async fetchPage(
    token: string | null,
    cursor: string | null,
    runSignal: AbortSignal,
  ): Promise<Outcome> {
    const controller = new AbortController();
    const abort = () => controller.abort();
    runSignal.addEventListener('abort', abort);
    const timer = setTimeout(abort, this.options.pageTimeoutMs ?? PAGE_TIMEOUT_MS);
    try {
      const query: { limit: number; sync_token?: string; cursor?: string } = { limit: PAGE_LIMIT };
      if (token !== null) {
        query.sync_token = token;
      }
      if (cursor !== null) {
        query.cursor = cursor;
      }
      const { data, error, response } = await this.options.client.GET('/api/sync', {
        params: { query },
        signal: controller.signal,
      });
      if (response.ok) {
        return isSyncPage(data) ? { kind: 'page', page: data } : { kind: 'failed' };
      }
      switch (response.status) {
        case 401:
          return { kind: 'tokenRefused' };
        case 400:
          return { kind: 'badRequest' };
        case 410:
          return problemType(error) === SYNC_EXPIRED ? { kind: 'expired' } : { kind: 'failed' };
        case 502:
        case 503:
        case 504:
          return { kind: 'offline' };
        default:
          return { kind: 'failed' };
      }
    } catch (error) {
      if (runSignal.aborted) {
        return { kind: 'cancelled' };
      }
      // A body that is not JSON is the server's fault; anything else is the network's, or the
      // page's 30 seconds running out.
      return error instanceof SyntaxError ? { kind: 'failed' } : { kind: 'offline' };
    } finally {
      clearTimeout(timer);
      runSignal.removeEventListener('abort', abort);
    }
  }
}

export function createSyncEngine(options: SyncEngineOptions): SyncEngine {
  return new SyncEngine(options);
}

/** Drops the next copy and its cursor: the next full sync starts without a cursor. */
async function abandonNextCopy(tx: CacheExecutor): Promise<void> {
  await dropNextCopy(tx);
  await tx.run('UPDATE sync_state SET next_cursor = NULL WHERE id = 1');
}

async function hasNextCopy(db: CacheExecutor): Promise<boolean> {
  const row = await db.first<{ found: number }>(
    "SELECT 1 AS found FROM sqlite_master WHERE type = 'table' AND name = 'next_items'",
  );
  return row !== null;
}

function problemType(error: unknown): string | null {
  if (typeof error === 'object' && error !== null && 'type' in error) {
    return typeof error.type === 'string' ? error.type : null;
  }
  return null;
}

function isArray(value: unknown): value is unknown[] {
  return Array.isArray(value);
}

function isNullableString(value: unknown): boolean {
  return value === null || typeof value === 'string';
}

/** A body shaped as a SyncPage; its rows are trusted as the contract types them. */
function isSyncPage(body: unknown): body is SyncPage {
  if (typeof body !== 'object' || body === null) {
    return false;
  }
  const page = body as Record<string, unknown>;
  const deleted = page.deleted as Record<string, unknown> | null | undefined;
  return (
    isArray(page.items) &&
    isArray(page.categories) &&
    isArray(page.content_types) &&
    isArray(page.tags) &&
    typeof deleted === 'object' &&
    deleted !== null &&
    isArray(deleted.items) &&
    isArray(deleted.categories) &&
    isArray(deleted.content_types) &&
    isArray(deleted.tags) &&
    isNullableString(page.next_cursor) &&
    isNullableString(page.sync_token)
  );
}
