// The version of the user in the search of the copy (RG-95, RG-97, RG-164, fiche-passages design D5, D8):
// on the real engine and node:sqlite, the items brought by fake pages of the sync.
import {
  anItem,
  aPassage,
  aWebSupplement,
  beforePassages,
  genericFiche,
  lastPage,
  middlePage,
  type Item,
} from '@/features/offline/__fixtures__/builders';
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
import { asVersion14 } from '@/features/offline/__fixtures__/olderCopy';
import type { CacheDb } from '@/features/offline/db/CacheDb';
import { createItemWrites } from '@/features/offline/itemWrites';
import { shownFiche } from '@/features/offline/passages';
import { getItem, listItems } from '@/features/offline/queries';
import { SCHEMA_VERSION, schemaVersion } from '@/features/offline/schema';

afterEach(tearDown);

const found = async (db: CacheDb, q: string) =>
  (await listItems(db, { q })).map(({ summary }) => summary.title);

const TITLE = 'Pain au levain';
const SUMMARY = { path: 'summary', text: 'Une farine de Zanzibar.' };
/** An item whose fiche alone holds `zanzibar`. */
const aBread = (overrides: Partial<Item> = {}) =>
  anItem({
    title: TITLE,
    analyzed_at: '2026-11-20T03:00:00Z',
    fiche: genericFiche(SUMMARY.text),
    ...overrides,
  });
/** The same without that word, that an annotation alone holds. */
const anAnnotatedBread = () => {
  const item = aBread({ fiche: genericFiche('Un pain sourdough.') });
  const hippo = { path: 'summary', text: 'Un pain sourdough.' };
  return { ...item, passages: [aPassage(item, hippo, 'De Zanzibar.', { change: 'annotated' })] };
};

describe('The copy searches the version of the user', () => {
  test('A passage written offline is found offline', async () => {
    const item = aBread();
    const h = await setUp();
    await syncLast(h, { items: [item, anItem({ title: 'Autre' })] }, 'T1');
    h.writes.networkOff = true;
    h.server.fallback = () => answers.noAnswer();
    expect(await found(h.db, 'zanzibar')).toEqual([TITLE]);
    const writes = createItemWrites(h.engine);

    const changed = aPassage(item, SUMMARY, 'Une farine au paprika.');
    await writes.setPassage(item.id, changed);

    expect(await found(h.db, 'paprika')).toEqual([TITLE]);
    expect(await found(h.db, 'zanzibar')).toEqual([]);
    await writes.removePassage(item.id, changed.id);
    expect(await found(h.db, 'paprika')).toEqual([]);
    expect(await found(h.db, 'zanzibar')).toEqual([TITLE]);
  });

  test('what is annotated, added and left without a place is searched, not what it is about', async () => {
    const item = aBread();
    const former = { analyzed_at: '2026-11-01T03:00:00Z' };
    const flour = { path: 'ingredients/0', text: 'quinoa', quantity: '3 wombats' };
    const passages = [
      aPassage(item, SUMMARY, 'Un safran.', { change: 'annotated' }),
      aPassage(item, SUMMARY, 'Un curcuma.', { change: 'added' }),
      aPassage(item, flour, 'cardamome', { ...former, quantity: '2 pincées' }),
      aPassage(item, flour, null, { ...former, change: 'removed' }),
    ];
    const h = await setUp();
    await syncLast(h, { items: [{ ...item, passages, web_supplement: aWebSupplement() }] }, 'T1');

    for (const word of ['zanzibar', 'safran', 'curcuma', 'cardamome', 'pincées', 'licence']) {
      expect(await found(h.db, word)).toEqual([TITLE]);
    }
    for (const word of ['quinoa', 'wombats']) {
      expect(await found(h.db, word)).toEqual([]);
    }
  });

  test('an item without fiche is searched by what its user wrote, as the server does', async () => {
    const item = anAnnotatedBread();
    const h = await setUp();
    await syncLast(h, { items: [{ ...item, fiche: undefined, analyzed_at: null }] }, 'T1');

    expect(await found(h.db, 'zanzibar')).toEqual([TITLE]);
    expect(await found(h.db, 'sourdough')).toEqual([]);
  });

  test('Passages stored by the former app are searched after its update', async () => {
    const folder = tempFolder();
    const former = await setUp(folder);
    const item = anAnnotatedBread();
    await syncLast(former, { items: [item, anItem({ title: 'Autre' })] }, 'T1');
    await asVersion14(former.db);
    expect(await schemaVersion(former.db)).toBe(14);
    expect(await found(former.db, 'zanzibar')).toEqual([]);
    expect(await found(former.db, 'sourdough')).toEqual([TITLE]);
    await closeApp(former);

    const h = await setUp(folder);

    expect(await schemaVersion(h.db)).toBe(SCHEMA_VERSION);
    expect(await found(h.db, 'zanzibar')).toEqual([TITLE]);
    expect(await found(h.db, 'sourdough')).toEqual([TITLE]);
    expect(await found(h.db, 'autre')).toEqual(['Autre']);
    expect(await getItem(h.db, item.id)).toEqual(item);
    expect(h.server.requests).toEqual([]);
    expect(await storedToken(h.db)).toBe('T1');
    await syncLast(h, {}, 'T2');
    expect(h.server.requests.map(({ syncToken }) => syncToken)).toEqual(['T1']);
  });

  test('An item of an older server has no passage', async () => {
    const folder = tempFolder();
    const former = await setUp(folder);
    const item = beforePassages(aBread());
    await syncLast(former, { items: [item] }, 'T1');
    await asVersion14(former.db);
    await closeApp(former);

    const h = await setUp(folder);

    const held = await getItem(h.db, item.id);
    expect(held).toEqual(item);
    expect(shownFiche(held!).fiche).toEqual(item.fiche);
    expect(await found(h.db, 'zanzibar')).toEqual([TITLE]);
  });
});

describe('The update of the copy keeps what was under way', () => {
  test('A full sync interrupted under version 14 goes on, its passages searched', async () => {
    const folder = tempFolder();
    const former = await setUp(folder);
    former.server.answer(
      answers.page(middlePage({ items: [anAnnotatedBread()] }, 'P1')),
      answers.noAnswer(),
    );
    await former.engine.sync();
    await asVersion14(former.db);
    await closeApp(former);

    const h = await setUp(folder);
    await syncPages(h, lastPage({ items: [anItem({ title: 'Autre' })] }, 'T1'));

    expect(h.server.requests.map(({ cursor }) => cursor)).toEqual(['P1']);
    expect(await found(h.db, 'zanzibar')).toEqual([TITLE]);
  });
});
