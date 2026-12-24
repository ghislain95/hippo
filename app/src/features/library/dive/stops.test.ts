// The stops of « Plonger » and their draw (RG-152, dive design D1), on a real copy filled by the sync.
// Dates without an offset are those of the phone: the suite holds in any time zone (JEST_TZ, testing.md).
import { NO_FILTER } from '@/features/library/filters';
import { itemFiltersOf } from '@/features/library/scope';
import { anItem, type Item } from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import {
  closeApp,
  openTestCopy,
  setUp,
  syncLast,
  tearDown,
  type Harness,
} from '@/features/offline/__fixtures__/harness';
import type { CacheDb } from '@/features/offline/db/CacheDb';
import { createItemWrites } from '@/features/offline/itemWrites';
import { countItems, datedItems, listItems } from '@/features/offline/queries';

import { stopsOf, type DiveStop } from './stops';

afterEach(tearDown);

const at = (date: string) => Date.parse(date);
const DAY_MS = 86_400_000;
const WEDNESDAY = at('2026-12-16T10:00:00');
/** When their fiches were written: a position is kept with the fiche it was read on. */
const ANALYSED = '2026-12-02T03:00:00Z';
const PENDING = { status: 'queued', content_ok: null } as const;

const captured = (date: string, overrides: Partial<Item> = {}): Item =>
  anItem({ created_at: new Date(date).toISOString(), analyzed_at: ANALYSED, ...overrides });

async function copyWith(items: Item[]): Promise<Harness> {
  const h = await setUp();
  await syncLast(h, { items }, 'T1');
  return h;
}

/** The stops « Plonger » has at `now`, read from the copy as the screen does. */
const stopsAt = async (db: CacheDb, now = WEDNESDAY): Promise<DiveStop[]> =>
  stopsOf(await datedItems(db), now);

/** What the only stop of the copy shows. */
async function shownAt(db: CacheDb, now?: number): Promise<string[]> {
  const stops = await stopsAt(db, now);
  expect(stops).toHaveLength(1);
  return stops[0]!.shown;
}

/** 34 items of October 2025, the newest first, of every reading status, some of them private. */
const october = () =>
  Array.from({ length: 34 }, (_, n) =>
    captured(new Date(at('2025-10-31T09:00:00') - n * 20 * 3_600_000).toISOString(), {
      read_status: (['to_read', 'read', 'in_progress'] as const)[n % 3],
      is_private: n % 5 === 0,
    }),
  );

describe('Plonger goes down through time by stops', () => {
  test('The stops follow the calendar', async () => {
    const pinned = captured('2026-10-02T10:00:00', { is_pinned: true });
    const [monday, sunday, november, lastYear] = [
      captured('2026-12-14T00:00:00'),
      captured('2026-12-13T23:59:59'),
      captured('2026-11-30T10:00:00'),
      captured('2025-12-24T10:00:00'),
    ];
    const h = await copyWith([lastYear, pinned, sunday, november, monday]);
    h.server.fallback = answers.never;

    const stops = await stopsAt(h.db);

    expect(stops.map(({ title, count, shown }) => [title, count, shown])).toEqual([
      ['Cette semaine', 1, [monday.id]],
      ['Plus tôt en décembre', 1, [sunday.id]],
      ['Novembre', 1, [november.id]],
      ['Octobre', 1, [pinned.id]],
      ['Décembre 2025', 1, [lastYear.id]],
    ]);
    expect(stops.map(({ monthsAgo }) => monthsAgo)).toEqual([0, 0, 1, 2, 12]);
    expect(new Set(stops.map(({ key }) => key)).size).toBe(5);
  });

  test('a week that started in the month before is of the current one', async () => {
    const h = await copyWith([captured('2026-11-30T10:00:00'), captured('2026-11-29T10:00:00')]);

    const stops = await stopsAt(h.db, at('2026-12-03T10:00:00'));

    expect(stops.map(({ title, monthsAgo }) => [title, monthsAgo])).toEqual([
      ['Cette semaine', 0],
      ['Novembre', 1],
    ]);
  });

  test('A stop counts what has no fiche', async () => {
    const written = [
      captured('2026-11-20T10:00:00'),
      captured('2026-11-10T10:00:00', { is_private: true }),
    ];
    const h = await copyWith([
      ...written,
      captured('2026-11-25T10:00:00', PENDING),
      captured('2026-11-05T10:00:00', { status: 'failed', content_ok: null }),
      captured('2026-10-05T10:00:00', PENDING),
    ]);

    const stops = await stopsAt(h.db);

    expect(stops.map(({ title, count, shown }) => [title, count, shown])).toEqual([
      ['Novembre', 4, written.map(({ id }) => id)],
    ]);
  });

  test('a copy without any fiche, or any item, has no stop', async () => {
    const h = await setUp();
    expect(await stopsAt(h.db)).toEqual([]);

    await syncLast(h, { items: [captured('2026-12-15T10:00:00', PENDING)] }, 'T1');
    expect(await stopsAt(h.db)).toEqual([]);
  });
});

describe('A stop shows three of its items, drawn for the day', () => {
  test('The same three stay all day', async () => {
    const items = october();
    const first = await copyWith(items);

    const morning = await shownAt(first.db, at('2026-12-16T08:00:00'));
    expect(morning).toHaveLength(3);
    // Newest first, as the builder made them.
    expect(items.map(({ id }) => id).filter((id) => morning.includes(id))).toEqual(morning);

    // After a restart, then on another iPhone, which received the same items in another order.
    await closeApp(first);
    const again = await openTestCopy(first.folder);
    expect(await shownAt(again, at('2026-12-16T22:00:00'))).toEqual(morning);
    const second = await copyWith(items.toReversed());
    expect(await shownAt(second.db, at('2026-12-16T23:59:59'))).toEqual(morning);
    expect(await shownAt(second.db, at('2026-12-16T00:00:00'))).toEqual(morning);
  });

  test('Another day draws again', async () => {
    const items = october();
    const h = await copyWith(items);
    const shownOn = async (days: number) => {
      const shown: string[] = [];
      for (let day = 0; day < days; day += 1) {
        shown.push(...(await shownAt(h.db, WEDNESDAY + day * DAY_MS)));
      }
      return shown;
    };

    expect(new Set(await shownOn(10)).size).toBeGreaterThan(3);
    // Over a year, 32 times each on average: none is left out, none is always there.
    const year = await shownOn(365);
    const times = items.map(({ id }) => year.filter((shown) => shown === id).length);
    expect(Math.min(...times)).toBeGreaterThan(12);
    expect(Math.max(...times)).toBeLessThan(60);
  });

  test('An item deleted gives its place to one other', async () => {
    const items = october().slice(0, 5);
    const shown = await shownAt((await copyWith(items)).db);
    expect(shown).toHaveLength(3);
    const waiting = items.map(({ id }) => id).filter((id) => !shown.includes(id));

    for (const deleted of shown) {
      const h = await copyWith(items);
      await syncLast(h, { deletedItems: [deleted] }, 'T2');

      const after = await shownAt(h.db);
      const kept = shown.filter((id) => id !== deleted);
      expect(after).toHaveLength(3);
      expect(after.filter((id) => shown.includes(id))).toEqual(kept);
      expect(waiting).toContain(after.find((id) => !kept.includes(id)));
    }
  });

  test('one that gets its fiche takes the place of one at most', async () => {
    const items = october();
    const h = await copyWith(items);
    let shown = await shownAt(h.db);
    let taken = 0;

    for (let n = 0; n < 12; n += 1) {
      const late = captured(`2025-10-${10 + n}T12:00:00+02:00`, PENDING);
      await syncLast(h, { items: [late] }, `P${n}`);
      expect(await shownAt(h.db)).toEqual(shown);

      await syncLast(h, { items: [{ ...late, status: 'analyzed', content_ok: true }] }, `F${n}`);
      const after = await shownAt(h.db);
      const news = after.filter((id) => !shown.includes(id));
      expect([[], [late.id]]).toContainEqual(news);
      taken += news.length;
      shown = after;
    }
    // Both happened.
    expect(taken).toBeGreaterThan(0);
    expect(taken).toBeLessThan(12);
  });

  test('opened, read, pinned or filed elsewhere, an item keeps its place', async () => {
    const h = await copyWith(october().map((item) => ({ ...item, read_status: 'to_read' })));
    const shown = await shownAt(h.db);
    const writes = createItemWrites(h.engine);
    h.writes.networkOff = true;
    const [first, second, third] = shown as [string, string, string];

    await writes.startReading(first, ANALYSED);
    await writes.forceReadStatus(second, 'read');
    await writes.setPinned(third, true);
    await writes.setFiling(first, { main: null, others: [] });

    expect(await shownAt(h.db)).toEqual(shown);
    const statuses = (await listItems(h.db)).filter(({ summary }) => shown.includes(summary.id));
    expect(new Set(statuses.map(({ summary }) => summary.read_status)).size).toBe(3);
  });
});

describe('« Tout voir » opens the whole period', () => {
  test('A period ends where the week starts', async () => {
    const h = await copyWith([
      ...[3, 9, 17, 24].map((day) =>
        captured(new Date(2026, 10, day, 12).toISOString(), { is_pinned: day === 9 }),
      ),
      captured('2026-11-29T23:59:59.999'),
      captured('2026-11-30T00:00:00'),
    ]);

    const stops = await stopsAt(h.db, at('2026-12-03T10:00:00'));

    expect(stops.map(({ title, count }) => [title, count])).toEqual([
      ['Cette semaine', 1],
      ['Novembre', 5],
    ]);
  });

  test.each([
    ['in the middle of a month', '2026-12-16T10:00:00'],
    ['in a week over two months', '2026-12-03T10:00:00'],
    ['in a week over two years', '2027-01-01T00:00:00'],
    ['on the first of a month, a Monday', '2026-06-01T00:00:00'],
    ['on the day the clocks go forward', '2026-03-29T03:30:00'],
    ['on the day the clocks go back', '2026-10-25T02:30:00'],
    ['on the day they go back in New York, the first of a month', '2026-11-01T01:30:00'],
    ['on the day they go forward in Auckland', '2026-09-27T03:30:00'],
  ])('%s, a stop counts what its list holds, and each item is in one', async (_, date) => {
    const now = at(date);
    // Every six days for fourteen months, the first and the last instant of the months around, and
    // one dated in the future by the clock of another iPhone. One in seven is pinned.
    const dates = [
      now + 40 * DAY_MS,
      now,
      ...Array.from({ length: 70 }, (_unused, n) => now - n * 6 * DAY_MS),
      ...Array.from({ length: 14 }, (_unused, n) => {
        const month = new Date(now);
        return new Date(month.getFullYear(), month.getMonth() - n, 1).getTime();
      }).flatMap((start) => [start - 1, start]),
    ];
    const items = dates.map((ms, n) =>
      captured(new Date(ms).toISOString(), { is_pinned: n % 7 === 0 }),
    );
    const h = await copyWith(items);

    const stops = await stopsAt(h.db, now);

    const held: string[] = [];
    for (const { title, period, count, shown } of stops) {
      const asked = itemFiltersOf({ kind: 'period', title, ...period }, null, NO_FILTER);
      const list = (await listItems(h.db, { ...asked, limit: 200 })).map(({ summary }) => summary);
      expect([title, list.length]).toEqual([title, count]);
      expect([title, await countItems(h.db, asked)]).toEqual([title, count]);
      expect(list.map(({ id }) => id)).toEqual(expect.arrayContaining(shown));
      held.push(...list.map(({ id }) => id));
    }
    expect(held.toSorted()).toEqual(items.map(({ id }) => id).toSorted());
  });
});
