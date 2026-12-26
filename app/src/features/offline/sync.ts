import type { ApiClient } from '@/api/client';
import type { ImageUpload } from '@/api/upload';
import {
  applyPage,
  deleteItem,
  replaceCopy,
  reviewDateOf,
  rowsOf,
  storeReviewDate,
  type SyncPage,
} from '@/features/offline/apply';
import { boundedRequest } from '@/features/offline/boundedRequest';
import {
  imageCaptureFields,
  imageFileName,
  textCaptureBody,
  type CaptureDraft,
  type CaptureNotice,
  type CaptureState,
  type CaptureToSend,
} from '@/features/offline/captures';
import type { CacheDb, CacheExecutor } from '@/features/offline/db/CacheDb';
import {
  dropOldEditions,
  editionLinks,
  refreshEditions,
  showRead,
} from '@/features/offline/editions';
import { FollowUp } from '@/features/offline/followUp';
import {
  GESTURE_KINDS,
  refreshGestures,
  storeGestures,
  type GestureKind,
  type Gestures,
} from '@/features/offline/gestures';
import {
  refreshFollows,
  shownFollows,
  type EventPlace,
  type ShownFollow,
} from '@/features/offline/follows';
import { normalizeUrl } from '@/features/offline/normalizeUrl';
import { dropProposal } from '@/features/offline/proposals';
import { recomputeOverlay } from '@/features/offline/overlay';
import type { CaptureFiles } from '@/features/offline/queue/captureFiles';
import {
  CaptureQueue,
  type CaptureMoment,
  type QueuedCapture,
} from '@/features/offline/queue/CaptureQueue';
import { EditionReads } from '@/features/offline/queue/EditionReads';
import { FollowWrites } from '@/features/offline/queue/FollowWrites';
import { ShoppingQueue } from '@/features/offline/queue/ShoppingQueue';
import {
  StoryMarks,
  type MarkedStory,
  type StoryChange,
} from '@/features/offline/queue/StoryMarks';
import { WriteQueue } from '@/features/offline/queue/WriteQueue';
import { Replayer, type Refusal } from '@/features/offline/replay';
import { createNextCopy, dropNextCopy, tablesOf } from '@/features/offline/schema';
import {
  applyChanges,
  changesOf,
  heldShoppingList,
  type ShoppingGesture,
  type ShoppingLine,
} from '@/features/offline/shopping';
import { ShoppingSync } from '@/features/offline/shoppingSync';
import { shownEditionOf, type ShownEdition } from '@/features/offline/storyStates';
import { firstEditionDay } from '@/ui/dates';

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
  /** The images of the captures to send, and their upload (app-capture design D4, D7). */
  captureFiles: CaptureFiles;
  uploadImage: ImageUpload;
  now?: () => number;
  pageTimeoutMs?: number;
};

/** The shopping list as it is shown, its pending changes applied (shopping-list design D3). */
export type ShownShoppingList = {
  lines: ShoppingLine[];
  /** The server answered it once: without that, an empty list says nothing. */
  received: boolean;
  /** How many changes wait for the server. */
  waiting: number;
  /** The recipes of the lines the copy still holds. */
  recipes: string[];
};

/**
 * The copy, and its queue of item writes, captures, finished editions, changes of the shopping list,
 * gestures on the followed events and marks of the events of the editions, opened together.
 */
export type Stores = {
  db: CacheDb;
  queue: WriteQueue;
  captures: CaptureQueue;
  editionReads: EditionReads;
  shopping: ShoppingQueue;
  follows: FollowWrites;
  marks: StoryMarks;
};

/** An event of an edition to follow, as a creation names it (news-follow design D3). */
export type FollowedEvent = EventPlace & { date: string; madeAt: string };

type Deferred = { promise: Promise<void>; resolve: () => void };

/**
 * One run: its cancel signal, the state it started from, put back when it is cancelled, and
 * whether it ended up to date (the replay follows only such a run, item-fiche design D6).
 */
type Run = { controller: AbortController; resting: SyncState; upToDate: boolean };

/**
 * Fills and keeps the copy in step with GET /api/sync (design D8 to D10): one run at a time and
 * at most one follow-up, full, resumed and incremental syncs, errors and cancel, and the state.
 * The shopping list (`shoppingSync.ts`) and the morning editions (`editions.ts`) follow each run the
 * server answered, apart from it and from each other: nothing of the library waits for them, and
 * they never change that state.
 */
export class SyncEngine {
  private readonly options: SyncEngineOptions;
  private readonly now: () => number;
  private readonly timeoutMs: number;
  private state: SyncState = { kind: 'never', lastSuccessMs: null };
  private started = false;
  private readonly listeners = new Set<() => void>();
  private readonly appliedListeners = new Set<() => void>();
  private opened: Promise<Stores | null> | null = null;
  private running: Promise<void> | null = null;
  private followUp: Deferred | null = null;
  private controller: AbortController | null = null;
  private readonly shoppingReading = new FollowUp();
  private readonly editionRefresh = new FollowUp();
  private readonly shoppingSync: ShoppingSync;
  private lastTick = 0;
  /**
   * The settings Réglages kept (`keepGestures`), counted per kind, so that an older read never
   * stores over one, and a change of one setting never holds back a read of the other.
   */
  private readonly gestureWrites: Record<GestureKind, number> = { edition: 0, item: 0 };
  /** The proposals answered (`dropProposal`), so that an older list never brings one back. */
  private proposalAnswers = 0;
  private readonly replayer: Replayer;
  private readonly noticeListeners = new Set<(notice: CaptureNotice) => void>();
  /** The notices given before anyone listened: what is lost is always said (RG-06). */
  private unheardNotices: CaptureNotice[] = [];

  constructor(options: SyncEngineOptions) {
    this.options = options;
    this.now = options.now ?? Date.now;
    this.timeoutMs = options.pageTimeoutMs ?? PAGE_TIMEOUT_MS;
    this.shoppingSync = new ShoppingSync({
      client: options.client,
      writeClient: options.writeClient,
      timeoutMs: this.timeoutMs,
      tick: () => this.tick(),
      changed: () => this.applied(),
    });
    this.replayer = new Replayer({
      stores: () => this.stores(),
      client: options.writeClient,
      captureFiles: options.captureFiles,
      uploadImage: options.uploadImage,
      notify: (notice) => this.notify(notice),
      tick: () => this.tick(),
      syncing: () => this.running !== null,
      sync: () => void this.sync(),
      sendShopping: (stores, onRefused) => this.shoppingSync.send(stores, onRefused),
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

  /** How many changes of the item were refused since the launch (`Replayer`). */
  refusedChangesOf(itemId: string): number {
    return this.replayer.refusedChangesOf(itemId);
  }

  /**
   * Called once per replay run that had refusals, with their kinds and problem types only;
   * answers its unsubscription (`ReplayRefusals`).
   */
  onRefusals(listener: (refusals: Refusal[]) => void): () => void {
    return this.replayer.onRefusals(listener);
  }

  /**
   * Called once per notice about a capture (app-capture design D5, D7), the ones given before the
   * first listener included; answers its unsubscription (`CaptureNotices`).
   */
  onCaptureNotice(listener: (notice: CaptureNotice) => void): () => void {
    this.noticeListeners.add(listener);
    for (const notice of this.unheardNotices.splice(0)) {
      listener(notice);
    }
    return () => {
      this.noticeListeners.delete(listener);
    };
  }

  private notify(notice: CaptureNotice): void {
    if (this.noticeListeners.size === 0) {
      this.unheardNotices.push(notice);
    }
    for (const listener of this.noticeListeners) {
      listener(notice);
    }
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
   * replacement of the copy, not after the pages of the next copy (library design D4). Also when
   * the captures to send changed, or the state of one (app-capture design D6), and when the
   * editions or the shopping list did (news-today design D4, shopping-list design D3).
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

  /**
   * Resolves once neither a sync, a replay nor what follows a sync runs, nor comes next: for the
   * tests, the background task of the morning notification (morning-notification design D5), and the
   * stop of a follow on its way (`stopFollowOf`).
   */
  async idle(): Promise<void> {
    for (;;) {
      if (this.running !== null) {
        await this.running;
      } else if (
        !(await this.replayer.settle()) &&
        !(await this.shoppingReading.settle()) &&
        !(await this.editionRefresh.settle())
      ) {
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

  /** The screens told of the writes made with `notify: false`. */
  tellScreens(): void {
    this.applied();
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

  /**
   * « J'ai terminé » (RG-123, news-today design D5), online or not: the queue, then the copy, then
   * the screens told, then the replay asked. Rejects when the copy is unavailable.
   */
  finishEdition = async (date: string): Promise<void> => {
    const { db, editionReads } = await this.requireStores();
    // What was unread before the finish is read by it (edition-redesign design D5).
    await editionReads.add(date, this.now(), (tx) => StoryMarks.dropUnread(tx, date));
    await showRead(db, [date]);
    this.applied();
    this.requestReplay();
  };

  /**
   * A mark of an event (RG-123, RG-133, edition-redesign design D4), online or not: the queue, then
   * the screens told, then the replay asked. Rejects when the copy is unavailable.
   */
  markStory = async (story: MarkedStory, change: StoryChange): Promise<void> => {
    const { marks } = await this.requireStores();
    await marks.mark(story, change, this.now());
    this.applied();
    this.requestReplay();
  };

  /**
   * The edition of `date` with the state of its events as the screens show it (edition-redesign
   * design D14); null when the copy does not hold it, or is unavailable.
   */
  shownEdition = async (date: string): Promise<ShownEdition | null> => {
    const stores = await this.stores();
    return stores === null ? null : shownEditionOf(stores, date);
  };

  /**
   * « Suivre » (RG-128, news-follow design D13), online or not: the queue under a new identifier,
   * then the screens told, then the replay asked. Answers that identifier; rejects when the copy is
   * unavailable.
   */
  follow = async ({ date, madeAt, section, position }: FollowedEvent): Promise<string> => {
    const { captures, follows } = await this.requireStores();
    const nowMs = this.now();
    const id = await captures.newId(nowMs);
    await follows.follow({ id, date, made_at: madeAt, section, position }, nowMs);
    this.applied();
    this.requestReplay();
    return id;
  };

  /**
   * « Ne plus suivre », or a taking up again (RG-128), online or not, as `follow`. Rejects when the
   * copy is unavailable.
   */
  changeFollow = async (id: string, stopped: boolean): Promise<void> => {
    const { follows } = await this.requireStores();
    await follows.change(id, stopped, this.now());
    this.applied();
    this.requestReplay();
  };

  /**
   * A swipe setting the server answered to Réglages (RG-134, RG-137; edition-redesign design D13,
   * reading-gestures design D4): the copy, then the screens told, so that the list of the edition
   * or the cards of « À lire » follow at once. Nothing is queued; rejects when the copy is
   * unavailable.
   */
  keepGestures = async <K extends GestureKind>(kind: K, gestures: Gestures<K>): Promise<void> => {
    // Counted before any wait: a refresh whose read started earlier no longer stores its answer.
    this.gestureWrites[kind] += 1;
    const { db } = await this.requireStores();
    if (await storeGestures(db, kind, gestures)) {
      this.applied();
    }
  };

  /**
   * A proposal of less room the server answered (« Moins », « Non merci », dismiss-learns design
   * D8): it leaves the copy, then the screens are told. Rejects when the copy is unavailable.
   */
  dropProposal = async (topicId: number): Promise<void> => {
    // Counted before any wait: a refresh whose list was asked earlier no longer stores its proposals.
    this.proposalAnswers += 1;
    const { db } = await this.requireStores();
    if (await dropProposal(db, topicId)) {
      this.applied();
    }
  };

  /** The followed events as the screens show them; none when the copy is unavailable. */
  follows = async (): Promise<ShownFollow[]> => {
    const stores = await this.stores();
    return stores === null ? [] : shownFollows(stores);
  };

  /**
   * Changes the shopping list (RG-109, shopping-list design D3), online or not: the gestures made
   * together are kept together, shown, then sent. Rejects when the copy is unavailable.
   */
  changeShoppingList = async (gestures: readonly ShoppingGesture[]): Promise<void> => {
    const { captures, shopping } = await this.requireStores();
    const nowMs = this.now();
    await shopping.add(await changesOf(gestures, () => captures.newId(nowMs)), nowMs);
    this.applied();
    this.requestReplay();
  };

  /** The shopping list as it is shown. Rejects when the copy is unavailable. */
  shoppingList = async (): Promise<ShownShoppingList> => {
    const { db, shopping } = await this.requireStores();
    // The queue first: a change that leaves in between is applied twice, never zero times.
    const pending = await shopping.pending();
    const held = await heldShoppingList(db);
    const lines = applyChanges(
      held?.lines ?? [],
      pending.map(({ change }) => change),
    );
    const recipes = await itemsIn(
      db,
      lines.flatMap((line) => line.item_id ?? []),
    );
    return { lines, received: held !== null, waiting: pending.length, recipes: [...recipes] };
  };

  /**
   * Keeps a capture of the app (RG-06, app-capture design D1, D7), online or not, then asks its
   * sending without waiting for it. Answers its capture id, by which `onCaptureNotice` tells what
   * becomes of it. Rejects when the capture cannot be kept, nothing of it being left and the
   * picker's photo being still there: the sheet may try again.
   */
  capture = async (draft: CaptureDraft): Promise<string> => {
    const { db, captures } = await this.requireStores();
    const capturedMs = this.now();
    const clientId = await captures.newId(capturedMs);
    // Only tells a duplicate later (design D5): a copy that cannot be read must not stop a capture.
    const knownMs = await newestCreation(db).catch(() => null);
    const moment = { capturedMs, knownMs };
    if (draft.kind === 'image') {
      await this.captureImage(captures, draft, clientId, moment);
    } else {
      const body = textCaptureBody(draft, clientId);
      await captures.add({ clientId, kind: draft.kind, body }, moment);
    }
    this.applied();
    this.requestReplay();
    return clientId;
  };

  private async captureImage(
    captures: CaptureQueue,
    draft: Extract<CaptureDraft, { kind: 'image' }>,
    clientId: string,
    moment: CaptureMoment,
  ): Promise<void> {
    const files = this.options.captureFiles;
    const { format } = draft;
    const name = imageFileName(clientId, format);
    try {
      // The file first: a row never names an image that was not written.
      const size = await files.keep(draft.uri, name);
      const body = imageCaptureFields(draft, clientId);
      await captures.add({ clientId, kind: 'image', body, format, size }, moment);
    } catch {
      files.delete(name);
      // The native error names the file: only its category is kept (design D12).
      throw new Error('The image cannot be kept');
    }
    files.discardPicked(draft.uri);
  }

  /**
   * Removes a capture from the iPhone for good, its image with it (RG-06); false when it is being
   * sent, accepted or already gone: nothing is then changed (design D9).
   */
  removeCapture = async (clientId: string): Promise<boolean> => {
    const { captures } = await this.requireStores();
    const removed = await captures.remove(clientId, () => this.isSending(clientId));
    if (removed === null) {
      return false;
    }
    if (removed.kind === 'image') {
      this.options.captureFiles.delete(imageFileName(clientId, removed.format));
    }
    this.applied();
    return true;
  };

  /**
   * The captures to send, in the order they were made: every one of the queue but those whose
   * item the copy already holds (design D6), and but the news items kept that their event tells
   * (news-keep design D6). None when the copy is unavailable.
   */
  capturesToSend = async (): Promise<CaptureToSend[]> => {
    const stores = await this.stores();
    if (stores === null) {
      return [];
    }
    // The queue first: an item that arrives in between hides its capture.
    const queued = await stores.captures.all();
    const arrived = await itemsIn(
      stores.db,
      queued.flatMap((capture) => capture.itemId ?? []),
    );
    const told = await this.toldByEvents(stores.db, queued);
    return queued
      .filter((capture) => capture.itemId === null || !arrived.has(capture.itemId))
      .filter((capture) => !told.has(capture.clientId))
      .map((capture) => captureToSend(capture, this.isSending(capture.clientId)));
  };

  /**
   * The captures of articles kept from an edition the copy still shows, but the refused ones: in
   * « À envoyer », above the edition, they would push the page being read.
   */
  private async toldByEvents(
    db: CacheDb,
    queued: readonly QueuedCapture[],
  ): Promise<ReadonlySet<string>> {
    const kept = queued.filter(({ body, refusal }) => body.source === 'rss' && refusal === null);
    if (kept.length === 0) {
      return new Set();
    }
    const links = await editionLinks(db, firstEditionDay(this.now()));
    const shown = new Set(links.map(normalizeUrl));
    return new Set(
      kept
        .filter(({ body }) => 'url' in body && shown.has(normalizeUrl(body.url ?? '')))
        .map(({ clientId }) => clientId),
    );
  }

  /** Whether the request of a capture is under way. */
  isSending = (clientId: string): boolean => this.replayer.isSending(clientId);

  /**
   * At launch, once the stores are open and before anything is sent (design D7): the captures not
   * accepted whose image iOS deleted are dropped, and said once; the files without one of these
   * captures are deleted.
   */
  private async sweepImages(captures: CaptureQueue): Promise<void> {
    const files = this.options.captureFiles;
    const kept = new Set<string>();
    let imageLost = false;
    try {
      for (const capture of await captures.all()) {
        if (capture.kind === 'image' && capture.acceptedMs === null) {
          const name = imageFileName(capture.clientId, capture.format);
          if (files.exists(name)) {
            kept.add(name);
          } else {
            await captures.drop(capture.seq);
            imageLost = true;
          }
        }
      }
      files.sweep(kept);
    } finally {
      // Even when a later drop fails: what is dropped is never found again.
      if (imageLost) {
        this.notify({ kind: 'imageLost' });
      }
    }
  }

  /**
   * The accepted rows a sync started after them brought: out of the queue, items rewritten; and
   * the captures accepted before it, whose items it brought.
   */
  private async dropAccepted(stores: Stores, startedMs: number): Promise<void> {
    const itemIds = await stores.queue.dropAccepted(startedMs);
    const capturesDropped = await stores.captures.dropAccepted(startedMs);
    if (itemIds.length > 0) {
      await this.recompute(stores, itemIds);
    }
    if (itemIds.length > 0 || capturesDropped) {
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
   * promise resolves when the sync started (or the follow-up) has ended, without waiting for the
   * shopping list nor the editions. Never rejects.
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
   * applied stays, the follow-up is dropped and the state goes back to what it was before it. The
   * reading of the shopping list and the refresh of the editions are cancelled too, what they
   * stored stays.
   */
  cancel = (): void => {
    const followUp = this.followUp;
    this.followUp = null;
    followUp?.resolve();
    this.controller?.abort();
    this.shoppingReading.cancel();
    this.editionRefresh.cancel();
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
        const stores = {
          db,
          queue: new WriteQueue(queueDb),
          captures: new CaptureQueue(queueDb),
          editionReads: new EditionReads(queueDb),
          shopping: new ShoppingQueue(queueDb),
          follows: new FollowWrites(queueDb),
          marks: new StoryMarks(queueDb),
        };
        // Repairs an app killed between a write of the queue and its write of the copy (D5).
        // A failure leaves the copy as the sync wrote it; the next write of an item redoes it.
        await stores.db
          .write(async (tx) => recomputeOverlay(tx, 'live', await stores.queue.pending()))
          .catch(() => undefined);
        await this.openEditions(stores).catch(() => undefined);
        // A failure (storage full) changes nothing the user has: the replay checks each image
        // again, and the next launch sweeps again.
        await this.sweepImages(stores.captures).catch(() => undefined);
        return stores;
      }
    } catch {
      // Unavailable, below: the error keeps nothing but its category.
    }
    this.publish({ kind: 'unavailable', lastSuccessMs: null });
    return null;
  }

  /**
   * At launch (news-today design D4, D5): the editions older than their seven days deleted, and
   * those finished shown read again, for an app killed between the queue and the copy. The log of
   * SQLite is then emptied, where an edition deleted before could still be read. No other writer
   * has started yet: the stores are not given to anyone.
   */
  private async openEditions({ db, editionReads }: Stores): Promise<void> {
    await dropOldEditions(db, this.now());
    await showRead(db, await editionReads.days());
    await db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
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
    // What follows this run reads the list again, and goes on from the editions stored.
    this.shoppingReading.cancel();
    this.editionRefresh.cancel();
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
        } else {
          if (current.upToDate) {
            this.replayer.request();
          }
          // Not when the network or the token stopped the library.
          const { kind } = this.state;
          if (!controller.signal.aborted && (kind === 'upToDate' || kind === 'failed')) {
            this.shoppingReading.start((signal) => this.readShoppingList(signal));
            this.editionRefresh.start((signal) => this.refreshEditions(signal));
          }
        }
      });
    this.running = run;
    return run;
  }

  private async readShoppingList(signal: AbortSignal): Promise<void> {
    const stores = await this.stores();
    if (stores !== null) {
      await this.shoppingSync.read(stores, signal);
    }
  }

  /**
   * The editions, then the followed events (news-follow design D13), whose steps come with them,
   * then the swipe settings, of the edition then of « À lire » (edition-redesign design D13,
   * reading-gestures design D4): one that fails does not keep the next ones from being asked.
   */
  private async refreshEditions(signal: AbortSignal): Promise<void> {
    const stores = await this.stores();
    if (stores === null || signal.aborted) {
      return;
    }
    const common = {
      db: stores.db,
      client: this.options.client,
      signal,
      timeoutMs: this.timeoutMs,
      tick: () => this.tick(),
      changed: () => this.applied(),
    };
    // Silent, as any failure of what follows a sync: the next one makes up for it.
    const answers = this.proposalAnswers;
    await refreshEditions({
      ...common,
      reads: stores.editionReads,
      marks: stores.marks,
      now: this.now,
      proposalsSuperseded: () => this.proposalAnswers !== answers,
    }).catch(() => undefined);
    if (!signal.aborted) {
      await refreshFollows({ ...common, writes: stores.follows }).catch(() => undefined);
    }
    for (const kind of GESTURE_KINDS) {
      if (signal.aborted) {
        return;
      }
      const writes = this.gestureWrites[kind];
      await refreshGestures({
        ...common,
        kind,
        superseded: () => this.gestureWrites[kind] !== writes,
      }).catch(() => undefined);
    }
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
    // Even without network (RG-124); a failure (storage full) is made up for by the next sync.
    if (await dropOldEditions(db, this.now()).catch(() => false)) {
      this.applied();
    }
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
    try {
      const query: { limit: number; sync_token?: string; cursor?: string } = { limit: PAGE_LIMIT };
      if (token !== null) {
        query.sync_token = token;
      }
      if (cursor !== null) {
        query.cursor = cursor;
      }
      const { data, error, response } = await boundedRequest(
        this.timeoutMs,
        (signal) => this.options.client.GET('/api/sync', { params: { query }, signal }),
        runSignal,
      );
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
    }
  }
}

export function createSyncEngine(options: SyncEngineOptions): SyncEngine {
  return new SyncEngine(options);
}

/** The newest creation date of the copy's items, in milliseconds; null for an empty copy. */
async function newestCreation(db: CacheExecutor): Promise<number | null> {
  const row = await db.first<{ newest: number | null }>(
    'SELECT max(created_ms) AS newest FROM items',
  );
  return row?.newest ?? null;
}

/** Which of these items the copy holds. */
async function itemsIn(db: CacheExecutor, ids: readonly string[]): Promise<ReadonlySet<string>> {
  if (ids.length === 0) {
    return new Set();
  }
  const rows = await db.all<{ id: string }>(
    'SELECT id FROM items WHERE id IN (SELECT value FROM json_each(?))',
    [JSON.stringify(ids)],
  );
  return new Set(rows.map((row) => row.id));
}

function captureToSend(capture: QueuedCapture, sending: boolean): CaptureToSend {
  const base = {
    clientId: capture.clientId,
    isPrivate: capture.body.is_private,
    capturedMs: capture.capturedMs,
    state: captureStateOf(capture, sending),
  };
  switch (capture.kind) {
    case 'image':
      return { ...base, kind: 'image', format: capture.format, size: capture.size };
    case 'link':
      return { ...base, kind: 'link', url: capture.body.url ?? '' };
    case 'note':
      return { ...base, kind: 'note', note: capture.body.note ?? '' };
  }
}

/** What becomes of a capture of the queue, its request under way or not. */
export function captureStateOf(
  { acceptedMs, itemId, refusal }: QueuedCapture,
  sending: boolean,
): CaptureState {
  if (acceptedMs !== null) {
    return { kind: 'accepted', itemId };
  }
  if (refusal !== null) {
    return { kind: 'refused', ...refusal };
  }
  return { kind: sending ? 'sending' : 'waiting' };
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
