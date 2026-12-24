// The item that comes back up in Aujourd'hui (RG-151, today-scene design D8), on a real copy filled
// by the sync: which items may, and which one of them does.
import {
  anItem,
  genericFiche,
  lastPage,
  middlePage,
  type Item,
} from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import {
  closeApp,
  openTestCopy,
  setUp,
  syncLast,
  syncPages,
  tearDown,
  tempFolder,
  type Harness,
} from '@/features/offline/__fixtures__/harness';
import type { CacheDb, SqlParams } from '@/features/offline/db/CacheDb';
import { createItemWrites } from '@/features/offline/itemWrites';
import { forgottenItem, listItems } from '@/features/offline/queries';
import { phoneInTokyo } from '@/testing/phoneInUtc';

afterEach(tearDown);

const at = (date: string) => Date.parse(date);
/** 08:00 in Paris, where the tests run. */
const MORNING = at('2026-12-16T08:00:00+01:00');
const DAY_MS = 86_400_000;

/** An item captured `days` days before `MORNING`, to the minute. */
const captured = (days: number, overrides: Partial<Item> = {}): Item =>
  anItem({ created_at: new Date(MORNING - days * DAY_MS).toISOString(), ...overrides });

const recent = (count = 5) => Array.from({ length: count }, (_, n) => captured(n + 1));
/** When their fiches were written: a position is kept with the fiche it was read on. */
const ANALYSED = '2026-11-02T03:00:00Z';
const old = (count: number) =>
  Array.from({ length: count }, (_, n) => captured(40 + n, { analyzed_at: ANALYSED }));

async function copyWith(items: Item[], h?: Harness): Promise<Harness> {
  const filled = h ?? (await setUp());
  await syncLast(filled, { items }, 'T1');
  return filled;
}

/** The item drawn at `now`, as Aujourd'hui asks for it: what « À lire » shows is told. */
async function drawnAt(db: CacheDb, now = MORNING): Promise<string | null> {
  const reading = await listItems(db, { readStatus: 'to_read', hasFiche: true, limit: 5 });
  const entry = await forgottenItem(db, {
    now,
    shown: reading.map(({ summary }) => summary.id),
  });
  return entry?.summary.id ?? null;
}

describe('An item forgotten comes back up', () => {
  test('The same item stays all day', async () => {
    const items = [...recent(), ...old(20)];
    const first = await copyWith(items);

    const morning = await drawnAt(first.db);
    expect(items.slice(5).map(({ id }) => id)).toContain(morning);
    for (const hour of ['00:00:00', '13:00:00', '22:00:00', '23:59:59']) {
      expect(await drawnAt(first.db, at(`2026-12-16T${hour}+01:00`))).toBe(morning);
    }

    // After a restart, then on another iPhone, which received the same items in another order.
    await closeApp(first);
    const again = await openTestCopy(first.folder);
    expect(await drawnAt(again, at('2026-12-16T22:00:00+01:00'))).toBe(morning);
    const second = await copyWith(items.toReversed());
    expect(await drawnAt(second.db)).toBe(morning);
  });

  test('The item shown stays while others come and go', async () => {
    const items = old(20);
    const h = await copyWith([...recent(), ...items]);
    const shown = await drawnAt(h.db);
    // From both ends of the list, down to the last one.
    const others = items.map(({ id }) => id).filter((id) => id !== shown);
    const leaving = others.map((_, n) => others.at(n % 2 === 0 ? n / 2 : -(n + 1) / 2)!);
    expect(new Set(leaving).size).toBe(19);

    for (const [n, id] of leaving.entries()) {
      await syncLast(h, { deletedItems: [id] }, `L${n}`);
      expect(await drawnAt(h.db)).toBe(shown);
    }

    // One that comes takes its place, or changes nothing: it never calls a third one.
    let current = shown;
    for (const [n, item] of old(20).entries()) {
      await syncLast(h, { items: [item] }, `C${n}`);
      const drawn = await drawnAt(h.db);
      expect([current, item.id]).toContain(drawn);
      current = drawn;
    }
  });

  test('Another day draws again', async () => {
    const items = [...recent(), ...old(20)];
    const h = await copyWith(items);
    const drawnOn = async (days: number) => {
      const drawn = [];
      for (let day = 0; day < days; day += 1) {
        drawn.push(await drawnAt(h.db, MORNING + day * DAY_MS));
      }
      return drawn;
    };

    expect(new Set(await drawnOn(10)).size).toBeGreaterThan(1);
    // None is left out for good, and none comes back all the time.
    const year = await drawnOn(365);
    const times = items.slice(5).map(({ id }) => year.filter((drawn) => drawn === id).length);
    expect(Math.min(...times)).toBeGreaterThan(5);
    expect(Math.max(...times)).toBeLessThan(40);
  });

  test('What À lire shows does not come back up', async () => {
    const h = await copyWith(old(3));

    expect(await drawnAt(h.db)).toBeNull();

    // Nor a sixth one that « À lire » does not show, without it.
    const six = await copyWith(old(6));
    const sixth = (await listItems(six.db)).at(-1)?.summary.id;
    expect(await drawnAt(six.db)).toBe(sixth);
  });

  test('Neither recent, pending nor read items come back up', async () => {
    const h = await copyWith([
      ...recent(),
      captured(30),
      captured(40, { status: 'queued', content_ok: null }),
      captured(41, { read_status: 'read' }),
      captured(42, { read_status: 'in_progress', read_progress: 0.4 }),
    ]);

    expect(await drawnAt(h.db)).toBeNull();
  });

  test('An item becomes old enough at midnight', async () => {
    // In the middle of a day, it could take the place of the item of the morning.
    const early = captured(0, { created_at: '2026-11-16T00:00:00+01:00' });
    const late = captured(0, { created_at: '2026-11-16T23:59:59+01:00' });
    for (const item of [early, late]) {
      const h = await copyWith([...recent(), item]);

      expect(await drawnAt(h.db, at('2026-12-16T23:59:59+01:00'))).toBeNull();
      expect(await drawnAt(h.db, at('2026-12-17T00:00:00+01:00'))).toBe(item.id);
    }
  });

  test('the 30 days are counted through a change of clocks, on the days of the phone', async () => {
    // 25 October 2026 lasts 25 hours.
    const item = captured(0, { created_at: '2026-10-10T00:30:00+02:00' });
    const h = await copyWith([
      ...['01', '02', '03', '04', '05'].map((day) =>
        anItem({ created_at: `2026-11-${day}T09:00:00+01:00` }),
      ),
      item,
    ]);
    expect(await drawnAt(h.db, at('2026-11-09T23:30:00+01:00'))).toBeNull();
    expect(await drawnAt(h.db, at('2026-11-10T00:10:00+01:00'))).toBe(item.id);

    // In Tokyo, it is captured on the 10th at 07:30, and the 10th of November starts at 16:00. In part
    // only: `phoneInTokyo` moves what a date says of its day, not where the midnight of a day is, still
    // the one of Paris here. It proves that the day is the one of the phone; the item is far enough
    // from both midnights for the answer to be the same.
    const back = phoneInTokyo();
    try {
      expect(await drawnAt(h.db, at('2026-11-09T15:59:00+01:00'))).toBeNull();
      expect(await drawnAt(h.db, at('2026-11-09T16:00:00+01:00'))).toBe(item.id);
    } finally {
      back();
    }
  });

  test('one read, opened or deleted gives its place, without the network too', async () => {
    const h = await copyWith([...recent(), ...old(4)]);
    const writes = createItemWrites(h.engine);
    h.writes.networkOff = true;
    const drawn: string[] = [];
    const next = async () => {
      const id = await drawnAt(h.db);
      expect(id).not.toBeNull();
      expect(drawn).not.toContain(id);
      drawn.push(id!);
      return id!;
    };

    // The first three wait in the queue: the server knows nothing of them.
    await writes.forceReadStatus(await next(), 'read');
    await writes.startReading(await next(), ANALYSED);
    await writes.forgetItem(await next());
    await syncLast(h, { deletedItems: [await next()] }, 'T2');

    expect(await drawnAt(h.db)).toBeNull();
  });

  test('one that waits for a new analysis keeps its fiche, and may come back up', async () => {
    const again = captured(40, { status: 'queued', content_ok: true });
    const h = await copyWith([...recent(), again]);

    expect(await drawnAt(h.db)).toBe(again.id);
  });

  test('the items of another user never come back up', async () => {
    const folder = tempFolder();
    const first = await copyWith([...recent(), ...old(3)], await setUp(folder));
    expect(await drawnAt(first.db)).not.toBeNull();
    await closeApp(first);

    const other = await openTestCopy(folder, 'token-b-0123456789abcdef0123456789');

    expect(await drawnAt(other)).toBeNull();
  });
});

describe('The draw reads little', () => {
  const COUNT = 2_000;

  /** A library of 2,000 items to read with a fiche, all but five of them old enough. */
  async function library(): Promise<Harness> {
    const h = await setUp();
    const items = [
      ...recent(),
      ...Array.from({ length: COUNT - 5 }, (_, n) =>
        captured(31 + (n % 700), { fiche: genericFiche(`Résumé fictif ${n}, en quelques mots.`) }),
      ),
    ];
    const pages = Array.from({ length: 10 }, (_, p) => items.slice(p * 200, (p + 1) * 200));
    await syncPages(
      h,
      ...pages.map((page, p) =>
        p === pages.length - 1
          ? lastPage({ items: page }, 'T1')
          : middlePage({ items: page }, `C${p + 1}`),
      ),
    );
    h.server.fallback = answers.never;
    return h;
  }

  /** `db`, and every statement it is asked for, with how many rows it answered. */
  function watched(db: CacheDb) {
    const reads: { sql: string; params: SqlParams; rows: unknown[] }[] = [];
    const seen: CacheDb = {
      ...db,
      all: async <T>(sql: string, params: SqlParams = []) => {
        const rows = await db.all<T>(sql, params);
        reads.push({ sql, params, rows });
        return rows;
      },
      first: async <T>(sql: string, params: SqlParams = []) => {
        const row = await db.first<T>(sql, params);
        reads.push({ sql, params, rows: row === null ? [] : [row] });
        return row;
      },
    };
    return { db: seen, reads };
  }

  test('2 000 items: one read of identifiers by index, then one item, quickly', async () => {
    const h = await library();
    const { db, reads } = watched(h.db);

    const started = performance.now();
    const drawn = await forgottenItem(db, { now: MORNING, shown: [] });
    const ms = performance.now() - started;

    expect(drawn).not.toBeNull();
    const ofItems = reads.filter(({ sql }) => /\bFROM items\b/.test(sql));
    expect(ofItems.map(({ rows }) => rows.length)).toEqual([COUNT - 5, 1]);
    expect(Object.keys(ofItems[0]!.rows[0] as object)).toEqual(['id']);

    const plan = await h.db.all<{ detail: string }>(
      `EXPLAIN QUERY PLAN ${ofItems[0]!.sql}`,
      ofItems[0]!.params,
    );
    // By its date, and neither the whole table nor a sort.
    expect(plan.map(({ detail }) => detail)).toEqual([
      'SEARCH items USING INDEX items_created (created_ms<?)',
    ]);
    // A generous bound, against a regression of an order of magnitude, not a benchmark.
    expect(ms).toBeLessThan(500);
  }, 60_000);
});
