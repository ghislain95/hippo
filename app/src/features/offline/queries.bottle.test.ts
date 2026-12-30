// The bottle of a Sunday in Aujourd'hui (RG-167, sea-fantasies design D1), on a real copy filled by the
// sync: which day is the one of an item, and which item a Sunday gives back.
import { anItem, type Item } from '@/features/offline/__fixtures__/builders';
import {
  closeApp,
  openTestCopy,
  setUp,
  syncLast,
  tearDown,
  tempFolder,
  type Harness,
} from '@/features/offline/__fixtures__/harness';
import type { CacheDb } from '@/features/offline/db/CacheDb';
import { createItemWrites } from '@/features/offline/itemWrites';
import { bottleItem } from '@/features/offline/queries';
import { phoneInTokyo } from '@/testing/phoneInUtc';

afterEach(tearDown);

const at = (date: string) => Date.parse(date);
/** A Wednesday, 08:00 in Paris, where the tests run. */
const MORNING = at('2026-12-16T08:00:00+01:00');
const ANALYSED = '2026-07-01T03:00:00Z';

/** 08:00 of the day `days` days after the one of `from`, whatever the length of those between. */
const dayAfter = (days: number, from = MORNING) => {
  const day = new Date(from);
  return new Date(day.getFullYear(), day.getMonth(), day.getDate() + days, 8).getTime();
};

/** An item read to its end `days` days before `MORNING`. */
const readAgo = (days: number, overrides: Partial<Item> = {}): Item => {
  const date = new Date(dayAfter(-days)).toISOString();
  return anItem({
    created_at: '2026-07-01T00:00:00Z',
    analyzed_at: ANALYSED,
    read_status: 'read',
    read_progress: 1,
    read_at: date,
    read_progress_at: date,
    ...overrides,
  });
};
/** Sixty are enough for each of the eight Sundays to have its own. */
const many = (count: number, days: number) => Array.from({ length: count }, () => readAgo(days));

async function copyWith(items: Item[], h?: Harness): Promise<Harness> {
  const filled = h ?? (await setUp());
  await syncLast(filled, { items }, 'T1');
  return filled;
}

const bottleAt = async (db: CacheDb, now: number, shown: string | null = null) =>
  (await bottleItem(db, { now, shown }))?.entry.summary.id ?? null;

/** The days of the bottles, of `count` days from the one of `from`, each with its item. */
async function bottles(db: CacheDb, count: number, from = MORNING): Promise<[number, string][]> {
  const found: [number, string][] = [];
  for (let days = 0; days < count; days += 1) {
    const id = await bottleAt(db, dayAfter(days, from));
    if (id !== null) {
      found.push([days, id]);
    }
  }
  return found;
}
const weekday = (days: number, from = MORNING) => new Date(dayAfter(days, from)).getDay();

/** An item read 40 days ago whose Sunday is still to come: it has one chance in eight that it is not. */
async function waiting(): Promise<{ h: Harness; item: Item; sunday: number }> {
  const h = await setUp();
  for (;;) {
    const item = readAgo(40);
    await syncLast(h, { items: [item] }, item.id);
    const [bottle] = await bottles(h.db, 84);
    if (bottle !== undefined) {
      return { h, item, sunday: dayAfter(bottle[0]) };
    }
    await syncLast(h, { deletedItems: [item.id] }, `${item.id}-`);
  }
}

describe('A Sunday may bring a bottle', () => {
  test('A bottle comes on the Sunday of an item only', async () => {
    const { h, item } = await waiting();

    const found = await bottles(h.db, 84);

    expect(found).toEqual([[expect.any(Number), item.id]]);
    expect(weekday(found[0]![0])).toBe(0);
  });

  test('What was read lately, or never, is in no bottle', async () => {
    const lately = readAgo(20);
    const h = await copyWith([
      lately,
      anItem({ created_at: new Date(dayAfter(-100)).toISOString() }),
      readAgo(40, { status: 'failed', content_ok: null }),
    ]);

    // Its 30 days are over in eleven days: the Sunday before is too soon.
    expect(await bottles(h.db, 11)).toEqual([]);
    expect((await bottles(h.db, 100)).map(([, id]) => id)).toEqual([lately.id]);
  });

  test('Read again, an item waits for another Sunday', async () => {
    const { h, item, sunday } = await waiting();
    expect(await bottleAt(h.db, sunday)).toBe(item.id);

    // It waits in the queue: the server knows nothing of it.
    h.writes.networkOff = true;
    h.clock.ms = sunday;
    await createItemWrites(h.engine).recordPosition(item.id, 0.3, ANALYSED, { notify: true });

    for (const week of [0, 1, 2, 3, 4]) {
      expect(await bottleAt(h.db, dayAfter(7 * week, sunday))).toBeNull();
    }
    // Its new one comes, among the eight that follow.
    expect((await bottles(h.db, 100, sunday)).map(([, id]) => id)).toEqual([item.id]);
  });

  test('What is to be resumed is not in the bottle too', async () => {
    const h = await copyWith(many(60, 31));
    const [[days, id]] = (await bottles(h.db, 70)) as [[number, string]];

    const other = await bottleAt(h.db, dayAfter(days), id);

    expect(other).not.toBeNull();
    expect(other).not.toBe(id);
  });

  test('each reading has one Sunday, among the eight that follow its 30 days', async () => {
    const h = await setUp();
    const weeks = new Set<number>();
    for (const [n, item] of many(40, 30).entries()) {
      await syncLast(h, { items: [item] }, `A${n}`);
      const found = await bottles(h.db, 70);
      expect(found).toHaveLength(1);
      const [days] = found[0]!;
      expect(weekday(days)).toBe(0);
      // Thursday is the first day that is more than 30 days away; then comes Sunday the 20th.
      expect(days).toBeGreaterThanOrEqual(4);
      expect(days).toBeLessThanOrEqual(4 + 7 * 7);
      weeks.add((days - 4) / 7);
      await syncLast(h, { deletedItems: [item.id] }, `B${n}`);
    }
    expect([...weeks].toSorted()).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });

  test('the Sunday right after the 30 days is one of them, the 30th day is not', async () => {
    // Sunday 20 December is 31 days after 19 November, and 30 after the 20th.
    const sunday = at('2026-12-20T08:00:00+01:00');
    const readOn = (date: string) =>
      Array.from({ length: 40 }, () => readAgo(0, { read_progress_at: date }));
    const [over, not] = [
      await copyWith(readOn('2026-11-19T23:59:59+01:00')),
      await copyWith(readOn('2026-11-20T00:00:00+01:00')),
    ];

    expect(await bottleAt(over.db, sunday)).not.toBeNull();
    expect(await bottleAt(not.db, sunday)).toBeNull();
  });

  test('the same item all day and on every iPhone; those left out never come back', async () => {
    const items = many(60, 31);
    const first = await copyWith(items);
    const found = await bottles(first.db, 70);
    expect(found).toHaveLength(8);
    expect(new Set(found.map(([, id]) => id)).size).toBe(8);

    // After a restart, then on another iPhone, which received the same items in another order.
    await closeApp(first);
    const again = await openTestCopy(first.folder);
    const second = await copyWith(items.toReversed());
    const [days, id] = found[2]!;
    for (const db of [again, second.db]) {
      for (const hours of [-8, -1, 5, 15.99]) {
        expect(await bottleAt(db, dayAfter(days) + hours * 3_600_000)).toBe(id);
      }
    }

    // The bottle was ignored: none of the Sundays that follow brings it back.
    expect(found.slice(3).map(([, other]) => other)).not.toContain(id);
  });

  test('the days are those of the phone, through a Sunday of 25 hours and one of 23', async () => {
    for (const [read, sunday, before, after] of [
      ['2026-09-01T09:00:00+02:00', '2026-10-25', '+02:00', '+01:00'],
      ['2027-02-02T09:00:00+01:00', '2027-03-28', '+01:00', '+02:00'],
    ] as const) {
      const h = await copyWith(
        Array.from({ length: 60 }, () => readAgo(0, { read_progress_at: read })),
      );
      const midnight = at(`${sunday}T00:00:00${before}`);
      const last = at(`${sunday}T23:59:59${after}`);
      const id = await bottleAt(h.db, midnight);
      expect(id).not.toBeNull();
      for (const now of [midnight + 3 * 3_600_000, last]) {
        expect(await bottleAt(h.db, now)).toBe(id);
      }
      expect(await bottleAt(h.db, midnight - 1_000)).toBeNull();
      expect(await bottleAt(h.db, last + 1_000)).toBeNull();
      // Every Sunday around it has its own, the clocks changed or not.
      const from = dayAfter(-21, midnight);
      const found = await bottles(h.db, 42, from);
      expect(found.map(([days]) => days)).toEqual([0, 7, 14, 21, 28, 35]);
    }
  });

  test('a Sunday is the one of the phone, in Tokyo too', async () => {
    const h = await copyWith(many(60, 31));
    // 16:30 on Saturday in Paris is 00:30 on Sunday in Tokyo; 16:30 on Sunday, Monday there.
    const [saturday, sunday] = ['2027-01-09', '2027-01-10'].map((day) =>
      at(`${day}T16:30:00+01:00`),
    ) as [number, number];
    expect(await bottleAt(h.db, saturday)).toBeNull();
    expect(await bottleAt(h.db, sunday)).not.toBeNull();

    // In part only (`queries.forgotten.test.ts`): which one is drawn is not the point here.
    const back = phoneInTokyo();
    try {
      expect(await bottleAt(h.db, saturday)).not.toBeNull();
      expect(await bottleAt(h.db, sunday)).toBeNull();
    } finally {
      back();
    }
  });

  test('« Lu » is what the user calls so: opened too, private too, but not one without a date', async () => {
    const opened = readAgo(31, { read_status: 'in_progress', read_progress: 0.4 });
    const secret = readAgo(31, { is_private: true });
    for (const item of [opened, secret]) {
      const h = await copyWith([item]);
      expect((await bottles(h.db, 70)).map(([, id]) => id)).toEqual([item.id]);
    }

    const h = await copyWith([
      readAgo(31, { read_progress_at: null }),
      readAgo(31, { read_progress_at: 'hier' }),
    ]);
    expect(await bottles(h.db, 70)).toEqual([]);
  });

  test('one marked to read, or deleted, leaves its bottle to another of that Sunday', async () => {
    const h = await copyWith(many(60, 31));
    const writes = createItemWrites(h.engine);
    h.writes.networkOff = true;
    const sunday = at('2027-01-10T08:00:00+01:00');
    h.clock.ms = sunday;
    const first = (await bottleAt(h.db, sunday))!;
    await writes.forceReadStatus(first, 'to_read');
    const second = (await bottleAt(h.db, sunday))!;
    await writes.forgetItem(second);
    const third = await bottleAt(h.db, sunday);

    expect(new Set([first, second, third]).size).toBe(3);
    expect(third).not.toBeNull();
  });

  test('the items of another user are in no bottle', async () => {
    const first = await copyWith(many(60, 31), await setUp(tempFolder()));
    expect(await bottles(first.db, 70)).toHaveLength(8);
    await closeApp(first);

    const other = await openTestCopy(first.folder, 'token-b-0123456789abcdef0123456789');

    expect(await bottles(other, 70)).toEqual([]);
  });

  test('nothing is read of the copy but on a Sunday, and then one item whole', async () => {
    const h = await copyWith(many(60, 31));
    const reads: { sql: string; rows: number }[] = [];
    const db: CacheDb = {
      ...h.db,
      all: async <T>(sql: string, params: Parameters<CacheDb['all']>[1] = []) => {
        const rows = await h.db.all<T>(sql, params);
        reads.push({ sql, rows: rows.length });
        return rows;
      },
    };
    for (const day of ['04', '05', '06', '07', '08', '09']) {
      expect(await bottleAt(db, at(`2027-01-${day}T12:00:00+01:00`))).toBeNull();
    }
    expect(reads).toEqual([]);

    expect(await bottleAt(db, at('2027-01-10T12:00:00+01:00'))).not.toBeNull();
    expect(reads.filter(({ sql }) => /\bFROM items\b/.test(sql)).map(({ rows }) => rows)).toEqual([
      60, 1,
    ]);
  });
});
