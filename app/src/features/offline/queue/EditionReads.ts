import type { CacheDb, CacheExecutor } from '@/features/offline/db/CacheDb';

/**
 * The editions finished by « J'ai terminé » (news-today design D5, RG-123): the third table of the
 * queue's file, one row a day. A row stays after the server accepted it, until a refresh of the
 * editions that started later (`dropAccepted`): a list asked before may still say « not read ».
 */
export class EditionReads {
  private readonly db: CacheDb;

  constructor(db: CacheDb) {
    this.db = db;
  }

  /**
   * The first time counts: a day already there is left as it is. `alongside` runs in the same write
   * of the queue, only when the day is recorded (edition-redesign design D5: the marks « unread » the
   * finish reads).
   */
  add(
    date: string,
    writtenMs: number,
    alongside: (tx: CacheExecutor) => Promise<void> = async () => undefined,
  ): Promise<void> {
    return this.db.write(async (tx) => {
      if ((await tx.first('SELECT 1 FROM edition_reads WHERE date = ?', [date])) !== null) {
        return;
      }
      await tx.run('INSERT INTO edition_reads (date, written_ms) VALUES (?, ?)', [date, writtenMs]);
      await alongside(tx);
    });
  }

  /** The days still in the queue, accepted or not: their edition is shown read. */
  async days(): Promise<ReadonlySet<string>> {
    const rows = await this.db.all<{ date: string }>('SELECT date FROM edition_reads');
    return new Set(rows.map((row) => row.date));
  }

  /** The days to send, in the order they were finished. */
  async pending(): Promise<string[]> {
    const rows = await this.db.all<{ date: string }>(
      'SELECT date FROM edition_reads WHERE accepted_ms IS NULL ORDER BY written_ms, date',
    );
    return rows.map((row) => row.date);
  }

  accept(date: string, acceptedMs: number): Promise<void> {
    return this.db.write((tx) =>
      tx.run('UPDATE edition_reads SET accepted_ms = ? WHERE date = ?', [acceptedMs, date]),
    );
  }

  drop(date: string): Promise<void> {
    return this.db.write((tx) => tx.run('DELETE FROM edition_reads WHERE date = ?', [date]));
  }

  /** The days still in the queue but those accepted strictly before `beforeMs`. */
  async daysAfter(beforeMs: number): Promise<ReadonlySet<string>> {
    const rows = await this.db.all<{ date: string }>(
      'SELECT date FROM edition_reads WHERE accepted_ms IS NULL OR accepted_ms >= ?',
      [beforeMs],
    );
    return new Set(rows.map((row) => row.date));
  }

  /** Drops the days accepted strictly before `beforeMs`. */
  dropAccepted(beforeMs: number): Promise<void> {
    return this.db.write((tx) =>
      tx.run('DELETE FROM edition_reads WHERE accepted_ms < ?', [beforeMs]),
    );
  }
}
