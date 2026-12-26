import { CaptureReplay, type CaptureReplayDeps } from '@/features/offline/captureReplay';
import { boundedRequest } from '@/features/offline/boundedRequest';
import type { CacheExecutor } from '@/features/offline/db/CacheDb';
import type { EditionReads } from '@/features/offline/queue/EditionReads';
import type { FollowWrites, QueuedFollowWrite } from '@/features/offline/queue/FollowWrites';
import type { QueuedStoryMark, StoryMarks } from '@/features/offline/queue/StoryMarks';
import type { FieldKind, QueuedWrite, ReadingKind } from '@/features/offline/queue/WriteQueue';
import { RETRIED_LATER, WRITE_TIMEOUT_MS } from '@/features/offline/replayRules';
import type { Stores } from '@/features/offline/sync';

// No log in this module (item-fiche design D6, ADR-0027): an answer keeps its status and its
// problem type, never a body, a value, an id nor the token.

/** A write the server refused: its kind and the problem type answered, nothing else. */
export type Refusal =
  | { kind: FieldKind | ReadingKind; problemType: string }
  /** A change of the shopping list (RG-109). */
  | { kind: 'shopping' }
  /**
   * A gesture on a followed event (news-follow design D13): a creation refused, `gone` when its
   * edition is (`404`), or a taking up again refused (`409`).
   */
  | { kind: 'follow' | 'resume'; problemType: string; gone?: boolean };

type Answer =
  | { kind: 'accepted' }
  | { kind: 'gone' }
  | { kind: 'refused'; problemType: string }
  /**
   * 408, 429, 5xx, a body that is not JSON: kept. After an item write the replay stops, after the
   * mark of an edition it goes on.
   */
  | { kind: 'later' }
  /** 401, no answer, the bound reached: the replay stops, every row kept. */
  | { kind: 'stop' };

export type ReplayerDeps = CaptureReplayDeps & {
  stores: () => Promise<Stores | null>;
  /** Whether a sync runs: the replay never starts during one. */
  syncing: () => boolean;
  /** Asks one more sync, after a replay that got at least one answer. */
  sync: () => void;
  /**
   * Sends the changes of the shopping list (shopping-list design D3); false when the replay must
   * stop. Their answer is the list: no sync follows them.
   */
  sendShopping: (stores: Stores, onRefused: () => void) => Promise<boolean>;
  /** Writes again the rows of these items with the queue's writes (design D5). */
  recompute: (itemIds: readonly string[]) => Promise<void>;
};

/** What the server answered a gesture on a followed event. */
type FollowAnswer =
  /** `id`, the followed event a creation answered; null for a change. */
  { kind: 'accepted'; id: string | null } | Exclude<Answer, { kind: 'accepted' }>;

/**
 * Sends the queue to the server, the changes of the shopping list first, then the writes of items,
 * the finished editions, the marks of their events, the gestures on the followed events and the
 * captures (item-fiche design D6, news-today design D5, edition-redesign design D5, news-follow
 * design D13, app-capture design D3: neither a pin nor « J'ai terminé » waits for an image of
 * 20 MB): asked after each local write and at the end of each sync
 * that ends up to date; never during a sync (asked meanwhile, it waits for the end of one that ends
 * up to date); never two at a time, a replay asked while one runs running once after it.
 */
export class Replayer {
  private readonly deps: ReplayerDeps;
  private asked = false;
  private running: Promise<void> | null = null;
  private readonly listeners = new Set<(refusals: Refusal[]) => void>();
  /** By item, how many of its changes were refused since the launch, its reading apart. */
  private readonly refusedChanges = new Map<string, number>();
  private readonly captureReplay: CaptureReplay;

  constructor(deps: ReplayerDeps) {
    this.deps = deps;
    this.captureReplay = new CaptureReplay(deps);
  }

  /** Whether the request of this capture is under way (app-capture design D9). */
  isSending(clientId: string): boolean {
    return this.captureReplay.isSending(clientId);
  }

  /** What tells, compared with later, that a change of the item was refused meanwhile. */
  refusedChangesOf(itemId: string): number {
    return this.refusedChanges.get(itemId) ?? 0;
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
    const refusals: Refusal[] = [];
    /** Each one once: before the captures, whose images may take minutes, else when it stops. */
    const sayRefusals = () => {
      const said = refusals.splice(0);
      if (said.length > 0) {
        for (const listener of this.listeners) {
          listener(said);
        }
      }
    };
    /** What a change made meanwhile interrupts, so that it waits for one capture at most. */
    const sendCaptures = () => {
      sayRefusals();
      // During a sync the change waits for its end, as any replay asked then.
      const isAsked = () => this.asked && !this.deps.syncing();
      return this.captureReplay.run(stores.captures, onAnswer, isAsked);
    };
    try {
      while (
        (await this.deps.sendShopping(stores, () => refusals.push({ kind: 'shopping' }))) &&
        (await this.sendWrites(stores, refusals, onAnswer)) &&
        (await this.sendFinishes(stores.editionReads, onAnswer)) &&
        (await this.sendMarks(stores.marks, stores.editionReads, onAnswer)) &&
        (await this.sendFollows(stores.follows, refusals, onAnswer)) &&
        (await sendCaptures())
      ) {
        // The queue is read again from its start in this run: a sync that fails forgets no capture.
        this.asked = false;
      }
    } finally {
      sayRefusals();
      if (answered) {
        this.deps.sync();
      }
    }
  }

  /** Sends the pending writes in their order; false when the replay must stop, all kept. */
  private async sendWrites(
    { db, queue }: Stores,
    refusals: Refusal[],
    onAnswer: () => void,
  ): Promise<boolean> {
    let lastSeq = 0;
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
          // Both before its row leaves, which may fail: who waits for it must not take it for
          // accepted, and it is said.
          if (write.kind !== 'reading' && write.kind !== 'unread') {
            this.refusedChanges.set(write.itemId, this.refusedChangesOf(write.itemId) + 1);
          }
          refusals.push({ kind: write.kind, problemType: answer.problemType });
          await queue.drop(write.seq);
          await this.changedItem(write.itemId);
          onAnswer();
          break;
        case 'later':
        case 'stop':
          return false;
      }
    }
  }

  private async changedItem(itemId: string): Promise<void> {
    await this.deps.recompute([itemId]);
    this.deps.changed();
  }

  /**
   * Marks read the editions finished, in their order; false when the replay must stop, all kept.
   * One that is gone or refused is dropped without a word (RG-123); one the server fails on waits
   * for the next replay without holding back the captures (news-today design D5).
   */
  private async sendFinishes(reads: EditionReads, onAnswer: () => void): Promise<boolean> {
    for (const date of await reads.pending()) {
      const answer = await this.ask((signal) =>
        this.deps.client.PUT('/api/editions/{date}/read', { params: { path: { date } }, signal }),
      );
      if (answer.kind === 'stop') {
        return false;
      }
      if (answer.kind === 'later') {
        continue;
      }
      if (answer.kind === 'accepted') {
        // Kept, and shown read, until a refresh of the editions started after now.
        await reads.accept(date, this.deps.tick());
      } else {
        await reads.drop(date);
      }
      onAnswer();
    }
    return true;
  }

  /**
   * Sends the marks of the events (edition-redesign design D4): one request per event, every field
   * waiting in it, in the order of their first mark; false when the replay must stop, all kept. One
   * that is gone or refused is dropped without a word (RG-123); one the server fails on waits for
   * the next replay without holding back the follows nor the captures. The marks of an edition whose
   * finish still waits wait with it: sent first, a mark « unread » would be read again by the finish
   * (D5).
   */
  private async sendMarks(
    marks: StoryMarks,
    reads: EditionReads,
    onAnswer: () => void,
  ): Promise<boolean> {
    const unfinished = new Set(await reads.pending());
    for (const group of byStory(await marks.all())) {
      const [first] = group;
      if (first === undefined || unfinished.has(first.date)) {
        continue;
      }
      const fields = Object.fromEntries(group.map(({ field, value }) => [field, value]));
      const body = {
        made_at: first.madeAt,
        ...fields,
        // A dismissed event is read (RG-133); the server refuses one left unread.
        ...(fields.dismissed === true ? { read: true } : {}),
      };
      const answer = await this.ask((signal) =>
        this.deps.client.PATCH('/api/editions/{date}/stories/{story_id}', {
          params: { path: { date: first.date, story_id: first.storyId } },
          body,
          signal,
        }),
      );
      if (answer.kind === 'stop') {
        return false;
      }
      if (answer.kind === 'later') {
        continue;
      }
      if (answer.kind === 'accepted') {
        // Kept, and shown, until a refresh of the editions started after now.
        await marks.accept(group, this.deps.tick());
      } else {
        await marks.drop(group);
        this.deps.changed();
      }
      onAnswer();
    }
    return true;
  }

  /**
   * Sends the gestures on the followed events, in their order; false when the replay must stop, all
   * kept (D13). A refused creation drops the gestures made after it, and is said; a change of a
   * followed event that is gone is dropped silently. One the server fails on keeps the gestures
   * after it waiting, without holding back the captures.
   */
  private async sendFollows(
    follows: FollowWrites,
    refusals: Refusal[],
    onAnswer: () => void,
  ): Promise<boolean> {
    let lastSeq = 0;
    for (;;) {
      const next = (await follows.all()).find(
        (write) => write.acceptedMs === null && write.seq > lastSeq,
      );
      if (next === undefined) {
        return true;
      }
      lastSeq = next.seq;
      const answer = await this.sendFollow(next);
      const creation = next.kind === 'follow';
      switch (answer.kind) {
        case 'accepted':
          if (creation && answer.id !== null && answer.id !== next.followId) {
            await follows.replace(next.seq, answer.id, this.deps.tick());
          } else {
            // Kept, and shown, until a refresh of the follows started after now.
            await follows.accept(next.seq, this.deps.tick());
          }
          break;
        case 'gone':
        case 'refused':
          if (creation) {
            await follows.dropFollow(next.followId);
            refusals.push(
              answer.kind === 'gone'
                ? { kind: 'follow', problemType: 'about:blank', gone: true }
                : { kind: 'follow', problemType: answer.problemType },
            );
          } else {
            await follows.drop(next.seq);
            if (answer.kind === 'refused' && next.kind === 'resume') {
              refusals.push({ kind: 'resume', problemType: answer.problemType });
            }
          }
          break;
        case 'later':
          return true;
        case 'stop':
          return false;
      }
      onAnswer();
      this.deps.changed();
    }
  }

  private async sendFollow(write: QueuedFollowWrite): Promise<FollowAnswer> {
    let id: string | null = null;
    const answer = await this.ask(async (signal) => {
      if (write.kind === 'follow') {
        const sent = await this.deps.client.POST('/api/follows', { body: write.body, signal });
        id = sent.data?.id ?? null;
        return sent;
      }
      return this.deps.client.PATCH('/api/follows/{follow_id}', {
        params: { path: { follow_id: write.followId } },
        body: write.body,
        signal,
      });
    });
    return answer.kind === 'accepted' ? { kind: 'accepted', id } : answer;
  }

  private send(write: QueuedWrite): Promise<Answer> {
    const params = { path: { item_id: write.itemId } };
    return this.ask((signal) =>
      write.kind === 'unread' || write.kind === 'reading'
        ? this.deps.client.PUT('/api/items/{item_id}/progress', {
            params,
            body: write.body,
            signal,
          })
        : this.deps.client.PATCH('/api/items/{item_id}', { params, body: write.body, signal }),
    );
  }

  /** One request, bounded by its own timer; reduced to what the table of design D6 needs. */
  private async ask(
    request: (signal: AbortSignal) => Promise<{ response: Response; error?: unknown }>,
  ): Promise<Answer> {
    try {
      const { response, error } = await boundedRequest(WRITE_TIMEOUT_MS, request);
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
      return { kind: status === 401 ? 'stop' : 'later' };
    } catch (error) {
      // A body that is not JSON is the server's fault; anything else is the network's, or the
      // bound reached.
      return { kind: error instanceof SyntaxError ? 'later' : 'stop' };
    }
  }
}

/**
 * The marks waiting, by event of an edition as it was made, in the order of the first mark of each.
 */
function byStory(marks: readonly QueuedStoryMark[]): QueuedStoryMark[][] {
  const groups = new Map<string, QueuedStoryMark[]>();
  for (const mark of marks) {
    if (mark.acceptedMs === null) {
      const key = JSON.stringify([mark.date, mark.madeAt, mark.storyId]);
      groups.set(key, [...(groups.get(key) ?? []), mark]);
    }
  }
  return [...groups.values()];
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
