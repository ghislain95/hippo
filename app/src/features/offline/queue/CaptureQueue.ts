import type { CaptureFields } from '@/api/upload';
import type { CacheDb, CacheExecutor } from '@/features/offline/db/CacheDb';
import type { ImageFormat, TextCaptureBody } from '@/features/offline/captures';
import { ulid } from '@/features/offline/queue/ulid';

/** A capture's content, as it is sent: its id is in its body. */
export type NewCapture = { clientId: string } & (
  | { kind: 'link' | 'note'; body: TextCaptureBody }
  | { kind: 'image'; body: CaptureFields; format: ImageFormat; size: number }
);

/** What is kept of the moment of a capture. */
export type CaptureMoment = {
  capturedMs: number;
  /**
   * The newest creation date, the server's, of the copy's items at the capture; null for an empty
   * copy. An item not newer was there before the capture (app-capture design D5).
   */
  knownMs: number | null;
};

/** A capture of the queue. */
export type QueuedCapture = NewCapture &
  CaptureMoment & {
    seq: number;
    /** A sending has started, whatever became of it (app-capture design D5). */
    attempted: boolean;
    /** When the server accepted it; null until then. */
    acceptedMs: number | null;
    /** The item the server answered; null until then, or when its answer held none. */
    itemId: string | null;
    refusal: { status: number; detail: string | null } | null;
  };

type StoredRow = {
  seq: number;
  client_id: string;
  kind: string;
  body: string;
  image: string | null;
  size: number | null;
  captured_ms: number;
  attempted: number;
  accepted_ms: number | null;
  item_id: string | null;
  known_ms: number | null;
  refused_status: number | null;
  refused_detail: string | null;
};

/**
 * The captures to send (app-capture design D1): the second table of the queue's file, beside the
 * writes of `WriteQueue` and on the same chain of writes. A capture never changes once queued:
 * only what became of it does. It stays until the sync that brings its item (`dropAccepted`), or,
 * refused, until the user removes it (RG-06).
 */
export class CaptureQueue {
  private readonly db: CacheDb;

  constructor(db: CacheDb) {
    this.db = db;
  }

  /** A new capture id at `nowMs`, its randomness from SQLite (design D2). */
  async newId(nowMs: number): Promise<string> {
    const row = await this.db.first<{ random: string }>('SELECT hex(randomblob(10)) AS random');
    return ulid(nowMs, row?.random ?? '');
  }

  add(capture: NewCapture, { capturedMs, knownMs }: CaptureMoment): Promise<void> {
    const image = capture.kind === 'image' ? capture : null;
    return this.db.write((tx) =>
      tx.run(
        `INSERT INTO captures (client_id, kind, body, image, size, captured_ms, known_ms)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          capture.clientId,
          capture.kind,
          JSON.stringify(capture.body),
          image?.format ?? null,
          image?.size ?? null,
          capturedMs,
          knownMs,
        ],
      ),
    );
  }

  /** Every capture, whatever its state, in the order they were made. */
  async all(): Promise<QueuedCapture[]> {
    const rows = await this.db.all<StoredRow>('SELECT * FROM captures ORDER BY seq');
    return rows.map(captureOf);
  }

  /** The first capture after `seq` neither accepted nor refused; null when none is left. */
  async next(seq: number): Promise<QueuedCapture | null> {
    const row = await this.db.first<StoredRow>(
      `SELECT * FROM captures WHERE seq > ? AND accepted_ms IS NULL AND refused_status IS NULL
       ORDER BY seq LIMIT 1`,
      [seq],
    );
    return row === null ? null : captureOf(row);
  }

  /**
   * Records that a sending starts, before its request leaves (design D5): `first` says that none
   * had before. Null when the capture was removed meanwhile: nothing must then be sent (D9).
   */
  begin(seq: number): Promise<{ first: boolean } | null> {
    return this.db.write(async (tx) => {
      const row = await tx.first<{ attempted: number }>(
        'SELECT attempted FROM captures WHERE seq = ?',
        [seq],
      );
      if (row === null) {
        return null;
      }
      await tx.run('UPDATE captures SET attempted = 1 WHERE seq = ?', [seq]);
      return { first: row.attempted === 0 };
    });
  }

  accept(seq: number, acceptedMs: number, itemId: string | null): Promise<void> {
    return this.db.write((tx) =>
      tx.run('UPDATE captures SET accepted_ms = ?, item_id = ? WHERE seq = ?', [
        acceptedMs,
        itemId,
        seq,
      ]),
    );
  }

  refuse(seq: number, status: number, detail: string | null): Promise<void> {
    return this.db.write((tx) =>
      tx.run('UPDATE captures SET refused_status = ?, refused_detail = ? WHERE seq = ?', [
        status,
        detail,
        seq,
      ]),
    );
  }

  /**
   * Removes a capture for good, and answers it; null when it is accepted, gone, or being sent.
   * `isSending` is asked inside the write, so that a sending cannot start in between (design D9).
   */
  remove(clientId: string, isSending: () => boolean): Promise<QueuedCapture | null> {
    return this.db.write(async (tx) => {
      const row = await tx.first<StoredRow>(
        'SELECT * FROM captures WHERE client_id = ? AND accepted_ms IS NULL',
        [clientId],
      );
      if (row === null || isSending()) {
        return null;
      }
      await deleteRow(tx, row.seq);
      return captureOf(row);
    });
  }

  /** Drops a capture whose image is lost; false when it was already gone. */
  drop(seq: number): Promise<boolean> {
    return this.db.write(async (tx) => {
      const row = await tx.first('SELECT seq FROM captures WHERE seq = ?', [seq]);
      await deleteRow(tx, seq);
      return row !== null;
    });
  }

  /** Drops the captures accepted strictly before `beforeMs`; answers whether there were any. */
  dropAccepted(beforeMs: number): Promise<boolean> {
    return this.db.write(async (tx) => {
      const row = await tx.first('SELECT seq FROM captures WHERE accepted_ms < ?', [beforeMs]);
      await tx.run('DELETE FROM captures WHERE accepted_ms < ?', [beforeMs]);
      return row !== null;
    });
  }
}

function deleteRow(tx: CacheExecutor, seq: number): Promise<void> {
  return tx.run('DELETE FROM captures WHERE seq = ?', [seq]);
}

/** A stored row as the app reads it; its body is the JSON the queue wrote. */
function captureOf(row: StoredRow): QueuedCapture {
  const base = {
    seq: row.seq,
    clientId: row.client_id,
    capturedMs: row.captured_ms,
    knownMs: row.known_ms,
    attempted: row.attempted === 1,
    acceptedMs: row.accepted_ms,
    itemId: row.item_id,
    refusal:
      row.refused_status === null
        ? null
        : { status: row.refused_status, detail: row.refused_detail },
  };
  // The table's CHECKs keep any other kind or format out, and an image without its size.
  if (row.kind === 'image') {
    return {
      ...base,
      kind: 'image',
      body: JSON.parse(row.body) as CaptureFields,
      format: row.image as ImageFormat,
      size: row.size ?? 0,
    };
  }
  return {
    ...base,
    kind: row.kind as 'link' | 'note',
    body: JSON.parse(row.body) as TextCaptureBody,
  };
}
