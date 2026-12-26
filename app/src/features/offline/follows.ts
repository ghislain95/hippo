// The followed events in the copy (news-follow design D13): their heads as the list answers them,
// their threads as each read answers it, and what the gestures waiting in the queue change of them.
// Whether an event is followed is read here at each change, never stored. No log in this module: a
// title, a sentence, a link or an identifier never leaves it (ADR-0027).
import type { ApiClient } from '@/api/client';
import type { components } from '@/api/schema.gen';
import { boundedRequest } from '@/features/offline/boundedRequest';
import type { CacheDb, CacheExecutor } from '@/features/offline/db/CacheDb';
import {
  editionOf,
  isArticle,
  isListOf,
  isRecord,
  isSentence,
  isText,
  type Edition,
} from '@/features/offline/editions';
import type { FollowWrites, QueuedFollowWrite } from '@/features/offline/queue/FollowWrites';
import type { Stores, SyncEngine } from '@/features/offline/sync';

export type FollowHead = components['schemas']['FollowHead'];
export type Follow = components['schemas']['Follow'];
export type FollowStep = components['schemas']['FollowStep'];
export type FollowOrigin = components['schemas']['FollowOrigin'];
export type EditionSection = components['schemas']['EditionSection'];

/** A followed event the copy holds: its head, and its thread, empty until it is read. */
export type StoredFollow = { head: FollowHead; thread: FollowStep[] };

/** The most followed events at once (RG-128). */
export const FOLLOW_LIMIT = 10;

/**
 * A followed event as the screens show it: the copy's, with the gestures of the queue laid over.
 */
export type ShownFollow = {
  id: string;
  /**
   * The event followed; null for a followed event the copy does not hold yet, known only by a stop
   * or a taking up again from one of its next steps.
   */
  origin: FollowOrigin | null;
  /** The title of its last step; empty when nothing tells it (an edition no longer held). */
  title: string;
  startedOn: string;
  lastStepOn: string;
  steps: number;
  quietMornings: number;
  stoppedAt: string | null;
  stoppedBy: FollowHead['stopped_by'];
  /** False while its creation waits for the server: it is on this iPhone only. */
  sent: boolean;
  /** The copy holds it; else only the queue knows it. */
  held: boolean;
  /** The latest first; for a followed event the copy does not hold, its event of the copy. */
  thread: FollowStep[];
};

/** The followed events of the copy, in the order they entered it. */
export async function heldFollows(db: CacheExecutor): Promise<StoredFollow[]> {
  const rows = await db.all<{ head: string; thread: string }>(
    'SELECT head, thread FROM follows ORDER BY rowid',
  );
  return rows.map(({ head, thread }) => ({
    head: JSON.parse(head) as FollowHead,
    thread: JSON.parse(thread) as FollowStep[],
  }));
}

/**
 * The followed events as the screens show them (D13): the queue read first, then the copy, then the
 * gestures laid over; a creation not yet in the copy shows its event, read in the edition of the
 * copy.
 */
export async function shownFollows({ db, follows }: Stores): Promise<ShownFollow[]> {
  // The queue first: a gesture that leaves it in between is shown twice, never zero times.
  const writes = await follows.all();
  const held = await heldFollows(db);
  const known = new Set(held.map(({ head }) => head.id));
  const events = new Map<string, FollowStep | null>();
  for (const write of writes) {
    if (write.kind === 'follow' && !known.has(write.followId) && !events.has(write.followId)) {
      events.set(write.followId, await stepOf(db, write.body));
    }
  }
  return laidOver(held, writes, events);
}

/**
 * The followed events of the copy with the gestures of the queue laid over, in their order (pure):
 * a creation adds the event it names unless the copy holds it, or holds another followed event of
 * that event; a stop stops it now, a taking up again clears its stop and its quiet mornings. A stop
 * or a taking up again of a followed event the copy does not hold (made from its next step before a
 * refresh brought it) adds it without origin nor title. `events` gives the event of each creation
 * the copy does not hold, null when the copy has lost its edition.
 */
export function laidOver(
  held: readonly StoredFollow[],
  writes: readonly QueuedFollowWrite[],
  events: ReadonlyMap<string, FollowStep | null>,
): ShownFollow[] {
  const shown = new Map<string, ShownFollow>(
    held.map(({ head, thread }) => [
      head.id,
      {
        id: head.id,
        origin: head.origin,
        title: head.title,
        startedOn: head.started_on,
        lastStepOn: head.last_step_on,
        steps: head.steps,
        quietMornings: head.quiet_mornings,
        stoppedAt: head.stopped_at,
        stoppedBy: head.stopped_by,
        sent: true,
        held: true,
        thread,
      },
    ]),
  );
  for (const write of writes) {
    const follow = shown.get(write.followId);
    if (write.kind === 'follow') {
      const { id, date, made_at, section, position } = write.body;
      const origin = { date, made_at, section, position };
      const counted = [...shown.values()].some((other) => sameOrigin(other.origin, origin));
      if (follow === undefined && !counted) {
        const event = events.get(id) ?? null;
        shown.set(id, {
          id,
          origin,
          title: event?.title ?? '',
          startedOn: date,
          lastStepOn: date,
          steps: 1,
          quietMornings: 0,
          stoppedAt: null,
          stoppedBy: null,
          sent: write.acceptedMs !== null,
          held: false,
          thread: event === null ? [] : [event],
        });
      }
    } else {
      const changed =
        follow ??
        ({
          id: write.followId,
          origin: null,
          title: '',
          startedOn: '',
          lastStepOn: '',
          steps: 0,
          quietMornings: 0,
          // Active until the gesture says otherwise: its next step tells it is followed.
          stoppedAt: null,
          stoppedBy: null,
          sent: true,
          held: false,
          thread: [],
        } satisfies ShownFollow);
      shown.set(changed.id, changed);
      const stopped = write.kind === 'stop';
      if (stopped !== (changed.stoppedAt !== null)) {
        changed.stoppedAt = stopped ? new Date(write.writtenMs).toISOString() : null;
        changed.stoppedBy = stopped ? 'user' : null;
        changed.quietMornings = stopped ? changed.quietMornings : 0;
      }
    }
  }
  return [...shown.values()];
}

function sameOrigin(a: FollowOrigin | null, b: FollowOrigin): boolean {
  return (
    a !== null &&
    a.date === b.date &&
    a.made_at === b.made_at &&
    a.section === b.section &&
    a.position === b.position
  );
}

/** How many followed events count against the limit of ten: the active ones (RG-128). */
export const activeCount = (follows: readonly ShownFollow[]): number =>
  follows.filter(({ stoppedAt }) => stoppedAt === null).length;

/** Where an event is in its edition, as a creation names it (D3). */
export type EventPlace = { section: EditionSection; position: number };

/**
 * The followed event of an event of `edition`, by its origin: the day, the making, the section and
 * the place (D3, D13). An edition made again is another edition: none of its events is followed.
 */
export function followOfEvent(
  follows: readonly ShownFollow[],
  edition: Pick<Edition, 'date' | 'made_at'>,
  { section, position }: EventPlace,
): ShownFollow | null {
  const origin = { date: edition.date, made_at: edition.made_at, section, position };
  return follows.find((follow) => sameOrigin(follow.origin, origin)) ?? null;
}

/** The followed event a next step continues (D5), by its identifier; null when none is shown. */
export function followOfStep(
  follows: readonly ShownFollow[],
  { follow }: { follow?: { id: string } | null },
): ShownFollow | null {
  return follow == null ? null : (follows.find(({ id }) => id === follow.id) ?? null);
}

/** Finds what is followed of one event among those shown. */
export type FindFollow = (follows: readonly ShownFollow[]) => ShownFollow | null;

/**
 * « Annuler » of « Suivre » (news-cards design D12): stops what is followed of an event when it is
 * called, whatever identifier it was followed under. Shown at once; but while its creation is on its
 * way, the server may answer with the follow the other iPhone had made, and what was queued under ours
 * is dropped (`FollowWrites.replace`): that one is then stopped. What waits for the network does not
 * hold it. `already` is what was just stopped of the event.
 */
export async function stopFollowOf(
  engine: SyncEngine,
  find: FindFollow,
  already: string | null = null,
): Promise<void> {
  let changed: () => void = () => undefined;
  const unsubscribe = engine.onApplied(() => changed());
  let sending = true;
  const watch = () => {
    sending = true;
    const ended = () => {
      sending = false;
      changed();
    };
    engine.idle().then(ended, ended);
  };
  watch();
  let stopped = already;
  try {
    for (;;) {
      // Before the read: a change that comes during it is not missed.
      const change = new Promise<void>((resolve) => {
        changed = resolve;
      });
      const last = !sending;
      const follow = find(await engine.follows());
      if (follow === null) {
        return;
      }
      if (follow.stoppedAt === null) {
        if (follow.id === stopped) {
          // Followed again since.
          return;
        }
        await engine.changeFollow(follow.id, true);
        stopped = follow.id;
        watch();
      } else if (follow.sent || last) {
        return;
      } else {
        await change;
      }
    }
  } finally {
    unsubscribe();
  }
}

/**
 * « Ne plus suivre »: answers once the stop is kept on the iPhone. While the creation is on its way,
 * it is then seen through as `stopFollowOf` does; if that cannot be kept, the event says it is
 * followed.
 */
export async function stopFollow(engine: SyncEngine, id: string): Promise<void> {
  // Before the stop: the answer may replace this identifier at any time.
  const follow = (await engine.follows()).find((shown) => shown.id === id);
  await engine.changeFollow(id, true);
  const origin = follow?.origin ?? null;
  if (origin === null || follow?.sent === true) {
    return;
  }
  const find: FindFollow = (follows) =>
    follows.find((shown) => sameOrigin(shown.origin, origin)) ?? null;
  stopFollowOf(engine, find, id).catch(() => undefined);
}

/**
 * « Annuler » of « Ne plus suivre »: follows an event again, unless it is, when it is called. False,
 * and nothing done, when ten are followed.
 */
export async function resumeFollowOf(engine: SyncEngine, find: FindFollow): Promise<boolean> {
  const follows = await engine.follows();
  const follow = find(follows);
  if (follow === null || follow.stoppedAt === null) {
    return true;
  }
  if (activeCount(follows) >= FOLLOW_LIMIT) {
    return false;
  }
  await engine.changeFollow(follow.id, false);
  return true;
}

/** The event of a creation in the edition of the copy, as a step; null when the copy lost it. */
async function stepOf(
  db: CacheExecutor,
  { date, made_at, section, position }: components['schemas']['NewFollow'],
): Promise<FollowStep | null> {
  const stored = await editionOf(db, date);
  const story =
    stored === null || stored.edition.made_at !== made_at
      ? undefined
      : stored.edition[section][position - 1];
  return story === undefined
    ? null
    : { date, title: story.title, sentences: story.sentences, articles: story.articles };
}

export type FollowRefresh = {
  db: CacheDb;
  writes: FollowWrites;
  client: ApiClient;
  /** Cancels the refresh: what it stored stays. */
  signal: AbortSignal;
  timeoutMs: number;
  /** A strictly increasing instant, shared with the acceptance of the gestures. */
  tick: () => number;
  /** What the screens show changed. */
  changed: () => void;
};

/**
 * Brings the followed events of the copy in step with the server's (D13): the list, then the thread
 * of each one the copy does not hold or whose number of steps changed. A server older than the app,
 * or one that fails, changes nothing; a thread it cannot give is asked again at the next refresh,
 * the others still asked. Without answer (no network, the bound reached, cancelled), it rejects,
 * what it stored kept.
 */
export async function refreshFollows(refresh: FollowRefresh): Promise<void> {
  const { db, writes, client, signal, timeoutMs, changed } = refresh;
  const startedMs = refresh.tick();
  const list = await boundedRequest(
    timeoutMs,
    (bounded) => client.GET('/api/follows', { signal: bounded }),
    signal,
  );
  if (!isFollowList(list.data)) {
    return;
  }
  const { follows } = list.data;
  // This list already holds the gestures accepted before it was asked.
  const dropped = await writes.dropAccepted(startedMs);
  const applied = await writeFollows(db, (tx) => applyList(tx, follows));
  if (dropped || applied.changed) {
    changed();
  }
  for (const id of applied.missing) {
    const body = await boundedRequest(
      timeoutMs,
      (bounded) =>
        client.GET('/api/follows/{follow_id}', {
          params: { path: { follow_id: id } },
          signal: bounded,
        }),
      signal,
    ).then(({ data }) => data, nullWhenNotJson);
    if (isFollowOf(id, body)) {
      await writeFollows(db, (tx) => storeThread(tx, body));
      changed();
    }
  }
}

/**
 * The one way to write the followed events: what a write deletes or replaces is overwritten in the
 * file, as for the editions (RG-124).
 */
function writeFollows<T>(db: CacheDb, task: (tx: CacheExecutor) => Promise<T>): Promise<T> {
  return db.write(async (tx) => {
    await tx.exec('PRAGMA secure_delete = ON');
    return task(tx);
  });
}

/**
 * Drops the followed events the list does not hold, writes the heads that changed, and adds the new
 * ones without their thread; answers those whose thread must be read, in the order of the list.
 */
async function applyList(
  tx: CacheExecutor,
  heads: readonly FollowHead[],
): Promise<{ changed: boolean; missing: string[] }> {
  const held = await tx.all<{ id: string; steps: number; head: string }>(
    'SELECT id, steps, head FROM follows',
  );
  let changed = false;
  for (const { id } of held) {
    if (!heads.some((head) => head.id === id)) {
      await tx.run('DELETE FROM follows WHERE id = ?', [id]);
      changed = true;
    }
  }
  const missing: string[] = [];
  for (const head of heads) {
    const row = held.find(({ id }) => id === head.id);
    const text = JSON.stringify(head);
    if (row === undefined) {
      await tx.run("INSERT INTO follows (id, steps, head, thread) VALUES (?, 0, ?, '[]')", [
        head.id,
        text,
      ]);
      changed = true;
    } else if (row.head !== text) {
      await tx.run('UPDATE follows SET head = ? WHERE id = ?', [text, head.id]);
      changed = true;
    }
    if (row?.steps !== head.steps) {
      missing.push(head.id);
    }
  }
  return { changed, missing };
}

/** A thread read; the followed event left the copy meanwhile is not brought back. */
function storeThread(tx: CacheExecutor, { thread, ...head }: Follow): Promise<void> {
  return tx.run('UPDATE follows SET steps = ?, head = ?, thread = ? WHERE id = ?', [
    head.steps,
    JSON.stringify(head),
    JSON.stringify(thread),
    head.id,
  ]);
}

/** A body that is not JSON is an answer, the server's fault; any other error is the network's. */
function nullWhenNotJson(error: unknown): null {
  if (error instanceof SyntaxError) {
    return null;
  }
  throw error;
}

const isNumber = (body: unknown): body is number => typeof body === 'number';

function isOrigin(body: unknown): boolean {
  return (
    isRecord(body) &&
    isText(body.date) &&
    isText(body.made_at) &&
    (body.section === 'general' || body.section === 'tech') &&
    isNumber(body.position)
  );
}

/**
 * Active (both null), or stopped at a readable time by `user` or `quiet`: the list dates a stop.
 */
function isStop(at: unknown, by: unknown): boolean {
  if (at === null) {
    return by === null;
  }
  return isText(at) && !Number.isNaN(Date.parse(at)) && (by === 'user' || by === 'quiet');
}

function isFollowHead(body: unknown): body is FollowHead {
  return (
    isRecord(body) &&
    isText(body.id) &&
    isText(body.title) &&
    isText(body.started_on) &&
    isText(body.last_step_on) &&
    isNumber(body.steps) &&
    isNumber(body.quiet_mornings) &&
    isStop(body.stopped_at, body.stopped_by) &&
    isOrigin(body.origin)
  );
}

function isFollowList(body: unknown): body is components['schemas']['FollowList'] {
  return isRecord(body) && isListOf(isFollowHead, body.follows);
}

function isStep(body: unknown): boolean {
  return (
    isRecord(body) &&
    isText(body.date) &&
    isText(body.title) &&
    isListOf(isSentence, body.sentences) &&
    isListOf(isArticle, body.articles)
  );
}

/** A body shaped as the followed event `id` and its thread, down to what a screen draws. */
function isFollowOf(id: string, body: unknown): body is Follow {
  return isRecord(body) && isListOf(isStep, body.thread) && isFollowHead(body) && body.id === id;
}
