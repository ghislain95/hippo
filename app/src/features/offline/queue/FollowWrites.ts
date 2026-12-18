import type { components } from '@/api/schema.gen';
import type { CacheDb } from '@/features/offline/db/CacheDb';

type NewFollow = components['schemas']['NewFollow'];
type FollowChange = components['schemas']['FollowChange'];

/** A gesture on a followed event, as it waits or was accepted (news-follow design D13). */
export type QueuedFollowWrite = {
  seq: number;
  followId: string;
  writtenMs: number;
  /** Null until the server accepted it. */
  acceptedMs: number | null;
} & (
  | { kind: 'follow'; body: NewFollow }
  | { kind: 'stop'; body: FollowChange }
  | { kind: 'resume'; body: FollowChange }
);

type Row = {
  seq: number;
  follow_id: string;
  kind: QueuedFollowWrite['kind'];
  body: string;
  written_ms: number;
  accepted_ms: number | null;
};

/**
 * The gestures on the followed events (news-follow design D13): the fifth table of the queue's
 * file, one row a gesture, never merged: a creation, a stop and a taking up again are sent in the
 * order made. A row stays after the server accepted it, until a refresh of the follows that started
 * later (`dropAccepted`): a list asked before may not hold it yet.
 */
export class FollowWrites {
  private readonly db: CacheDb;

  constructor(db: CacheDb) {
    this.db = db;
  }

  /** « Suivre »: a creation under the identifier the app chose. */
  follow(body: NewFollow, writtenMs: number): Promise<void> {
    return this.insert(body.id, 'follow', body, writtenMs);
  }

  /** « Ne plus suivre », or a taking up again. */
  change(followId: string, stopped: boolean, writtenMs: number): Promise<void> {
    return this.insert(followId, stopped ? 'stop' : 'resume', { stopped }, writtenMs);
  }

  /** Every gesture, accepted or not, in the order made. */
  async all(): Promise<QueuedFollowWrite[]> {
    const rows = await this.db.all<Row>(
      'SELECT seq, follow_id, kind, body, written_ms, accepted_ms FROM follow_writes ORDER BY seq',
    );
    return rows.map(
      (row) =>
        ({
          seq: row.seq,
          followId: row.follow_id,
          kind: row.kind,
          body: JSON.parse(row.body) as unknown,
          writtenMs: row.written_ms,
          acceptedMs: row.accepted_ms,
        }) as QueuedFollowWrite,
    );
  }

  accept(seq: number, acceptedMs: number): Promise<void> {
    return this.db.write((tx) =>
      tx.run('UPDATE follow_writes SET accepted_ms = ? WHERE seq = ?', [acceptedMs, seq]),
    );
  }

  /**
   * A creation the server answered with another followed event of the same event (D4): the row
   * takes its identifier, accepted, and the gestures waiting under the app's are dropped.
   */
  replace(seq: number, followId: string, acceptedMs: number): Promise<void> {
    return this.db.write(async (tx) => {
      const row = await tx.first<{ follow_id: string; body: string }>(
        'SELECT follow_id, body FROM follow_writes WHERE seq = ?',
        [seq],
      );
      if (row === null) {
        return;
      }
      const body = { ...(JSON.parse(row.body) as NewFollow), id: followId };
      await tx.run('DELETE FROM follow_writes WHERE follow_id = ? AND seq <> ?', [
        row.follow_id,
        seq,
      ]);
      await tx.run(
        'UPDATE follow_writes SET follow_id = ?, body = ?, accepted_ms = ? WHERE seq = ?',
        [followId, JSON.stringify(body), acceptedMs, seq],
      );
    });
  }

  drop(seq: number): Promise<void> {
    return this.db.write((tx) => tx.run('DELETE FROM follow_writes WHERE seq = ?', [seq]));
  }

  /** Every gesture on this followed event: its creation was refused. */
  dropFollow(followId: string): Promise<void> {
    return this.db.write((tx) =>
      tx.run('DELETE FROM follow_writes WHERE follow_id = ?', [followId]),
    );
  }

  /** Drops the gestures accepted strictly before `beforeMs`; true when there were any. */
  async dropAccepted(beforeMs: number): Promise<boolean> {
    const found = await this.db.first(
      'SELECT seq FROM follow_writes WHERE accepted_ms < ? LIMIT 1',
      [beforeMs],
    );
    if (found === null) {
      return false;
    }
    await this.db.write((tx) =>
      tx.run('DELETE FROM follow_writes WHERE accepted_ms < ?', [beforeMs]),
    );
    return true;
  }

  private insert(
    followId: string,
    kind: QueuedFollowWrite['kind'],
    body: NewFollow | FollowChange,
    writtenMs: number,
  ): Promise<void> {
    return this.db.write((tx) =>
      tx.run('INSERT INTO follow_writes (follow_id, kind, body, written_ms) VALUES (?, ?, ?, ?)', [
        followId,
        kind,
        JSON.stringify(body),
        writtenMs,
      ]),
    );
  }
}
