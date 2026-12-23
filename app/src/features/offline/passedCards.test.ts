// The cards passed of a review, kept by the copy (RG-148, review-deck design D4): on the real engine
// and node:sqlite, never sent nor synced.
import { anItem, lastPage, middlePage } from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import {
  closeApp,
  setUp,
  storedToken,
  syncLast,
  syncPages,
  tearDown,
  tempFolder,
} from '@/features/offline/__fixtures__/harness';
import { asVersion11 } from '@/features/offline/__fixtures__/olderCopy';
import type { CacheDb } from '@/features/offline/db/CacheDb';
import { listItems } from '@/features/offline/queries';
import { SCHEMA_VERSION, schemaVersion } from '@/features/offline/schema';

import {
  dropPassedCard,
  forgetPassedCards,
  keepPassedCard,
  takeUpPassedCards,
  type PassedCard,
} from './passedCards';

afterEach(tearDown);

const SINCE = '2026-12-04T07:12:00Z';
const GARDEN: PassedCard = { key: 'category:7', analyzedMs: null };
const HELM: PassedCard = { key: 'item:HELM', analyzedMs: 1000 };
const TATIN: PassedCard = { key: 'item:TATIN', analyzedMs: 1000 };
const ALL = [GARDEN, HELM, TATIN].map(({ key }) => key);

/** The cards passed, as a review holding them all takes them up. */
const takenUp = (db: CacheDb, lastReviewAt: string | null = SINCE, keys: string[] = ALL) =>
  takeUpPassedCards(db, { lastReviewAt, keys });

async function pass(db: CacheDb, cards: PassedCard[], lastReviewAt: string | null = SINCE) {
  for (const card of cards) {
    await keepPassedCard(db, card, lastReviewAt);
  }
}

describe('The cards passed since a last review', () => {
  test('are taken up in the order they were passed', async () => {
    const { db } = await setUp();
    expect(await takenUp(db)).toEqual([]);

    await pass(db, [HELM, GARDEN, TATIN]);

    expect(await takenUp(db)).toEqual([HELM, GARDEN, TATIN]);
  });

  test('a first review is a review as another', async () => {
    const { db } = await setUp();
    await pass(db, [HELM], null);

    expect(await takenUp(db, null)).toEqual([HELM]);
  });

  test('a card that comes back is dropped alone', async () => {
    const { db } = await setUp();
    await pass(db, [HELM, GARDEN, TATIN]);

    await dropPassedCard(db, GARDEN.key);

    expect(await takenUp(db)).toEqual([HELM, TATIN]);
  });

  test('a card passed again goes last, with the analysis it now shows', async () => {
    const { db } = await setUp();
    await pass(db, [HELM, TATIN]);

    await pass(db, [{ ...HELM, analyzedMs: 2000 }]);

    expect(await takenUp(db)).toEqual([TATIN, { ...HELM, analyzedMs: 2000 }]);
  });

  test('a completed review forgets them all', async () => {
    const { db } = await setUp();
    await pass(db, [HELM, GARDEN]);

    await forgetPassedCards(db);

    expect(await takenUp(db)).toEqual([]);
  });

  test.each([
    ['another last review', SINCE, '2026-12-05T07:12:00Z'],
    ['a review done since the first one', null, SINCE],
    ['a date written in another way', '2026-12-04T07:12:00.000Z', SINCE],
  ])('%s forgets them for good', async (_name, passedSince, now) => {
    const { db } = await setUp();
    await pass(db, [HELM], passedSince);

    expect(await takenUp(db, now)).toEqual([]);
    expect(await takenUp(db, passedSince)).toEqual([]);
  });

  test('what left the review is forgotten for good', async () => {
    const { db } = await setUp();
    await pass(db, [HELM, GARDEN, TATIN]);

    expect(await takenUp(db, SINCE, [GARDEN.key, TATIN.key, 'item:NEW'])).toEqual([GARDEN, TATIN]);
    expect(await takenUp(db)).toEqual([GARDEN, TATIN]);
  });
});

describe('The cards passed follow the copy, not its syncs', () => {
  test('A full sync keeps the cards passed', async () => {
    const h = await setUp();
    await syncLast(h, { items: [anItem({ title: 'Avant' })] }, 'T1');
    await pass(h.db, [HELM, GARDEN]);

    h.server.answer(
      answers.expired(),
      answers.page(middlePage({ items: [anItem({ title: 'Après' })] }, 'C1')),
      answers.page(lastPage({ items: [] }, 'T2')),
    );
    await h.engine.sync();

    expect((await listItems(h.db)).map(({ summary }) => summary.title)).toEqual(['Après']);
    expect(await takenUp(h.db)).toEqual([HELM, GARDEN]);
  });

  test('a copy opened again for the same server keeps them', async () => {
    const first = await setUp();
    await pass(first.db, [HELM]);
    await closeApp(first);

    const h = await setUp(first.folder);

    expect(await takenUp(h.db)).toEqual([HELM]);
  });

  // A first review has no date on either server, and « category:7 » exists on both.
  test('Another token loses the cards passed', async () => {
    const folder = tempFolder();
    const withA = await setUp(folder, 'token-a-0123456789abcdef0123456789');
    await syncLast(withA, { items: [anItem()], lastReviewAt: null }, 'T1');
    await pass(withA.db, [GARDEN], null);
    await closeApp(withA);

    const h = await setUp(folder, 'token-b-0123456789abcdef0123456789');

    expect(await takenUp(h.db, null)).toEqual([]);
  });

  test('A copy of version 11 is migrated without a full sync', async () => {
    const first = await setUp();
    await syncLast(first, { items: [anItem({ title: 'Gardé' })] }, 'T1');
    await asVersion11(first.db);
    await closeApp(first);

    const h = await setUp(first.folder);

    expect(await schemaVersion(h.db)).toBe(SCHEMA_VERSION);
    expect((await listItems(h.db)).map(({ summary }) => summary.title)).toEqual(['Gardé']);
    expect(await storedToken(h.db)).toBe('T1');
    await pass(h.db, [HELM]);
    expect(await takenUp(h.db)).toEqual([HELM]);
    await syncPages(h, lastPage({ items: [] }, 'T2'));
    expect(h.server.requests[0]?.syncToken).toBe('T1');
  });
});
