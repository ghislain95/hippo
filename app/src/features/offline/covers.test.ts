// The cover of an item in the copy (RG-147, item-covers design D9): on the real engine and
// node:sqlite, the covers brought by fake pages of the sync.
import {
  aCover,
  anItem,
  beforeCovers,
  lastPage,
  middlePage,
} from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import {
  closeApp,
  setUp,
  syncLast,
  syncPages,
  tearDown,
  tempFolder,
} from '@/features/offline/__fixtures__/harness';
import { asVersion9 } from '@/features/offline/__fixtures__/olderCopy';
import type { CacheDb } from '@/features/offline/db/CacheDb';
import { listItems } from '@/features/offline/queries';
import { SCHEMA_VERSION, schemaVersion } from '@/features/offline/schema';
import { readSyncState } from '@/features/offline/sync';

afterEach(tearDown);

/** The cover each item of the list has, by title. */
async function listedCovers(db: CacheDb): Promise<Record<string, unknown>> {
  return Object.fromEntries(
    (await listItems(db)).map(({ summary }) => [summary.title, summary.cover]),
  );
}

test('the list of the copy carries the cover a sync brought', async () => {
  const h = await setUp();
  const link = anItem({ title: 'Lien' });
  await syncLast(h, { items: [link, anItem({ title: 'Note', kind: 'note', url: null })] }, 'T1');
  expect(await listedCovers(h.db)).toEqual({ Lien: null, Note: null });

  await syncLast(h, { items: [{ ...link, cover: aCover('C1') }] }, 'T2');

  expect(await listedCovers(h.db)).toEqual({ Lien: aCover('C1'), Note: null });
});

describe('A copy filled by an older app gains the covers it received', () => {
  test('The lists of an older copy show the covers it received', async () => {
    const covered = () => anItem({ title: 'Couverte', cover: aCover('C1') });
    const synced = await setUp(tempFolder());
    const items = [
      covered(),
      anItem({ title: 'Nue' }),
      beforeCovers(anItem({ title: 'Ancienne' })),
    ];
    await syncLast(synced, { items }, 'T1');
    await asVersion9(synced.db);
    expect(await listedCovers(synced.db)).toStrictEqual({
      Couverte: undefined,
      Nue: undefined,
      Ancienne: undefined,
    });
    await closeApp(synced);
    // Another copy, whose first full sync was cut after its first page.
    const cut = await setUp(tempFolder());
    cut.server.answer(answers.page(middlePage({ items: [covered()] }, 'P1')), answers.noAnswer());
    await cut.engine.sync();
    await asVersion9(cut.db);
    await closeApp(cut);

    const h = await setUp(synced.folder);
    expect(await schemaVersion(h.db)).toBe(SCHEMA_VERSION);
    expect(await listedCovers(h.db)).toStrictEqual({
      Couverte: aCover('C1'),
      Nue: undefined,
      Ancienne: undefined,
    });
    // No sync was asked for it, and the next one is incremental.
    expect(h.server.requests).toEqual([]);
    expect((await readSyncState(h.db)).syncToken).toBe('T1');

    const resumed = await setUp(cut.folder);
    await syncPages(resumed, lastPage({ items: [anItem({ title: 'Nue' })] }, 'T1'));
    expect(resumed.server.requests.map(({ cursor }) => cursor)).toEqual(['P1']);
    expect(await listedCovers(resumed.db)).toEqual({ Couverte: aCover('C1'), Nue: null });
  });
});
