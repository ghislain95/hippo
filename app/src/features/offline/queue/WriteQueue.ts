import type { components } from '@/api/schema.gen';
import type { CacheDb, CacheExecutor, SqlValue } from '@/features/offline/db/CacheDb';
import type { Filing } from '@/features/offline/itemCategories';
import type { Passage } from '@/features/offline/passages';
import type { KeptPlace } from '@/features/offline/reading';
import { cleanTitle, trimSpaces } from '@/features/offline/titleText';

type ItemPatch = components['schemas']['ItemPatch'];
type ReadingProgress = components['schemas']['ReadingProgress'];
type ForcedReadStatus = components['schemas']['ForcedReadStatus'];

/** A field of the item, sent alone by `PATCH /api/items/{item_id}` (design D3). */
export type FieldKind =
  'pin' | 'annotations' | 'user_note' | 'category' | 'content_type' | 'tags' | 'title' | 'passage';

/** A field that has one row for the item: a passage has one for each record. */
type WholeField = Exclude<FieldKind, 'passage'>;

/** A capture note, or the text of a note, as a sheet leaves it, and the one it started from. */
export type NoteChange = { text: string; from: string | null };

/** A reading row, sent by `PUT /api/items/{item_id}/progress`: at most one of each per item. */
export type ReadingKind = 'unread' | 'reading';

type Row = {
  seq: number;
  itemId: string;
  /** The analysis date of the fiche a position was measured on; null without a position. */
  analyzedAt: string | null;
  /** When the user made the write, in milliseconds since the epoch. */
  writtenMs: number;
  /** When the server accepted it; null while pending. */
  acceptedMs: number | null;
};

/** A write of the queue, pending or accepted, as it is sent. */
export type QueuedWrite =
  | (Row & { kind: FieldKind; body: ItemPatch })
  | (Row & { kind: ReadingKind; body: ReadingProgress });

type StoredRow = {
  seq: number;
  item_id: string;
  kind: string;
  body: string;
  analyzed_at: string | null;
  written_ms: number;
  accepted_ms: number | null;
};

const COLUMNS = 'seq, item_id, kind, body, analyzed_at, written_ms, accepted_ms';
const FIELD_KINDS: readonly string[] = [
  'pin',
  'annotations',
  'user_note',
  'category',
  'content_type',
  'tags',
  'title',
  'passage',
] satisfies FieldKind[];
const READING_KINDS: readonly string[] = ['unread', 'reading'];

/**
 * The local queue of the writes of RG-102 (item-fiche design D2, D3), on its own file. One method
 * per gesture, each one write of the queue's chain; a row's `seq` follows its last change: a
 * replaced or merged row is deleted and inserted again, so that a `seq` names one content only
 * and the replay can accept exactly what it sent. The rows stay until the server accepted them
 * and a sync started after brought them (`dropAccepted`).
 */
export class WriteQueue {
  private readonly db: CacheDb;

  constructor(db: CacheDb) {
    this.db = db;
  }

  setPinned(itemId: string, pinned: boolean, writtenMs: number): Promise<void> {
    return this.replace(itemId, 'pin', { is_pinned: pinned }, writtenMs);
  }

  /** Trimmed at its edges as RG-09 says; a blank text clears the annotations. */
  setAnnotations(itemId: string, text: string, writtenMs: number): Promise<void> {
    return this.replace(itemId, 'annotations', { annotations: trimmedText(text) }, writtenMs);
  }

  /**
   * The whole note, trimmed, a blank one cleared (RG-09), with the ones it may have been written from:
   * the server then keeps what sharing the link again added since (RG-04, capture-note design D21). It
   * may have taken a former write that still waits here, its answer lost or not come yet: it is told
   * both what that one started from and what it said, and finds which one it holds.
   */
  setUserNote(itemId: string, { text, from }: NoteChange, writtenMs: number): Promise<void> {
    return this.db.write(async (tx) => {
      const waiting = await tx.first<{ body: string }>(
        `SELECT body FROM writes
         WHERE item_id = ? AND kind = 'user_note' AND accepted_ms IS NULL`,
        [itemId],
      );
      const former = waiting === null ? null : (JSON.parse(waiting.body) as ItemPatch);
      const bases =
        former === null
          ? [trimmedText(from ?? '')]
          : [...(former.user_note_bases ?? []), former.user_note ?? null];
      const body: ItemPatch = { user_note: trimmedText(text), user_note_bases: basesOf(bases) };
      await replaceField(tx, itemId, 'user_note', body, writtenMs);
    });
  }

  /**
   * The main category (null: À trier) and the others, always both (secondary-categories design D7):
   * a former write may have reached the server without its answer, and this one replaces it.
   */
  setFiling(itemId: string, { main, others }: Filing, writtenMs: number): Promise<void> {
    return this.replace(
      itemId,
      'category',
      { category_id: main, secondary_category_ids: [...others] },
      writtenMs,
    );
  }

  setContentType(itemId: string, key: string, writtenMs: number): Promise<void> {
    return this.replace(itemId, 'content_type', { content_type: key }, writtenMs);
  }

  /** Names already normalised and checked by the caller (RG-58), five at most. */
  setTags(itemId: string, names: readonly string[], writtenMs: number): Promise<void> {
    return this.replace(itemId, 'tags', { tags: [...names] }, writtenMs);
  }

  /**
   * The title of the user, on one line, never blank (the caller sees to it); null puts Hippo's back
   * (RG-163, item-title design D2).
   */
  setTitle(itemId: string, title: string | null, writtenMs: number): Promise<void> {
    const body = { title: title === null ? null : cleanTitle(title) };
    return this.replace(itemId, 'title', body, writtenMs);
  }

  /**
   * One thing the user does to one passage of the fiche (RG-164), its words as the server keeps them:
   * trimmed, its quantity on one line, none when blank. Those of Hippo stay as he wrote them: they prove
   * the place.
   */
  setPassage(itemId: string, passage: Passage, writtenMs: number): Promise<void> {
    const text = passage.text === null ? null : trimSpaces(passage.text);
    const quantity = cleanTitle(passage.quantity ?? '') || null;
    const body = { passage: { ...passage, text, quantity } };
    return this.replacePassage(itemId, passage.id, body, writtenMs);
  }

  /** The record of this id removed, in place of the write of it that may still wait. */
  removePassage(itemId: string, passageId: string, writtenMs: number): Promise<void> {
    return this.replacePassage(itemId, passageId, { removed_passage: passageId }, writtenMs);
  }

  /** A row for each record, not one for the item: `part` is its id (fiche-passages design D8). */
  private replacePassage(
    itemId: string,
    passageId: string,
    body: ItemPatch,
    writtenMs: number,
  ): Promise<void> {
    return this.db.write(async (tx) => {
      await tx.run("DELETE FROM writes WHERE item_id = ? AND kind = 'passage' AND part = ?", [
        itemId,
        passageId,
      ]);
      await tx.run(
        "INSERT INTO writes (item_id, kind, part, body, written_ms) VALUES (?, 'passage', ?, ?, ?)",
        [itemId, passageId, JSON.stringify(body), writtenMs],
      );
    });
  }

  /**
   * A forced read status (RG-75): « Non lu » replaces every reading write of the item before
   * it; « Lu » is merged into its reading row, so that a position after it is sent with it.
   */
  forceReadStatus(itemId: string, status: ForcedReadStatus, writtenMs: number): Promise<void> {
    return this.db.write(async (tx) => {
      if (status === 'to_read') {
        await dropReading(tx, itemId);
        await insert(tx, itemId, 'unread', { read_status: 'to_read' }, null, writtenMs);
        return;
      }
      const current = await readingRow(tx, itemId);
      await tx.run("DELETE FROM writes WHERE item_id = ? AND kind = 'reading'", [itemId]);
      await insert(
        tx,
        itemId,
        'reading',
        { ...current?.body, read_status: 'read' },
        current?.analyzedAt ?? null,
        writtenMs,
      );
    });
  }

  /** A position, merged into the item's reading row with the fiche it was measured on. */
  recordPosition(
    itemId: string,
    position: number,
    analyzedAt: string,
    writtenMs: number,
  ): Promise<void> {
    return this.db.write(async (tx) => {
      const current = await readingRow(tx, itemId);
      await writePosition(tx, { itemId, position, analyzedAt, writtenMs, current });
    });
  }

  /**
   * A fiche to read is opened (RG-75): position 0, unless the queue already says that it is read or
   * how far it was read. The screen may not know it yet, when the fiche is opened again right after.
   */
  startReading(itemId: string, analyzedAt: string, writtenMs: number): Promise<void> {
    return this.db.write(async (tx) => {
      const current = await readingRow(tx, itemId);
      const isKnown =
        current?.body.read_status === 'read' ||
        (current?.body.read_progress !== undefined && current.analyzedAt === analyzedAt);
      if (!isKnown) {
        await writePosition(tx, { itemId, position: 0, analyzedAt, writtenMs, current });
      }
    });
  }

  /**
   * A place given back (« Annuler », fiche-read design D6): « Non lu » then the position, the only way
   * back to it for the server, in place of every reading write of the item, accepted or not. In one
   * transaction: between the two, the item would be to read.
   */
  restorePlace(itemId: string, place: KeptPlace, writtenMs: number): Promise<void> {
    return this.db.write(async (tx) => {
      await dropReading(tx, itemId);
      await insert(tx, itemId, 'unread', { read_status: 'to_read' }, null, writtenMs);
      const body = { read_progress: place.progress };
      await insert(tx, itemId, 'reading', body, place.analyzedAt, writtenMs);
    });
  }

  private replace(
    itemId: string,
    kind: WholeField,
    body: ItemPatch,
    writtenMs: number,
  ): Promise<void> {
    return this.db.write((tx) => replaceField(tx, itemId, kind, body, writtenMs));
  }

  /** Every row still in the queue, pending or accepted, in `seq` order. */
  async pending(): Promise<QueuedWrite[]> {
    const rows = await this.db.all<StoredRow>(`SELECT ${COLUMNS} FROM writes ORDER BY seq`);
    return rows.map(writeOf);
  }

  /** The rows of one item still in the queue, pending or accepted, in `seq` order. */
  pendingFor(itemId: string): Promise<QueuedWrite[]> {
    return rowsOf(this.db, itemId);
  }

  /**
   * The same, once every write asked before is made: what a sheet that changes the item starts from,
   * opened right after a gesture.
   */
  pendingAfterWrites(itemId: string): Promise<QueuedWrite[]> {
    return this.db.write((tx) => rowsOf(tx, itemId));
  }

  /** The rows of one item the server has not accepted yet. */
  async pendingCount(itemId: string): Promise<number> {
    const row = await this.db.first<{ n: number }>(
      'SELECT count(*) AS n FROM writes WHERE item_id = ? AND accepted_ms IS NULL',
      [itemId],
    );
    return row?.n ?? 0;
  }

  /**
   * The changes of one item the server has not accepted yet, its reading apart, once every write
   * asked before is made: what an analysis waits for (capture-note design D21).
   */
  changesToSend(itemId: string): Promise<number> {
    return this.db.write(async (tx) => {
      const row = await tx.first<{ n: number }>(
        `SELECT count(*) AS n FROM writes
         WHERE item_id = ? AND accepted_ms IS NULL AND kind NOT IN ('unread', 'reading')`,
        [itemId],
      );
      return row?.n ?? 0;
    });
  }

  /** The row `seq` was accepted at `acceptedMs`; nothing when it changed meanwhile. */
  accept(seq: number, acceptedMs: number): Promise<void> {
    return this.db.write((tx) =>
      tx.run('UPDATE writes SET accepted_ms = ? WHERE seq = ?', [acceptedMs, seq]),
    );
  }

  drop(seq: number): Promise<void> {
    return this.db.write((tx) => tx.run('DELETE FROM writes WHERE seq = ?', [seq]));
  }

  /**
   * Removes the position of the item's reading row, kept in its place with a forced Lu, deleted
   * when nothing remains (RG-62).
   */
  dropPositions(itemId: string): Promise<void> {
    return this.db.write(async (tx) => {
      const current = await readingRow(tx, itemId);
      if (current === null) {
        return;
      }
      const { read_progress: _, ...rest } = current.body;
      if (rest.read_status === undefined) {
        await tx.run('DELETE FROM writes WHERE seq = ?', [current.seq]);
      } else {
        await tx.run('UPDATE writes SET body = ?, analyzed_at = NULL WHERE seq = ?', [
          JSON.stringify(rest),
          current.seq,
        ]);
      }
    });
  }

  dropItem(itemId: string): Promise<void> {
    return this.db.write((tx) => tx.run('DELETE FROM writes WHERE item_id = ?', [itemId]));
  }

  /** Removes the rows accepted strictly before `beforeMs`; answers their items. */
  dropAccepted(beforeMs: number): Promise<string[]> {
    return this.db.write(async (tx) => {
      const rows = await tx.all<{ item_id: string }>(
        `SELECT item_id FROM writes WHERE accepted_ms IS NOT NULL AND accepted_ms < ?
         GROUP BY item_id ORDER BY min(seq)`,
        [beforeMs],
      );
      await tx.run('DELETE FROM writes WHERE accepted_ms IS NOT NULL AND accepted_ms < ?', [
        beforeMs,
      ]);
      return rows.map((row) => row.item_id);
    });
  }

  /** The items that have a row in the queue, by their first row. */
  async queuedItemIds(): Promise<string[]> {
    const rows = await this.db.all<{ item_id: string }>(
      'SELECT item_id FROM writes GROUP BY item_id ORDER BY min(seq)',
    );
    return rows.map((row) => row.item_id);
  }
}

/** Without its blank edges (RG-09); null when nothing is left. */
function trimmedText(text: string): string | null {
  const trimmed = text.trim();
  return trimmed === '' ? null : trimmed;
}

/** As many as the contract takes. */
const MAX_BASES = 20;

/** In characters, all together: over 1 MiB, the server refuses the whole write, and the note is lost. */
const MAX_BASES_LENGTH = 200_000;

/** Each note once, in their order: the first always, then the latest that fit both bounds. */
function basesOf(notes: (string | null)[]): (string | null)[] {
  const [first = null, ...others] = notes;
  // A note written again counts where it was last.
  const latest = new Set(others.reverse());
  latest.delete(first);
  const kept: (string | null)[] = [];
  let left = MAX_BASES_LENGTH - (first?.length ?? 0);
  for (const note of latest) {
    const length = note?.length ?? 0;
    if (kept.length < MAX_BASES - 1 && length <= left) {
      kept.push(note);
      left -= length;
    }
  }
  return [first, ...kept.reverse()];
}

/** A field written again: its row deleted and inserted at the end, pending. */
async function replaceField(
  tx: CacheExecutor,
  itemId: string,
  kind: WholeField,
  body: ItemPatch,
  writtenMs: number,
): Promise<void> {
  await tx.run('DELETE FROM writes WHERE item_id = ? AND kind = ?', [itemId, kind]);
  await insert(tx, itemId, kind, body, null, writtenMs);
}

async function rowsOf(db: CacheExecutor, itemId: string): Promise<QueuedWrite[]> {
  const rows = await db.all<StoredRow>(
    `SELECT ${COLUMNS} FROM writes WHERE item_id = ? ORDER BY seq`,
    [itemId],
  );
  return rows.map(writeOf);
}

async function insert(
  tx: CacheExecutor,
  itemId: string,
  kind: FieldKind | ReadingKind,
  body: ItemPatch | ReadingProgress,
  analyzedAt: string | null,
  writtenMs: number,
): Promise<void> {
  const values: SqlValue[] = [itemId, kind, JSON.stringify(body), analyzedAt, writtenMs];
  await tx.run(
    'INSERT INTO writes (item_id, kind, body, analyzed_at, written_ms) VALUES (?, ?, ?, ?, ?)',
    values,
  );
}

/** Removes every reading row of an item, accepted ones too. */
function dropReading(tx: CacheExecutor, itemId: string): Promise<void> {
  return tx.run("DELETE FROM writes WHERE item_id = ? AND kind IN ('unread', 'reading')", [itemId]);
}

async function readingRow(
  tx: CacheExecutor,
  itemId: string,
): Promise<{ seq: number; body: ReadingProgress; analyzedAt: string | null } | null> {
  const row = await tx.first<StoredRow>(
    `SELECT ${COLUMNS} FROM writes WHERE item_id = ? AND kind = 'reading'`,
    [itemId],
  );
  return row === null
    ? null
    : { seq: row.seq, body: JSON.parse(row.body) as ReadingProgress, analyzedAt: row.analyzed_at };
}

/** Replaces the reading row of an item, `current`, by the same with `position`, at the end. */
async function writePosition(
  tx: CacheExecutor,
  {
    itemId,
    position,
    analyzedAt,
    writtenMs,
    current,
  }: {
    itemId: string;
    position: number;
    analyzedAt: string;
    writtenMs: number;
    current: Awaited<ReturnType<typeof readingRow>>;
  },
): Promise<void> {
  await tx.run("DELETE FROM writes WHERE item_id = ? AND kind = 'reading'", [itemId]);
  const body = { ...current?.body, read_progress: position };
  await insert(tx, itemId, 'reading', body, analyzedAt, writtenMs);
}

/** A stored row as the app reads it; its body is the JSON the queue wrote. */
function writeOf(row: StoredRow): QueuedWrite {
  const base: Row = {
    seq: row.seq,
    itemId: row.item_id,
    analyzedAt: row.analyzed_at,
    writtenMs: row.written_ms,
    acceptedMs: row.accepted_ms,
  };
  if (FIELD_KINDS.includes(row.kind)) {
    return { ...base, kind: row.kind as FieldKind, body: JSON.parse(row.body) as ItemPatch };
  }
  if (READING_KINDS.includes(row.kind)) {
    return {
      ...base,
      kind: row.kind as ReadingKind,
      body: JSON.parse(row.body) as ReadingProgress,
    };
  }
  // The table's CHECK keeps any other kind out.
  throw new Error('A write of the queue has an unknown kind');
}
