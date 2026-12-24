// The web supplement in the search of the copy (RG-95, RG-143, web-supplement design D11): on the
// real engine and node:sqlite, the items brought by fake pages of the sync. Every name is invented.
import {
  anItem,
  aWebSupplement,
  beforeWebSupplements,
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
import { asVersion12 } from '@/features/offline/__fixtures__/olderCopy';
import type { CacheDb } from '@/features/offline/db/CacheDb';
import { createItemWrites } from '@/features/offline/itemWrites';
import { getItem, listItems } from '@/features/offline/queries';
import { SCHEMA_VERSION, schemaVersion } from '@/features/offline/schema';

afterEach(tearDown);

const found = async (db: CacheDb, q: string) =>
  (await listItems(db, { q })).map(({ summary }) => summary.title);

/** An item whose fiche holds `sourdough`, and whose supplement alone holds `zanzibar`. */
const aCompletedItem = (overrides: Partial<Item> = {}) =>
  anItem({
    title: 'Pain au levain',
    fiche: genericFiche('Un pain sourdough'),
    web_supplement: aWebSupplement({
      sentences: [
        {
          text: 'La farine vient de Zanzibar.',
          sources: [{ site: 'quokka.example', url: 'https://quokka.example/wombat' }],
        },
        {
          text: 'Elle se garde six mois.',
          sources: [{ site: 'tyl.example', url: 'https://tyl.example/farine' }],
        },
      ],
    }),
    ...overrides,
  });

describe('The copy searches the supplement', () => {
  test('A word that only the web gave finds the item offline', async () => {
    const h = await setUp();
    await syncLast(h, { items: [aCompletedItem(), anItem({ title: 'Autre' })] }, 'T1');

    expect(await found(h.db, 'zanzibar')).toEqual(['Pain au levain']);
    // Every sentence is, and the fiche still is.
    expect(await found(h.db, 'six mois')).toEqual(['Pain au levain']);
    expect(await found(h.db, 'sourdough')).toEqual(['Pain au levain']);
    // The last word of the fiche and the first one of the web stay two words.
    expect(await found(h.db, 'sourdoughla')).toEqual([]);
  });

  test('A supplement removed is no longer found', async () => {
    const h = await setUp();
    const item = aCompletedItem();
    await syncLast(h, { items: [item] }, 'T1');

    await syncLast(h, { items: [{ ...item, web_supplement: null }] }, 'T2');

    expect(await found(h.db, 'zanzibar')).toEqual([]);
    expect(await found(h.db, 'sourdough')).toEqual(['Pain au levain']);
  });

  test('A supplement stored by the former app is searched after its update', async () => {
    const folder = tempFolder();
    const former = await setUp(folder);
    const item = aCompletedItem();
    await syncLast(former, { items: [item, anItem({ title: 'Autre' })] }, 'T1');
    await asVersion12(former.db);
    expect(await schemaVersion(former.db)).toBe(12);
    expect(await found(former.db, 'zanzibar')).toEqual([]);
    await closeApp(former);

    const h = await setUp(folder);

    expect(await schemaVersion(h.db)).toBe(SCHEMA_VERSION);
    expect(await found(h.db, 'zanzibar')).toEqual(['Pain au levain']);
    expect(await found(h.db, 'sourdough')).toEqual(['Pain au levain']);
    expect(await found(h.db, 'autre')).toEqual(['Autre']);
    expect(await getItem(h.db, item.id)).toEqual(item);
    expect(h.server.requests).toEqual([]);
    expect(await storedToken(h.db)).toBe('T1');
    await syncLast(h, {}, 'T2');
    expect(h.server.requests.map(({ syncToken }) => syncToken)).toEqual(['T1']);
  });

  test('An item of an older server is searched as before', async () => {
    const folder = tempFolder();
    const former = await setUp(folder);
    await syncLast(former, { items: [beforeWebSupplements(aCompletedItem())] }, 'T1');
    expect(await found(former.db, 'sourdough')).toEqual(['Pain au levain']);
    await asVersion12(former.db);
    await closeApp(former);

    const h = await setUp(folder);

    expect(await found(h.db, 'sourdough')).toEqual(['Pain au levain']);
    expect(await found(h.db, 'zanzibar')).toEqual([]);
    expect(await storedToken(h.db)).toBe('T1');
  });

  test('neither the name of a site nor an address is searched', async () => {
    const h = await setUp();
    await syncLast(h, { items: [aCompletedItem()] }, 'T1');

    expect(await found(h.db, 'quokka')).toEqual([]);
    expect(await found(h.db, 'wombat')).toEqual([]);
  });

  test('an item without fiche is searched by its supplement, as the server does', async () => {
    const h = await setUp();
    await syncLast(h, { items: [aCompletedItem({ fiche: undefined })] }, 'T1');

    expect(await found(h.db, 'zanzibar')).toEqual(['Pain au levain']);
  });
});

describe('The update of the copy keeps what waits', () => {
  test('a write that waits is still sent, still shown and still searched after the update', async () => {
    const folder = tempFolder();
    const former = await setUp(folder);
    const item = aCompletedItem();
    await syncLast(former, { items: [item] }, 'T1');
    former.writes.networkOff = true;
    await createItemWrites(former.engine).setAnnotations(item.id, 'Demander à Ondine.');
    await former.engine.idle();
    await asVersion12(former.db);
    await closeApp(former);

    const h = await setUp(folder);

    expect(await h.queue.pendingFor(item.id)).toHaveLength(1);
    for (const word of ['ondine', 'zanzibar', 'sourdough']) {
      expect(await found(h.db, word)).toEqual(['Pain au levain']);
    }
    h.writes.networkOff = false;
    await syncLast(h, {}, 'T2');
    await h.engine.idle();
    expect(h.writes.requests.map(({ body }) => body)).toEqual([
      { annotations: 'Demander à Ondine.' },
    ]);
  });

  test('A full sync interrupted under version 12 goes on, its supplements searched', async () => {
    const folder = tempFolder();
    const former = await setUp(folder);
    former.server.answer(
      answers.page(middlePage({ items: [aCompletedItem()] }, 'P1')),
      answers.noAnswer(),
    );
    await former.engine.sync();
    await asVersion12(former.db);
    await closeApp(former);

    const h = await setUp(folder);
    await syncPages(h, lastPage({ items: [anItem({ title: 'Autre' })] }, 'T1'));

    expect(h.server.requests.map(({ cursor }) => cursor)).toEqual(['P1']);
    expect(await found(h.db, 'zanzibar')).toEqual(['Pain au levain']);
  });
});
