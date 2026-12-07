import type { ApiClient } from '@/api/client';
import {
  applyPage,
  deleteItem,
  replaceCopy,
  reviewDateOf,
  rowsOf,
  storeReviewDate,
  type SyncPage,
} from '@/features/offline/apply';
import type { CacheDb, CacheExecutor } from '@/features/offline/db/CacheDb';
import { recomputeOverlay } from '@/features/offline/overlay';
import { WriteQueue } from '@/features/offline/queue/WriteQueue';
import { Replayer, type Refusal } from '@/features/offline/replay';
import { createNextCopy, dropNextCopy, tablesOf } from '@/features/offline/schema';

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
  /**
   * Opens the queue of writes once, beside the copy (item-fiche design D2); null when it cannot
   * be opened, which makes the copy unavailable too: the engine opens both or neither.
   */
  openQueue: () => Promise<CacheDb | null>;
  /** The client of GET /api/sync. */
  client: ApiClient;
  /** The client the replay sends the queued writes through (item-fiche design D6). */
  writeClient: ApiClient;
  now?: () => number;
  pageTimeoutMs?: number;
};

/** The copy and its queue, opened together. */
export type Stores = { db: CacheDb; queue: WriteQueue };

type Deferred = { promise: Promise<void>; resolve: () => void };

/**
 * One run: its cancel signal, the state it started from, put back when it is cancelled, and
 * whether it ended up to date (the replay follows only such a run, item-fiche design D6).
 */
type Run = { controller: AbortController; resting: SyncState; upToDate: boolean };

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
  private opened: Promise<Stores | null> | null = null;
  private running: Promise<void> | null = null;
  private followUp: Deferred | null = null;
  private controller: AbortController | null = null;
  private lastTick = 0;
  private readonly replayer: Replayer;

  constructor(options: SyncEngineOptions) {
    this.options = options;
    this.now = options.now ?? Date.now;
    this.replayer = new Replayer({
      stores: () => this.stores(),
      client: options.writeClient,
      tick: () => this.tick(),
      syncing: () => this.running !== null,
      sync: () => void this.sync(),
      recompute: async (itemIds) => {
        const stores = await this.stores();
        if (stores !== null) {
          await this.recompute(stores, itemIds);
        }
      },
      changed: () => this.applied(),
    });
  }

  /**
   * A strictly increasing instant, near the clock: the start of a sync and the acceptance of a
   * write are ordered by it even within one millisecond, or under a test's frozen clock.
   */
  private tick(): number {
    this.lastTick = Math.max(this.now(), this.lastTick + 1);
    return this.lastTick;
  }

  /** Asks a replay of the queue (item-fiche design D6): now, or after the running sync. */
  requestReplay = (): void => {
    this.replayer.request();
  };

  /**
   * Called once per replay run that had refusals, with their kinds and problem types only;
   * answers its unsubscription (`ReplayRefusals`).
   */
  onRefusals(listener: (refusals: Refusal[]) => void): () => void {
    return this.replayer.onRefusals(listener);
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

  /** The copy, opened once with its queue; null when either is unavailable. */
  database(): Promise<CacheDb | null> {
    return this.stores().then((stores) => stores?.db ?? null);
  }

  /** The copy and its queue, opened once; null when either is unavailable. */
  stores(): Promise<Stores | null> {
    if (this.opened === null) {
      this.opened = this.open();
    }
    return this.opened;
  }

  /** Resolves once neither a sync nor a replay runs, nor follows (tests). */
  async idle(): Promise<void> {
    for (;;) {
      if (this.running !== null) {
        await this.running;
      } else if (!(await this.replayer.settle())) {
        return;
      }
    }
  }

  /**
   * A local write of an item (item-fiche design D7): the queue's write, then the item's row of
   * the copy written again with its writes (D5), then, unless `notify` is false, the screens
   * told. Rejects when the copy is unavailable.
   */
  async writeItem(
    itemId: string,
    write: (queue: WriteQueue, nowMs: number) => Promise<void>,
    { notify }: { notify: boolean },
  ): Promise<void> {
    const stores = await this.requireStores();
    await write(stores.queue, this.now());
    await this.recompute(stores, [itemId]);
    if (notify) {
      this.applied();
    }
    this.requestReplay();
  }

  /**
   * An item the server deleted (item-fiche design D7): its rows of the queue dropped, then the
   * item removed from the copy as its tombstone will, and from the next copy of a full sync
   * under way, so that it does not come back at the switch; `items.item` is never written.
   */
  async forgetItem(itemId: string): Promise<void> {
    const stores = await this.requireStores();
    await stores.queue.dropItem(itemId);
    await stores.db.write(async (tx) => {
      await deleteItem(tx, tablesOf('live'), itemId);
      if (await hasNextCopy(tx)) {
        await deleteItem(tx, tablesOf('next'), itemId);
      }
    });
    this.applied();
  }

  /** The accepted rows a sync started after them brought: out of the queue, items rewritten. */
  private async dropAccepted(stores: Stores, startedMs: number): Promise<void> {
    const itemIds = await stores.queue.dropAccepted(startedMs);
    if (itemIds.length > 0) {
      await this.recompute(stores, itemIds);
      this.applied();
    }
  }

  private async requireStores(): Promise<Stores> {
    const stores = await this.stores();
    if (stores === null) {
      throw new Error('The offline copy is unavailable');
    }
    return stores;
  }

  /** Writes again the rows of `itemIds` with the queue's writes, read inside the copy's write. */
  private async recompute(stores: Stores, itemIds: readonly string[]): Promise<void> {
    await stores.db.write(async (tx) =>
      recomputeOverlay(tx, 'live', await stores.queue.pending(), itemIds),
    );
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

  private async open(): Promise<Stores | null> {
    try {
      const db = await this.options.openDb();
      const queueDb = db === null ? null : await this.openQueueBeside(db);
      if (db !== null && queueDb !== null) {
        const stored = await readSyncState(db);
        if (stored.lastSuccessMs !== null && this.state.kind === 'never') {
          this.publish({ kind: 'upToDate', lastSuccessMs: stored.lastSuccessMs });
        }
        const stores = { db, queue: new WriteQueue(queueDb) };
        // Repairs an app killed between a write of the queue and its write of the copy (D5).
        // A failure leaves the copy as the sync wrote it; the next write of an item redoes it.
        await stores.db
          .write(async (tx) => recomputeOverlay(tx, 'live', await stores.queue.pending()))
          .catch(() => undefined);
        return stores;
      }
    } catch {
      // Unavailable, below: the error keeps nothing but its category.
    }
    this.publish({ kind: 'unavailable', lastSuccessMs: null });
    return null;
  }

  /**
   * The queue, opened once the copy is; null when it cannot be, the copy then closed: the engine
   * holds both or neither (item-fiche design D2).
   */
  private async openQueueBeside(db: CacheDb): Promise<CacheDb | null> {
    const queueDb = await this.options.openQueue().catch(() => null);
    if (queueDb === null) {
      // The copy is unavailable anyway; a failed close changes nothing the app sees.
      await db.close().catch(() => undefined);
    }
    return queueDb;
  }

  /** Ends a run with `state`, or with the state it started from when it was cancelled. */
  private settle(run: Run, state: SyncState): void {
    this.publish(run.controller.signal.aborted ? run.resting : state);
  }

  private start(): Promise<void> {
    const controller = new AbortController();
    this.controller = controller;
    const current: Run = { controller, resting: this.state, upToDate: false };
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
        } else if (current.upToDate) {
          this.replayer.request();
        }
      });
    this.running = run;
    return run;
  }

  private async runOnce(run: Run): Promise<void> {
    const { controller } = run;
    const stores = await this.stores();
    if (stores === null) {
      return;
    }
    const { db, queue } = stores;
    // The rows the server accepted before this instant leave the queue if this run ends up to
    // date: what it brings already holds them (item-fiche design D6).
    const startedMs = this.tick();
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
              // The pending writes are shown again on what the page brings (item-fiche D5).
              if (full) {
                if (firstOfFull) {
                  await createNextCopy(tx);
                }
                await applyPage(tx, page, 'next');
                if (last) {
                  const writes = await queue.pending();
                  await replaceCopy(tx, (next) => recomputeOverlay(next, 'next', writes));
                }
              } else {
                await applyPage(tx, page, 'live');
                await recomputeOverlay(tx, 'live', await queue.pending());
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
            // A failure (storage full) keeps the accepted rows in the queue, still shown, and
            // the next sync that ends up to date drops them; nothing is logged (ADR-0027).
            await this.dropAccepted(stores, startedMs).catch(() => undefined);
            run.upToDate = !controller.signal.aborted;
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
