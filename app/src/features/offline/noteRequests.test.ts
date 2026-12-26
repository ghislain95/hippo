// The requests of a capture note in the copy (RG-95, RG-97, RG-158, capture-note design D15, D23): on
// the real engine and node:sqlite, the items brought by fake pages of the sync. Every name is invented.
import {
  aComparison,
  anAnswer,
  anItem,
  aSearch,
  aWebSupplement,
  beforeRequests,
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
import { asVersion13 } from '@/features/offline/__fixtures__/olderCopy';
import type { CacheDb } from '@/features/offline/db/CacheDb';
import { getFicheEntry, getItem, listItems } from '@/features/offline/queries';
import { SCHEMA_VERSION, schemaVersion } from '@/features/offline/schema';

afterEach(tearDown);

const found = async (db: CacheDb, q: string) =>
  (await listItems(db, { q })).map(({ summary }) => summary.title);

const OTHER = anItem({ title: 'Parlotte, dictée vocale' });

/** An item whose fiche holds `sourdough`, and whose requested search alone holds `zanzibar`. */
const anAskedItem = (overrides: Partial<Item> = {}) =>
  anItem({
    title: 'Pain au levain',
    fiche: genericFiche('Un pain sourdough'),
    requests: [
      aSearch({
        answer: anAnswer({
          asked: 'Quelle farine de quinoa ?',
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
      }),
      aComparison([
        { item_id: OTHER.id, rows: [{ aspect: 'Prix', here: 'kiwi', other: 'durian' }] },
      ]),
    ],
    ...overrides,
  });

describe('The copy holds and searches the requests of a note', () => {
  test('A word that only a requested search gave finds the item offline', async () => {
    const h = await setUp();
    const item = anAskedItem();
    await syncLast(h, { items: [item, OTHER] }, 'T1');

    expect(await found(h.db, 'zanzibar')).toEqual(['Pain au levain']);
    // Every sentence is, and the fiche still is.
    expect(await found(h.db, 'six mois')).toEqual(['Pain au levain']);
    expect(await found(h.db, 'sourdough')).toEqual(['Pain au levain']);
    expect(await getItem(h.db, item.id)).toEqual(item);

    await syncLast(h, { items: [{ ...item, requests: [] }] }, 'T2');

    expect(await found(h.db, 'zanzibar')).toEqual([]);
    expect(await found(h.db, 'sourdough')).toEqual(['Pain au levain']);
  });

  // As the server does: the sentences alone (capture-note design, « To confirm with Ghislain »).
  test.each([
    ['a question', 'quinoa'],
    ['a side of a comparison', 'durian'],
    ['the name of a site', 'quokka'],
    ['an address', 'wombat'],
  ])('%s is not searched', async (_what, word) => {
    const h = await setUp();
    await syncLast(h, { items: [anAskedItem(), OTHER] }, 'T1');

    expect(await found(h.db, word)).toEqual([]);
  });

  test('a supplement and a requested search are searched together', async () => {
    const h = await setUp();
    await syncLast(h, { items: [anAskedItem({ web_supplement: aWebSupplement() })] }, 'T1');

    expect(await found(h.db, 'licence')).toEqual(['Pain au levain']);
    expect(await found(h.db, 'zanzibar')).toEqual(['Pain au levain']);
  });

  // The NAS updates itself, the app does not.
  test('an answer stored by the former app is searched after its update, without a sync', async () => {
    const folder = tempFolder();
    const former = await setUp(folder);
    const item = anAskedItem({ web_supplement: aWebSupplement() });
    const olderItem = beforeRequests(anItem({ title: 'Autre' }));
    await syncLast(former, { items: [item, olderItem] }, 'T1');
    await asVersion13(former.db);
    expect(await schemaVersion(former.db)).toBe(13);
    expect(await found(former.db, 'zanzibar')).toEqual([]);
    expect(await found(former.db, 'licence')).toEqual(['Pain au levain']);
    await closeApp(former);

    const h = await setUp(folder);

    expect(await schemaVersion(h.db)).toBe(SCHEMA_VERSION);
    for (const word of ['zanzibar', 'licence', 'sourdough']) {
      expect(await found(h.db, word)).toEqual(['Pain au levain']);
    }
    expect(await found(h.db, 'autre')).toEqual(['Autre']);
    expect(await getItem(h.db, item.id)).toEqual(item);
    expect(h.server.requests).toEqual([]);
    expect(await storedToken(h.db)).toBe('T1');
  });
});

describe('The update of the copy keeps what was under way', () => {
  test('A full sync interrupted under version 13 goes on, its requests searched', async () => {
    const folder = tempFolder();
    const former = await setUp(folder);
    former.server.answer(
      answers.page(middlePage({ items: [anAskedItem()] }, 'P1')),
      answers.noAnswer(),
    );
    await former.engine.sync();
    await asVersion13(former.db);
    await closeApp(former);

    const h = await setUp(folder);
    await syncPages(h, lastPage({ items: [OTHER] }, 'T1'));

    expect(h.server.requests.map(({ cursor }) => cursor)).toEqual(['P1']);
    expect(await found(h.db, 'zanzibar')).toEqual(['Pain au levain']);
  });
});

describe('The fiche of an entry knows the titles of the fiches compared', () => {
  const linked = anItem({ title: 'Orane sur un NAS' });
  const related: Item['related'] = [
    { item_id: linked.id, relation: 'completed_by', adds: 'Donne la commande.' },
  ];

  test('those of the copy only, with those of its links', async () => {
    const h = await setUp();
    const rows = [{ aspect: 'Prix', here: '12 €', other: '' }];
    const item = anAskedItem({
      related,
      requests: [
        aComparison([
          { item_id: OTHER.id, rows },
          { item_id: '01JD9X0000000000000000GONE', rows },
        ]),
      ],
    });
    await syncLast(h, { items: [item, OTHER, linked] }, 'T1');

    expect((await getFicheEntry(h.db, [], item.id))?.otherTitles).toEqual({
      [OTHER.id]: 'Parlotte, dictée vocale',
      [linked.id]: 'Orane sur un NAS',
    });
  });

  test('an item of an older server has those of its links', async () => {
    const h = await setUp();
    const item = beforeRequests(anAskedItem({ related }));
    await syncLast(h, { items: [item, linked] }, 'T1');

    expect((await getFicheEntry(h.db, [], item.id))?.otherTitles).toEqual({
      [linked.id]: 'Orane sur un NAS',
    });
  });
});
