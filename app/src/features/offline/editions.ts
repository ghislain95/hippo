import type { ApiClient } from '@/api/client';
import type { components } from '@/api/schema.gen';
import { boundedRequest } from '@/features/offline/boundedRequest';
import type { CacheDb, CacheExecutor } from '@/features/offline/db/CacheDb';
import type { EditionReads } from '@/features/offline/queue/EditionReads';
import { editionDay, firstEditionDay } from '@/ui/dates';

// The morning editions of the copy (news-today design D4). No log in this module: what an edition
// tells, its links and its day never leave it (ADR-0027).

export type Edition = components['schemas']['Edition'];
type EditionHead = components['schemas']['EditionHead'];

/** An edition the copy holds, without what it tells. */
export type HeldEdition = { date: string; madeAt: string; read: boolean };

/** An edition whole. */
export type StoredEdition = { edition: Edition; read: boolean };

/** The editions the copy holds, the latest first. */
export async function heldEditions(db: CacheExecutor): Promise<HeldEdition[]> {
  const rows = await db.all<{ date: string; made_at: string; read: number }>(
    'SELECT date, made_at, read FROM editions ORDER BY date DESC',
  );
  return rows.map((row) => ({ date: row.date, madeAt: row.made_at, read: row.read === 1 }));
}

/**
 * The edition of `date`, as the server answered it; null when the copy does not hold it. `read`
 * tells whether it is read, never its `read_at`, which is the one of the day it was received.
 */
export async function editionOf(db: CacheExecutor, date: string): Promise<StoredEdition | null> {
  const row = await db.first<{ read: number; body: string }>(
    'SELECT read, body FROM editions WHERE date = ?',
    [date],
  );
  return row === null ? null : { edition: JSON.parse(row.body) as Edition, read: row.read === 1 };
}

/** A morning of the copy, as the list of the previous ones shows it. */
export type Morning = { date: string; events: number };

/** What the copy holds of the mornings, for the edition day `day`. */
export type HeldMornings = {
  day: string;
  /** The latest first, the one of `day` included. */
  mornings: Morning[];
  checkedMs: number | null;
};

/** The mornings the copy holds; their events are counted without reading what they tell. */
export async function heldMornings(db: CacheExecutor, day: string): Promise<HeldMornings> {
  const mornings = await db.all<Morning>(
    `SELECT date, json_array_length(body, '$.general') + json_array_length(body, '$.tech') AS events
     FROM editions ORDER BY date DESC`,
  );
  return { day, mornings, checkedMs: await editionsCheckedMs(db) };
}

/**
 * When the server gave the list of the last refresh that left nothing missing; null before any.
 * Only then does a day without edition in the copy have none on the server (design D7).
 */
export async function editionsCheckedMs(db: CacheExecutor): Promise<number | null> {
  const row = await db.first<{ editions_checked_ms: number | null }>(
    'SELECT editions_checked_ms FROM sync_state WHERE id = 1',
  );
  return row?.editions_checked_ms ?? null;
}

/**
 * The one way to write the editions: what a write deletes or replaces is overwritten in the file,
 * so that nothing of a deleted edition stays in it (RG-124). The setting is the connection's, and
 * each write of the app has its own.
 */
function writeEditions<T>(db: CacheDb, task: (tx: CacheExecutor) => Promise<T>): Promise<T> {
  return db.write(async (tx) => {
    await tx.exec('PRAGMA secure_delete = ON');
    return task(tx);
  });
}

/** Deletes the editions older than the six days before `now`; true when there were any. */
export async function dropOldEditions(db: CacheDb, now: number): Promise<boolean> {
  const first = firstEditionDay(now);
  if ((await db.first('SELECT date FROM editions WHERE date < ? LIMIT 1', [first])) === null) {
    return false;
  }
  await writeEditions(db, (tx) => tx.run('DELETE FROM editions WHERE date < ?', [first]));
  return true;
}

/** Shows the editions of these days as read; a day the copy does not hold changes nothing. */
export async function showRead(db: CacheDb, days: Iterable<string>): Promise<void> {
  const dates = [...days];
  if (dates.length > 0) {
    await writeEditions(db, (tx) =>
      tx.run(
        'UPDATE editions SET read = 1 WHERE read = 0 AND date IN (SELECT value FROM json_each(?))',
        [JSON.stringify(dates)],
      ),
    );
  }
}

export type EditionRefresh = {
  db: CacheDb;
  reads: EditionReads;
  client: ApiClient;
  /** Cancels the refresh: what it stored stays. */
  signal: AbortSignal;
  timeoutMs: number;
  now: () => number;
  /** A strictly increasing instant, shared with the acceptance of the writes. */
  tick: () => number;
  /** The visible copy changed. */
  changed: () => void;
};

/**
 * Brings the editions of the copy in step with the server's (design D4): the list, then each
 * edition the copy does not hold as it was made, the latest first. An edition the server cannot
 * give is left to the next refresh, the others still asked; without answer (no network, the bound
 * reached, cancelled), it rejects, what it stored kept.
 */
export async function refreshEditions(refresh: EditionRefresh): Promise<void> {
  const { db, reads, client, signal, timeoutMs, now, changed } = refresh;
  const startedMs = refresh.tick();
  const list = await boundedRequest(
    timeoutMs,
    (bounded) => client.GET('/api/editions', { signal: bounded }),
    signal,
  );
  // A server older than the app answers 404: nothing changes.
  if (!isEditionList(list.data)) {
    return;
  }
  const listedMs = now();
  const first = firstEditionDay(listedMs);
  const heads = list.data.editions.filter((head) => head.date >= first);
  // This list already tells the marks accepted before it was asked; the others still count.
  await reads.dropAccepted(startedMs);
  const applied = await writeEditions(db, async (tx) => applyList(tx, heads, await reads.days()));
  if (applied.changed) {
    changed();
  }

  let complete = true;
  for (const { date } of applied.missing) {
    const body = await boundedRequest(
      timeoutMs,
      (bounded) =>
        client.GET('/api/editions/{date}', { params: { path: { date } }, signal: bounded }),
      signal,
    ).then(({ data }) => data, nullWhenNotJson);
    if (isEditionOf(date, body)) {
      await writeEditions(db, async (tx) => storeEdition(tx, body, await reads.days()));
      changed();
    } else {
      complete = false;
    }
  }
  if (!complete) {
    return;
  }

  await db.write((tx) =>
    tx.run('UPDATE sync_state SET editions_checked_ms = ? WHERE id = 1', [listedMs]),
  );
  // Only this date lets a screen say that the day has no edition (design D7).
  if (heads.length > 0 && !heads.some((head) => head.date === editionDay(listedMs))) {
    changed();
  }
}

/** A body that is not JSON is an answer, the server's fault; any other error is the network's. */
function nullWhenNotJson(error: unknown): null {
  if (error instanceof SyntaxError) {
    return null;
  }
  throw error;
}

/**
 * Drops the editions that are not listed and updates which are read; answers the listed ones the
 * copy does not hold. One made again stays as it is until the new one replaces it.
 */
async function applyList(
  tx: CacheExecutor,
  heads: readonly EditionHead[],
  finished: ReadonlySet<string>,
): Promise<{ changed: boolean; missing: EditionHead[] }> {
  const held = await heldEditions(tx);
  let changed = false;
  for (const { date, madeAt, read } of held) {
    const head = heads.find((listed) => listed.date === date);
    if (head === undefined) {
      await tx.run('DELETE FROM editions WHERE date = ?', [date]);
      changed = true;
    } else if (head.made_at === madeAt && isRead(head, finished) !== read) {
      await tx.run('UPDATE editions SET read = ? WHERE date = ?', [read ? 0 : 1, date]);
      changed = true;
    }
  }
  const missing = heads.filter(
    (head) => !held.some(({ date, madeAt }) => date === head.date && madeAt === head.made_at),
  );
  return { changed, missing };
}

function storeEdition(
  tx: CacheExecutor,
  edition: Edition,
  finished: ReadonlySet<string>,
): Promise<void> {
  return tx.run(
    `INSERT INTO editions (date, made_at, read, body) VALUES (?, ?, ?, ?)
     ON CONFLICT (date) DO UPDATE SET made_at = excluded.made_at, read = excluded.read,
       body = excluded.body`,
    [edition.date, edition.made_at, isRead(edition, finished) ? 1 : 0, JSON.stringify(edition)],
  );
}

/** Read on the server, or finished here and not yet told by a list. */
function isRead(head: EditionHead, finished: ReadonlySet<string>): boolean {
  return head.read_at !== null || finished.has(head.date);
}

function isEditionHead(body: unknown): body is EditionHead {
  if (typeof body !== 'object' || body === null) {
    return false;
  }
  const head = body as Record<string, unknown>;
  return (
    typeof head.date === 'string' &&
    typeof head.made_at === 'string' &&
    (head.read_at === null || typeof head.read_at === 'string')
  );
}

function isEditionList(body: unknown): body is components['schemas']['EditionList'] {
  if (typeof body !== 'object' || body === null || !('editions' in body)) {
    return false;
  }
  return Array.isArray(body.editions) && body.editions.every(isEditionHead);
}

/** A body shaped as the Edition of `date`; its events are trusted as the contract types them. */
function isEditionOf(date: string, body: unknown): body is Edition {
  return (
    isEditionHead(body) &&
    body.date === date &&
    'general' in body &&
    Array.isArray(body.general) &&
    'tech' in body &&
    Array.isArray(body.tech)
  );
}
