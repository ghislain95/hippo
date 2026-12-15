import { CaptureReplay, type CaptureReplayDeps } from '@/features/offline/captureReplay';
import type { CacheExecutor } from '@/features/offline/db/CacheDb';
import type { FieldKind, QueuedWrite, ReadingKind } from '@/features/offline/queue/WriteQueue';
import { RETRIED_LATER, WRITE_TIMEOUT_MS } from '@/features/offline/replayRules';
import type { Stores } from '@/features/offline/sync';

// No log in this module (item-fiche design D6, ADR-0027): an answer keeps its status and its
// problem type, never a body, a value, an id nor the token.

/** A write the server refused: its kind and the problem type answered, nothing else. */
export type Refusal = { kind: FieldKind | ReadingKind; problemType: string };

type Answer =
  | { kind: 'accepted' }
  | { kind: 'gone' }
  | { kind: 'refused'; problemType: string }
  /** 401, 408, 429, 5xx, no answer, the bound reached: the replay stops, every row kept. */
  | { kind: 'stop' };

export type ReplayerDeps = CaptureReplayDeps & {
  stores: () => Promise<Stores | null>;
  /** Whether a sync runs: the replay never starts during one. */
  syncing: () => boolean;
  /** Asks one more sync, after a replay that got at least one answer. */
  sync: () => void;
  /** Writes again the rows of these items with the queue's writes (design D5). */
  recompute: (itemIds: readonly string[]) => Promise<void>;
};

/**
 * Sends the queue to the server, the pending writes first, then the captures (item-fiche design
 * D6, app-capture design D3: a pin does not wait for an image of 20 MB): asked after each local
 * write and at the end of each sync that ends up to date; never during a sync (asked meanwhile,
 * it waits for the end of one that ends up to date); never two at a time, a replay asked while
 * one runs running once after it.
 */
export class Replayer {
  private readonly deps: ReplayerDeps;
  private asked = false;
  private running: Promise<void> | null = null;
  private readonly listeners = new Set<(refusals: Refusal[]) => void>();
  private readonly captureReplay: CaptureReplay;

  constructor(deps: ReplayerDeps) {
    this.deps = deps;
    this.captureReplay = new CaptureReplay(deps);
  }

  /** Whether the request of this capture is under way (app-capture design D9). */
  isSending(clientId: string): boolean {
    return this.captureReplay.isSending(clientId);
  }

  /** Asks a replay: now when nothing runs, else once the running sync or replay allows. */
  request(): void {
    this.asked = true;
    this.kick();
  }

  /** Starts the replay asked, when nothing prevents it. */
  kick(): void {
    if (!this.asked || this.running !== null || this.deps.syncing()) {
      return;
    }
    this.asked = false;
    this.running = this.runOnce()
      // Only a write of the queue or of the copy can reject here (storage full, file gone): the
      // rows stay in the queue, the next trigger replays them, and nothing is logged (ADR-0027).
      .catch(() => undefined)
      .finally(() => {
        this.running = null;
        this.kick();
      });
  }

  /** Waits for the running replay; false when none runs. */
  async settle(): Promise<boolean> {
    if (this.running === null) {
      return false;
    }
    await this.running;
    return true;
  }

  /** Called once per replay run that had refusals, with them; answers its unsubscription. */
  onRefusals(listener: (refusals: Refusal[]) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private async runOnce(): Promise<void> {
    const stores = await this.deps.stores();
    if (stores === null) {
      return;
    }
    let answered = false;
    const onAnswer = () => {
      answered = true;
    };
    try {
      if (await this.sendWrites(stores, onAnswer)) {
        await this.captureReplay.run(stores.captures, onAnswer);
      }
    } finally {
      if (answered) {
        this.deps.sync();
      }
    }
  }

  /** Sends the pending writes in their order; false when the replay must stop, all kept. */
  private async sendWrites({ db, queue }: Stores, onAnswer: () => void): Promise<boolean> {
    const refusals: Refusal[] = [];
    let lastSeq = 0;
    try {
      for (;;) {
        const next = (await queue.pending()).find(
          (write) => write.acceptedMs === null && write.seq > lastSeq,
        );
        if (next === undefined) {
          return true;
        }
        lastSeq = next.seq;
        let write: QueuedWrite | undefined = next;
        if (write.kind === 'reading' && write.body.read_progress !== undefined) {
          const analyzedAt = await analysisDateOf(db, write.itemId);
          if (analyzedAt === undefined || analyzedAt !== write.analyzedAt) {
            // Measured on a fiche replaced meanwhile (RG-62): dropped silently, a forced Lu
            // sent with it kept.
            await queue.dropPositions(write.itemId);
            await this.changedItem(write.itemId);
            write = (await queue.pendingFor(next.itemId)).find((row) => row.seq === next.seq);
            if (write === undefined) {
              continue;
            }
          }
        }
        const answer = await this.send(write);
        switch (answer.kind) {
          case 'accepted':
            // Kept, and shown, until the end of the first sync started after now (D6).
            await queue.accept(write.seq, this.deps.tick());
            onAnswer();
            break;
          case 'gone':
            await queue.drop(write.seq);
            await this.changedItem(write.itemId);
            onAnswer();
            break;
          case 'refused':
            await queue.drop(write.seq);
            await this.changedItem(write.itemId);
            refusals.push({ kind: write.kind, problemType: answer.problemType });
            onAnswer();
            break;
          case 'stop':
            return false;
        }
      }
    } finally {
      if (refusals.length > 0) {
        for (const listener of this.listeners) {
          listener(refusals);
        }
      }
    }
  }

  private async changedItem(itemId: string): Promise<void> {
    await this.deps.recompute([itemId]);
    this.deps.changed();
  }

  /** One request, bounded by its own timer; reduced to what the table of design D6 needs. */
  private async send(write: QueuedWrite): Promise<Answer> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), WRITE_TIMEOUT_MS);
    const params = { path: { item_id: write.itemId } };
    try {
      const { response, error } =
        write.kind === 'unread' || write.kind === 'reading'
          ? await this.deps.client.PUT('/api/items/{item_id}/progress', {
              params,
              body: write.body,
              signal: controller.signal,
            })
          : await this.deps.client.PATCH('/api/items/{item_id}', {
              params,
              body: write.body,
              signal: controller.signal,
            });
      const status = response.status;
      if (status >= 200 && status < 300) {
        return { kind: 'accepted' };
      }
      if (status === 404) {
        return { kind: 'gone' };
      }
      // 401 (token refused), 408 and 429 (try later) refuse nothing of the write: kept.
      if (status >= 400 && status < 500 && !RETRIED_LATER.has(status)) {
        return { kind: 'refused', problemType: problemTypeOf(error) };
      }
      return { kind: 'stop' };
    } catch {
      // No network, the bound reached, or a body that cannot be read: kept for later.
      return { kind: 'stop' };
    } finally {
      clearTimeout(timer);
    }
  }
}

/** The analysis date of the copy's item: null when never analysed, undefined when absent. */
async function analysisDateOf(
  db: CacheExecutor,
  itemId: string,
): Promise<string | null | undefined> {
  const row = await db.first<{ analyzed_at: string | null }>(
    "SELECT json_extract(item, '$.analyzed_at') AS analyzed_at FROM items WHERE id = ?",
    [itemId],
  );
  return row === null ? undefined : row.analyzed_at;
}

function problemTypeOf(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'type' in error) {
    return typeof error.type === 'string' ? error.type : 'about:blank';
  }
  return 'about:blank';
}
