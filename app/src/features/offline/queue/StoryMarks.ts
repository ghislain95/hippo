import type { CacheDb, CacheExecutor } from '@/features/offline/db/CacheDb';

/** An event of an edition, as a mark names it (edition-redesign design D1). */
export type MarkedStory = { date: string; madeAt: string; storyId: number };

/** What a gesture changes of an event: only the fields given (design D4). */
export type StoryChange = { read?: boolean; dismissed?: boolean };

export type StoryField = keyof StoryChange;

/** A mark of one field of an event, as it waits or was accepted. */
export type QueuedStoryMark = MarkedStory & {
  field: StoryField;
  value: boolean;
  writtenMs: number;
  /** Null until the server accepted it. */
  acceptedMs: number | null;
};

type Row = {
  date: string;
  made_at: string;
  story_id: number;
  field: StoryField;
  value: number;
  written_ms: number;
  accepted_ms: number | null;
};

const FIELDS: readonly StoryField[] = ['read', 'dismissed'];

/**
 * The marks of the events of the editions (edition-redesign design D4, RG-123, RG-133): the sixth
 * table of the queue's file, one row per event and field. A new mark of a field replaces the one
 * there, accepted or not (RG-102: for one field, the last wins). A row stays after the server
 * accepted it, until a refresh of the editions that started later (`dropAccepted`): a list asked
 * before may not tell it yet.
 */
export class StoryMarks {
  private readonly db: CacheDb;

  constructor(db: CacheDb) {
    this.db = db;
  }

  /** Writes the fields of `change`, in one write. */
  mark(story: MarkedStory, change: StoryChange, writtenMs: number): Promise<void> {
    return this.db.write(async (tx) => {
      for (const field of FIELDS) {
        const value = change[field];
        if (value !== undefined) {
          await tx.run(
            `INSERT INTO story_marks (date, made_at, story_id, field, value, written_ms)
             VALUES (?, ?, ?, ?, ?, ?)
             ON CONFLICT (date, story_id, field) DO UPDATE SET made_at = excluded.made_at,
               value = excluded.value, written_ms = excluded.written_ms, accepted_ms = NULL`,
            [story.date, story.madeAt, story.storyId, field, value ? 1 : 0, writtenMs],
          );
        }
      }
    });
  }

  /** Every mark, accepted or not, in the order written. */
  async all(): Promise<QueuedStoryMark[]> {
    const rows = await this.db.all<Row>(
      `SELECT date, made_at, story_id, field, value, written_ms, accepted_ms FROM story_marks
       ORDER BY written_ms, date, story_id, field`,
    );
    return rows.map((row) => ({
      date: row.date,
      madeAt: row.made_at,
      storyId: row.story_id,
      field: row.field,
      value: row.value === 1,
      writtenMs: row.written_ms,
      acceptedMs: row.accepted_ms,
    }));
  }

  /** These marks, sent: a mark written again meanwhile is left waiting. */
  accept(marks: readonly QueuedStoryMark[], acceptedMs: number): Promise<void> {
    return this.db.write(async (tx) => {
      for (const mark of marks) {
        await tx.run(`UPDATE story_marks SET accepted_ms = ? ${SAME_MARK}`, [
          acceptedMs,
          ...keyOf(mark),
        ]);
      }
    });
  }

  /** These marks, refused: a mark written again meanwhile is left waiting. */
  drop(marks: readonly QueuedStoryMark[]): Promise<void> {
    return this.db.write(async (tx) => {
      for (const mark of marks) {
        await tx.run(`DELETE FROM story_marks ${SAME_MARK}`, keyOf(mark));
      }
    });
  }

  /**
   * « J'ai terminé » reads what was unread before it (design D5): the marks « unread » of the
   * edition of `date` leave, accepted or not, in the write of the queue that records the finish.
   */
  static dropUnread(tx: CacheExecutor, date: string): Promise<void> {
    return tx.run("DELETE FROM story_marks WHERE date = ? AND field = 'read' AND value = 0", [
      date,
    ]);
  }

  /** Drops the marks accepted strictly before `beforeMs`; true when there were any. */
  async dropAccepted(beforeMs: number): Promise<boolean> {
    const found = await this.db.first('SELECT 1 FROM story_marks WHERE accepted_ms < ? LIMIT 1', [
      beforeMs,
    ]);
    if (found === null) {
      return false;
    }
    await this.db.write((tx) =>
      tx.run('DELETE FROM story_marks WHERE accepted_ms < ?', [beforeMs]),
    );
    return true;
  }
}

const SAME_MARK =
  'WHERE date = ? AND story_id = ? AND field = ? AND made_at = ? AND value = ? AND written_ms = ?';

function keyOf(mark: QueuedStoryMark): (string | number)[] {
  return [mark.date, mark.storyId, mark.field, mark.madeAt, mark.value ? 1 : 0, mark.writtenMs];
}
