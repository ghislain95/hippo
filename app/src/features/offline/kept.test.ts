// What the copy and the queue know of the pages of an edition (news-keep design D6, D7), on the
// real engine and node:sqlite. Fictitious media only.
import { writeAnswers } from '@/testing/fakeWrites';

import { anEdition, anEditionStory, anItem, aPassage, type Item } from './__fixtures__/builders';
import { closeApp, setUp, syncLast, tearDown, type Harness } from './__fixtures__/harness';
import { createItemWrites } from './itemWrites';
import { isUndoable, keepArticle, keptPageOf, keptPages, type KeptPage } from './kept';
import type { Stores } from './sync';

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

const URL_A = 'https://octet.example.com/a';

/** A copy holding `items`, without network. */
async function phone(...items: Item[]): Promise<Harness> {
  const h = await setUp();
  await syncLast(h, { items }, 'T1');
  h.writes.networkOff = true;
  return h;
}

const pagesOf = async (h: Harness, ...urls: string[]) =>
  keptPages((await h.engine.stores()) as Stores, urls, h.engine.isSending);

/** An item kept from an edition, waiting for the night. */
const aKeptItem = (overrides: Partial<Item> = {}) =>
  anItem({ source: 'rss', url: URL_A, status: 'queued', content_ok: null, ...overrides });

const undoable = async (h: Harness) => (await pagesOf(h, URL_A))[0]?.item?.undoable;

describe('The pages of an edition found in the copy', () => {
  test('a page is found by its normalised URL, given back under the one asked', async () => {
    const item = anItem({ url: `${URL_A}/?utm_source=x#top`, source: 'share' });
    const h = await phone(item, anItem(), anItem({ kind: 'note', url: null }));

    expect(await pagesOf(h, 'https://Octet.example.com/a', 'https://octet.example.com/b')).toEqual([
      {
        url: 'https://Octet.example.com/a',
        item: expect.objectContaining({ itemId: item.id, fromEdition: false }),
        capture: null,
      },
    ]);
  });

  test('a capture is found while it waits, and gives way to nothing once removed', async () => {
    const h = await phone();
    await keepArticle(h.engine, URL_A);
    await h.engine.idle();

    const [page] = await pagesOf(h, `${URL_A}#top`);
    expect(page).toMatchObject({ item: null, capture: { state: 'waiting' } });
    await h.engine.removeCapture(page?.capture?.clientId ?? '');

    expect(await pagesOf(h, URL_A)).toEqual([]);
  });

  test('a link captured by hand is not a news item kept', async () => {
    const h = await phone();
    await h.engine.capture({ kind: 'link', url: URL_A, userNote: '', isPrivate: false });

    expect(await pagesOf(h, URL_A)).toEqual([]);
  });

  test('a page already kept, waiting or there, is not captured again', async () => {
    const h = await phone(anItem({ url: 'https://octet.example.com/b' }));

    await keepArticle(h.engine, URL_A);
    await keepArticle(h.engine, `${URL_A}/`);
    await keepArticle(h.engine, 'https://octet.example.com/b');

    expect((await h.captures.all()).map(({ body }) => body)).toEqual([
      expect.objectContaining({ url: URL_A, source: 'rss' }),
    ]);
  });
});

describe('A page read for what undoes its keeping', () => {
  test('one on its way is told once it is answered, then nothing is listened to', async () => {
    const h = await phone();
    h.writes.networkOff = false;
    const held = h.writes.hold();
    h.writes.answer(held.answer);
    await keepArticle(h.engine, URL_A);
    await h.writes.receivedRequests(1);
    const listen = h.engine.onApplied.bind(h.engine);
    const stops: jest.Mock[] = [];
    jest.spyOn(h.engine, 'onApplied').mockImplementation((listener) => {
      const stop = jest.fn(listen(listener));
      stops.push(stop);
      return stop;
    });

    let page: KeptPage | null | undefined;
    const read = keptPageOf(h.engine, URL_A).then((told) => (page = told));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(page).toBeUndefined();
    expect(stops.map(({ mock }) => mock.calls.length)).toEqual([0]);

    held.release(writeAnswers.noAnswer());
    await read;
    expect(page).toMatchObject({ item: null, capture: { state: 'waiting' } });
    expect(stops.map(({ mock }) => mock.calls.length)).toEqual([1]);
  });
});

test('the tags of the copy are read once, however many pages are found', async () => {
  const urls = ['a', 'b', 'c'].map((path) => `https://octet.example.com/${path}`);
  const h = await phone(...urls.map((url) => aKeptItem({ url })));
  const stores = (await h.engine.stores()) as Stores;
  const all = jest.spyOn(stores.db, 'all');

  expect(await keptPages(stores, urls, h.engine.isSending)).toHaveLength(3);

  expect(all.mock.calls.filter(([sql]) => /FROM tags/.test(sql))).toHaveLength(1);
});

describe('What can be undone loses nothing', () => {
  test('an item that holds nothing of the user', async () => {
    expect(await undoable(await phone(aKeptItem()))).toBe(true);
    expect(await undoable(await phone(aKeptItem({ status: 'extracted', link_only: true })))).toBe(
      true,
    );
    expect(await undoable(await phone(aKeptItem({ status: 'failed' })))).toBe(true);
  });

  test.each<[string, Partial<Item>]>([
    ['another source', { source: 'share' }],
    ['a private item', { is_private: true }],
    ['a fiche', { fiche: { template: 'generic', summary: 'x', sections: [], key_points: [] } }],
    ['a capture note', { user_note: 'à lire' }],
    ['an annotation', { annotations: 'vu' }],
    ['a type corrected by hand', { content_type: 'recipe' }],
    ['a category', { category_id: 1 }],
    ['a tag', { tag_ids: [1] }],
    ['a pin', { is_pinned: true }],
    ['a title of its user', { given_title: 'Titre de la page', user_edited: ['title'] }],
    [
      'what its user did to a passage',
      { passages: [aPassage(anItem(), { path: 'tldr', text: 'Un.' }, 'Deux.')] },
    ],
    ['the batch of the night', { status: 'submitted' }],
  ])('not %s', async (_name, overrides) => {
    expect(await undoable(await phone(aKeptItem(overrides)))).toBe(false);
  });

  test('a write that waits counts as the item does', async () => {
    const item = aKeptItem({ is_pinned: true });
    const h = await phone(item);
    const writes = createItemWrites(h.engine);
    await writes.setPinned(item.id, false);
    expect(await undoable(h)).toBe(true);

    // A tag the copy does not hold yet.
    await writes.setTags(item.id, ['potager']);
    expect(await undoable(h)).toBe(false);
    await writes.setTags(item.id, []);
    expect(await undoable(h)).toBe(true);
    await writes.setTitle(item.id, 'À lire ce soir');
    expect(await undoable(h)).toBe(false);
    await writes.setTitle(item.id, null);
    expect(await undoable(h)).toBe(true);
    const passage = aPassage(item, { path: 'tldr', text: 'Un.' }, 'Deux.');
    await writes.setPassage(item.id, passage);
    expect(await undoable(h)).toBe(false);
    await writes.removePassage(item.id, passage.id);
    expect(await undoable(h)).toBe(true);
    await writes.setTags(item.id, ['potager']);
    // The same on the answer of the server, which knows nothing of the write.
    const stores = (await h.engine.stores()) as Stores;
    expect(await isUndoable(stores, { ...item, is_pinned: false })).toBe(false);
  });

  test('an item of a server older than the app is not link-only', async () => {
    const { link_only: _, ...item } = aKeptItem();
    const h = await phone(item as Item);

    expect((await pagesOf(h, URL_A))[0]?.item).toMatchObject({ linkOnly: false, undoable: true });
  });
});

describe('What « À envoyer » leaves out', () => {
  const edition = anEdition('2026-12-02', {
    general: [],
    tech: [
      anEditionStory({
        articles: [
          { media: 'Octet', title: 'Titre', url: `${URL_A}?utm_medium=x`, link_only: false },
        ],
      }),
    ],
  });
  const shown = async (h: Harness) => (await h.engine.capturesToSend()).map((c) => c.kind);

  async function withEdition(): Promise<Harness> {
    const h = await setUp();
    h.server.editions.kept = [edition];
    await syncLast(h, {}, 'T1');
    await h.engine.idle();
    h.writes.networkOff = true;
    return h;
  }

  test('a capture kept from an edition the copy holds, not a link captured by hand', async () => {
    const h = await withEdition();
    await keepArticle(h.engine, URL_A);
    expect(await shown(h)).toEqual([]);
    await h.engine.capture({ kind: 'link', url: URL_A, userNote: '', isPrivate: false });

    expect(await shown(h)).toEqual(['link']);
  });

  test('not one whose edition is out of its seven days, though the copy still has it', async () => {
    const h = await withEdition();
    await keepArticle(h.engine, URL_A);
    h.clock.ms = Date.parse('2026-12-09T08:00:00+01:00');

    expect(await shown(h)).toEqual(['link']);
    await closeApp(h);
  });
});
