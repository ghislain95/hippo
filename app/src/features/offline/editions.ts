import type { ApiClient } from '@/api/client';
import type { components } from '@/api/schema.gen';
import { boundedRequest } from '@/features/offline/boundedRequest';
import type { CacheDb, CacheExecutor } from '@/features/offline/db/CacheDb';
import type { EditionReads } from '@/features/offline/queue/EditionReads';
import { proposalsOf, replaceProposals } from '@/features/offline/proposals';
import type { StoryMarks } from '@/features/offline/queue/StoryMarks';
import { editionDay, firstEditionDay, shiftDay } from '@/ui/dates';

// The morning editions of the copy (news-today design D4). No log in this module: what an edition
// tells, its links and its day never leave it (ADR-0027).

export type Edition = components['schemas']['Edition'];
type EditionHead = components['schemas']['EditionHead'];
export type EditionStoryState = components['schemas']['EditionStoryState'];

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
 * The edition of `date`, as the server answered it; null when the copy does not hold it, or holds
 * something else. `read` tells whether it is read, never its `read_at`, which is the one of the day
 * it was received.
 */
export async function editionOf(db: CacheExecutor, date: string): Promise<StoredEdition | null> {
  const held = await editionAndStatesOf(db, date);
  return held === null ? null : { edition: held.edition, read: held.read };
}

/**
 * The edition of `date` as `editionOf` answers it, and the states of its events as the server last
 * told them (edition-redesign design D3), read together; `states` is null until a list or the
 * edition told them.
 */
export async function editionAndStatesOf(
  db: CacheExecutor,
  date: string,
): Promise<(StoredEdition & { states: EditionStoryState[] | null }) | null> {
  const row = await db.first<{ read: number; body: string; states: string | null }>(
    'SELECT read, body, states FROM editions WHERE date = ?',
    [date],
  );
  const body: unknown = row === null ? null : JSON.parse(row.body);
  if (row === null || !isEditionOf(date, body)) {
    return null;
  }
  const states: unknown = row.states === null ? null : JSON.parse(row.states);
  return {
    edition: body,
    read: row.read === 1,
    states: isStates(states) ? states : null,
  };
}

/** The links of every article of the editions since `firstDay`, as the server answered them. */
export async function editionLinks(db: CacheExecutor, firstDay: string): Promise<string[]> {
  const links: string[] = [];
  for (const { date } of await heldEditions(db)) {
    const stored = date < firstDay ? null : await editionOf(db, date);
    if (stored !== null) {
      links.push(
        ...storiesOf(stored.edition).flatMap(({ articles }) => articles.map((a) => a.url)),
      );
    }
  }
  return links;
}

/**
 * Every event of an edition: the next steps of `followed` (news-follow design D5), which a server
 * older than the app does not answer, then `general` and `tech`.
 */
export function storiesOf({ followed, general, tech }: Edition): Edition['general'] {
  return [...(followed ?? []), ...general, ...tech];
}

export type EditionCloseStory = components['schemas']['EditionCloseStory'];

/**
 * The close events of a section (dismiss-learns design D8, RG-140): none for an edition of a server
 * older than them, which does not answer them.
 */
export function closeOf(edition: Edition, section: 'general' | 'tech'): EditionCloseStory[] {
  // The type of the contract says they are there; a former server's body has none.
  const close: EditionCloseStory[] | undefined =
    section === 'general' ? edition.general_close : edition.tech_close;
  return close ?? [];
}

/** A morning of the copy, as the list of the previous ones shows it. */
export type Morning = { date: string; events: number };

/** What the copy holds of the mornings, on a day in Paris. */
export type HeldMornings = {
  /**
   * The day of the edition Aujourd'hui shows (edition-redesign design D7): that day when the copy
   * holds its edition, else the day before when it holds that one, else that day.
   */
  day: string;
  /** The latest first, the one of `day` included. */
  mornings: Morning[];
  checkedMs: number | null;
};

/** The mornings since `firstDay` but the one Aujourd'hui shows, the latest first (RG-124). */
export function pastMornings(
  { day, mornings }: Pick<HeldMornings, 'day' | 'mornings'>,
  firstDay: string,
): Morning[] {
  return mornings.filter(({ date }) => date !== day && date >= firstDay);
}

/**
 * The mornings the copy holds on `today` (the date in Paris), and the day of the one Aujourd'hui
 * shows; their events are counted without reading what they tell, the next steps included
 * (news-follow design D14).
 */
export async function heldMornings(db: CacheExecutor, today: string): Promise<HeldMornings> {
  const mornings = await db.all<Morning>(
    `SELECT date, json_array_length(body, '$.general') + json_array_length(body, '$.tech')
       + coalesce(json_array_length(body, '$.followed'), 0) AS events
     FROM editions ORDER BY date DESC`,
  );
  return { day: shownDay(today, mornings), mornings, checkedMs: await editionsCheckedMs(db) };
}

/**
 * From midnight until the edition of the day is in the copy, the one of the day before (RG-122,
 * edition-redesign design D7); at most until the end of the day: then neither.
 */
export function shownDay(today: string, mornings: readonly Morning[]): string {
  const yesterday = shiftDay(today, -1);
  const held = (day: string) => mornings.some(({ date }) => date === day);
  return !held(today) && held(yesterday) ? yesterday : today;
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
  marks: StoryMarks;
  client: ApiClient;
  /** Cancels the refresh: what it stored stays. */
  signal: AbortSignal;
  timeoutMs: number;
  now: () => number;
  /** A strictly increasing instant, shared with the acceptance of the writes. */
  tick: () => number;
  /** The visible copy changed. */
  changed: () => void;
  /**
   * Whether a proposal of less room was answered since this refresh started: a list asked before
   * that answer never stores its proposals over it (dismiss-learns design D8).
   */
  proposalsSuperseded?: () => boolean;
};

/**
 * Brings the editions of the copy in step with the server's (design D4): the list, with the states
 * of the events of each edition (edition-redesign design D3), then each edition the copy does not
 * hold as it was made, the latest first. An edition the server cannot
 * give is left to the next refresh, the others still asked; without answer (no network, the bound
 * reached, cancelled), it rejects, what it stored kept.
 */
export async function refreshEditions(refresh: EditionRefresh): Promise<void> {
  const { db, reads, marks, client, signal, timeoutMs, now, changed } = refresh;
  const proposalsSuperseded = refresh.proposalsSuperseded ?? (() => false);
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
  // This list already tells the finishes and the marks accepted before it was asked: only the others
  // count in what it writes. Those accepted stay in the queue, shown, until the end of the refresh,
  // after the states and the editions made again they led to: a screen that reads in between shows
  // them twice, never zero times.
  const finished = await reads.daysAfter(startedMs);
  // The proposals of less room come with the list (dismiss-learns design D8), and are written with it.
  const proposals = proposalsOf(list.data);
  const applied = await writeEditions(db, async (tx) => {
    const listed = await applyList(tx, heads, finished);
    const replaced =
      proposals !== null && !proposalsSuperseded() && (await replaceProposals(tx, proposals));
    return { ...listed, changed: listed.changed || replaced };
  });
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
      await writeEditions(db, async (tx) => storeEdition(tx, body, finished));
      changed();
    } else {
      complete = false;
    }
  }
  await reads.dropAccepted(startedMs);
  if (await marks.dropAccepted(startedMs)) {
    changed();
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
 * Drops the editions that are not listed and updates which are read and the states of their events;
 * answers the listed ones the copy does not hold. One made again stays as it is until the new one
 * replaces it.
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
      continue;
    }
    if (head.made_at !== madeAt) {
      continue;
    }
    if (isRead(head, finished) !== read) {
      await tx.run('UPDATE editions SET read = ? WHERE date = ?', [read ? 0 : 1, date]);
      changed = true;
    }
    const states = statesText(head);
    const stored = await tx.first('SELECT 1 FROM editions WHERE date = ? AND states IS ?', [
      date,
      states,
    ]);
    if (stored === null) {
      await tx.run('UPDATE editions SET states = ? WHERE date = ?', [states, date]);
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
    `INSERT INTO editions (date, made_at, read, body, states) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (date) DO UPDATE SET made_at = excluded.made_at, read = excluded.read,
       body = excluded.body, states = excluded.states`,
    [
      edition.date,
      edition.made_at,
      isRead(edition, finished) ? 1 : 0,
      JSON.stringify(edition),
      statesText(edition),
    ],
  );
}

/** The states as the copy stores them; null from a server older than them. */
function statesText({ story_states }: Pick<EditionHead, 'story_states'>): string | null {
  return story_states === undefined ? null : JSON.stringify(story_states);
}

/** Read on the server, or finished here and not yet told by a list. */
function isRead(head: EditionHead, finished: ReadonlySet<string>): boolean {
  return head.read_at !== null || finished.has(head.date);
}

export const isRecord = (body: unknown): body is Record<string, unknown> =>
  typeof body === 'object' && body !== null;

export const isText = (body: unknown): body is string => typeof body === 'string';

export const isListOf = (check: (element: unknown) => boolean, body: unknown): body is unknown[] =>
  Array.isArray(body) && body.every(check);

/** `story_states` may be absent: a server older than them does not answer them. */
function isEditionHead(body: unknown): body is EditionHead {
  return (
    isRecord(body) &&
    isText(body.date) &&
    isText(body.made_at) &&
    (body.read_at === null || isText(body.read_at)) &&
    (body.story_states === undefined || isStates(body.story_states))
  );
}

function isStates(body: unknown): body is EditionStoryState[] {
  return isListOf(isStoryState, body);
}

function isStoryState(body: unknown): body is EditionStoryState {
  return (
    isRecord(body) &&
    typeof body.id === 'number' &&
    typeof body.read === 'boolean' &&
    typeof body.dismissed === 'boolean'
  );
}

function isEditionList(body: unknown): body is components['schemas']['EditionList'] {
  return isRecord(body) && isListOf(isEditionHead, body.editions);
}

/**
 * A body shaped as the Edition of `date`, down to what a screen draws: one it could not draw would
 * take the app down at each opening. `followed`, `general_close` and `tech_close`, which a server
 * older than the app does not answer, may be absent (news-follow design D5, dismiss-learns D8).
 */
function isEditionOf(date: string, body: unknown): body is Edition {
  return (
    isRecord(body) &&
    body.date === date &&
    isListOf(isStory, body.general) &&
    isListOf(isStory, body.tech) &&
    (body.followed === undefined || isListOf(isStep, body.followed)) &&
    (body.general_close === undefined || isListOf(isCloseStory, body.general_close)) &&
    (body.tech_close === undefined || isListOf(isCloseStory, body.tech_close)) &&
    isEditionHead(body)
  );
}

/**
 * An importance the app does not know is let through: it says nothing on screen. `id` may be
 * absent: a server older than the marks does not answer it (edition-redesign design D9).
 */
function isStory(body: unknown): boolean {
  return (
    isRecord(body) &&
    (body.id === undefined || typeof body.id === 'number') &&
    isText(body.title) &&
    (body.topic === null || isText(body.topic)) &&
    isListOf(isArticle, body.articles) &&
    body.articles.length > 0 &&
    isListOf(isSentence, body.sentences)
  );
}

/**
 * A close event (dismiss-learns design D4): its articles, and the dismissed event it resembles, or
 * null when that one is deleted.
 */
function isCloseStory(body: unknown): boolean {
  return (
    isRecord(body) &&
    isListOf(isArticle, body.articles) &&
    body.articles.length > 0 &&
    (body.dismissed === null ||
      (isRecord(body.dismissed) &&
        isText(body.dismissed.date) &&
        isText(body.dismissed.made_at) &&
        typeof body.dismissed.story_id === 'number' &&
        isText(body.dismissed.title)))
  );
}

/** A next step: an event that names the followed event it continues. */
function isStep(body: unknown): boolean {
  return (
    isStory(body) &&
    isRecord(body) &&
    isRecord(body.follow) &&
    isText(body.follow.id) &&
    isText(body.follow.since) &&
    (body.follow.previous === null ||
      (isRecord(body.follow.previous) &&
        isText(body.follow.previous.date) &&
        isText(body.follow.previous.title)))
  );
}

export function isArticle(body: unknown): boolean {
  return isRecord(body) && isText(body.media) && isText(body.title) && isText(body.url);
}

/** A sentence without `kind`, of a server older than the follows, is a fact. */
export function isSentence(body: unknown): boolean {
  return (
    isRecord(body) &&
    isText(body.text) &&
    isListOf((source) => typeof source === 'number', body.sources)
  );
}
