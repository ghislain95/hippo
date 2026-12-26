// « Gardée » touched in the bar of its event (story-screen, news-keep design D7, news-cards design D7):
// what is removed, and what says why nothing is. On the app's real routes, a real copy and a real queue.
import {
  aCategory,
  aTag,
  genericFiche,
  nextItemId,
  type Item,
} from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { createItemWrites } from '@/features/offline/itemWrites';
import { captureConsole } from '@/testing/captureConsole';
import { writeAnswers } from '@/testing/fakeWrites';
import { act } from 'expo-router/testing-library';
import {
  alertsShown,
  followLink,
  goBack,
  inLibraryList,
  openList,
  press,
  settle,
  type App,
} from '@/testing/renderApp';

import { setFontScale, story, toastText, top } from './__fixtures__/edition';
import {
  accepts,
  aKeptItem,
  arvenel,
  captured,
  control,
  controls,
  deletions,
  KEPT,
  NewsServer,
  offers,
  pressTwice,
  says,
  showNews,
  sync,
} from './__fixtures__/keep';

afterEach(async () => {
  await setFontScale(1);
  jest.restoreAllMocks();
  await tearDown();
});

const news = () => [arvenel([accepts('Octet')])];
/** What the server received about the items: the marks of the events opened aside. */
const itemRequests = (app: App) =>
  app.writes.requests.filter(({ path }) => !path.startsWith('/api/editions'));
const WORKED = 'Tu as déjà travaillé sur cet élément : supprime-le depuis sa fiche.';
const NOTHING_TO_UNDO = "Rien à annuler ici : supprime l'élément depuis sa fiche.";
/** The message, its no-break spaces plain. */
const said = () => toastText()?.replaceAll('\u00a0', ' ') ?? null;
const UNREACHED = 'Annulation impossible : serveur injoignable. Réessaie avec le réseau.';

async function undo(): Promise<void> {
  await press(control('Gardée'));
  await settle();
  await settle();
}

describe('Keeping can be undone while nothing would be lost', () => {
  test('Keeping is undone before it was sent', async () => {
    const server = new NewsServer({ down: true });
    const app = await showNews(server, news());
    await press(story('Arvenel'));
    await press(control('Garder'));
    await settle();

    await undo();
    expect(offers('Garder')).toBe(true);
    await server.up(app);

    expect(captured(app)).toEqual([]);
    expect(await app.captures.all()).toEqual([]);
    expect([offers('Garder'), says(KEPT)]).toEqual([true, false]);
    expect(alertsShown()).toEqual([]);
  });

  test('Keeping is undone after it was sent', async () => {
    const item = aKeptItem();
    const app = await showNews(new NewsServer({ items: [item] }), news());
    await press(story('Arvenel'));

    await undo();

    expect(deletions(app)).toEqual([`/api/items/${item.id}`]);
    expect(alertsShown()).toEqual([]);
    expect([offers('Garder'), says(KEPT)]).toEqual([true, false]);
    await followLink('/library');
    await openList({ kind: 'all' });
    expect(inLibraryList().queryByText(item.title)).toBeNull();
  });

  test('An item with something to lose is not undone here', async () => {
    const held = (name: string, overrides: Partial<Item>) =>
      aKeptItem({ title: name, url: accepts(name).url, ...overrides });
    const pending = held('Corail', {});
    const items = [
      held('Alpha', { status: 'analyzed', content_ok: true, fiche: genericFiche('Texte.') }),
      held('Bravo', { annotations: 'À relire' }),
      held('Charlie', { category_id: 1 }),
      held('Delta', { tag_ids: [1] }),
      held('Echo', { is_pinned: true }),
      held('Golf', { content_type: 'recipe' }),
      pending,
      held('Foxtrot', { status: 'submitted' }),
    ];
    const server = new NewsServer({ items });
    const app = await showNews(
      server,
      items.map(({ title }) => ({ ...arvenel([accepts(title)]), title: `Actualité ${title}` })),
      { content: { items, categories: [aCategory(1, 'Dev')], tags: [aTag(1, 'potager')] } },
    );
    // The category of « Corail » keeps waiting while the marks « read » of the events opened go.
    const answer = app.writes.fallback;
    app.writes.fallback = (seen) =>
      seen.path === `/api/items/${pending.id}` && seen.method === 'PATCH'
        ? writeAnswers.problem(503)
        : answer(seen);
    await act(() => createItemWrites(app.engine).setFiling(pending.id, { main: 1, others: [] }));
    await settle();
    expect(await app.queue.pending()).toHaveLength(1);

    await press(top().getByRole('button', { name: 'Voir les 2 autres' }));
    for (const { title } of items) {
      await press(story(`Actualité ${title}`));
      await settle();
      const asked = itemRequests(app).length;
      await undo();
      expect([title, said()]).toEqual([title, NOTHING_TO_UNDO]);
      expect([offers('Gardée'), controls('Ouvrir').length]).toEqual([true, 1]);
      // It asked nothing: not even what the item has become.
      expect(itemRequests(app)).toHaveLength(asked);
      expect(deletions(app)).toEqual([]);
      await goBack();
      // The message goes, so that the next one is its own.
      await settle(5_000);
    }
  });

  test('A capture whose answer was lost is undone whole', async () => {
    const server = new NewsServer();
    const app = await showNews(server, news());
    await press(story('Arvenel'));
    // The server made the item, its answer never arrived.
    const item = aKeptItem();
    app.writes.answer(writeAnswers.noAnswer());
    await press(control('Garder'));
    await settle();
    expect(captured(app)).toHaveLength(1);
    app.writes.answer(writeAnswers.noAnswer());
    server.items = [item];
    await sync(app);
    expect(await app.captures.all()).toHaveLength(1);
    const sent = captured(app).length;

    await undo();

    expect(await app.captures.all()).toEqual([]);
    expect(deletions(app)).toEqual([`/api/items/${item.id}`]);
    await sync(app);
    expect(captured(app)).toHaveLength(sent);
    expect(offers('Garder')).toBe(true);
  });

  test('An annotation made on the other iPhone is not lost', async () => {
    const item = aKeptItem();
    const server = new NewsServer({ items: [item] });
    const app = await showNews(server, news());
    await press(story('Arvenel'));
    server.items = [{ ...item, annotations: 'À relire' }];
    const syncs = app.server.requests.length;

    await undo();

    expect(deletions(app)).toEqual([]);
    expect(alertsShown().map(({ title }) => title)).toEqual([WORKED]);
    expect(app.server.requests.length).toBe(syncs + 1);
    expect([says(KEPT), offers('Ouvrir')]).toEqual([true, true]);
    // The sync told it: touched again, « Gardée » says why without asking.
    await undo();
    expect(said()).toBe(NOTHING_TO_UNDO);
    expect(alertsShown()).toHaveLength(1);
  });

  test('an analysis begun since the last sync is told as such', async () => {
    const item = aKeptItem({ status: 'extracted' });
    const server = new NewsServer({ items: [item] });
    const app = await showNews(server, news());
    await press(story('Arvenel'));
    server.items = [{ ...item, status: 'submitted' }];

    await undo();

    expect(deletions(app)).toEqual([]);
    expect(alertsShown().map(({ title }) => title)).toEqual([
      "L'analyse de cet élément a commencé : supprime-le depuis sa fiche.",
    ]);
  });

  test('Without network an item already sent is not undone', async () => {
    const server = new NewsServer({ items: [aKeptItem()] });
    const app = await showNews(server, news());
    await press(story('Arvenel'));
    server.leave(app);

    await undo();
    expect(alertsShown().map(({ title }) => title)).toEqual([UNREACHED]);
    expect(says(KEPT)).toBe(true);

    // The sync that followed failed: the app knows it is offline, and asks nothing more.
    const asked = itemRequests(app).length;
    await undo();
    expect(said()).toBe(UNREACHED);
    expect(alertsShown()).toHaveLength(1);
    expect(itemRequests(app)).toHaveLength(asked);
    expect([says(KEPT), offers('Gardée'), deletions(app)]).toEqual([true, true, []]);
  });

  test('keeping and undoing log nothing', async () => {
    const printed = captureConsole();
    const server = new NewsServer({ down: true });
    const app = await showNews(server, news());
    await press(story('Arvenel'));
    await press(control('Garder'));
    await settle();
    await undo();
    server.items = [aKeptItem()];
    await server.up(app);
    await undo();

    expect(deletions(app)).toHaveLength(1);
    expect(printed()).toBe('');
  });

  test('an item already deleted elsewhere is undone', async () => {
    const server = new NewsServer({ items: [aKeptItem()] });
    const app = await showNews(server, news());
    await press(story('Arvenel'));
    server.items = [];

    await undo();

    expect(deletions(app)).toEqual([]);
    expect(alertsShown()).toEqual([]);
    expect(offers('Garder')).toBe(true);
  });

  test('pressed twice, it deletes once', async () => {
    const item = aKeptItem();
    const app = await showNews(new NewsServer({ items: [item] }), news());
    await press(story('Arvenel'));

    await pressTwice(control('Gardée'));

    expect(deletions(app)).toEqual([`/api/items/${item.id}`]);
    expect(offers('Garder')).toBe(true);
    expect(alertsShown()).toEqual([]);
  });

  test('while another write waits, it says so and asks nothing', async () => {
    const item = aKeptItem();
    const other = { ...aKeptItem(), id: nextItemId(), url: accepts('La Dune').url };
    const server = new NewsServer({ items: [item, other] });
    const app = await showNews(server, [
      ...news(),
      { ...arvenel([accepts('La Dune')]), title: 'Corval' },
    ]);
    await press(story('Corval'));
    const held = app.writes.hold();
    app.writes.answer(held.answer);
    await press(top().getByRole('button', { name: 'Gardée, Corval' }));
    expect(itemRequests(app)).toHaveLength(1);
    await goBack();
    await press(story('Arvenel'));

    await press(top().getByRole('button', { name: 'Gardée, Arvenel' }));

    expect(alertsShown().map(({ title }) => title)).toEqual([
      'Une autre action est en cours. Réessaie dans un instant.',
    ]);
    expect(itemRequests(app)).toHaveLength(1);
    held.release(writeAnswers.problem(404));
    await settle();
  });

  test('a question the server refuses is said, and deletes nothing', async () => {
    const item = aKeptItem();
    const app = await showNews(new NewsServer({ items: [item] }), news());
    await press(story('Arvenel'));
    app.writes.answer(writeAnswers.problem(500));

    await undo();

    expect(deletions(app)).toEqual([]);
    expect(alertsShown()).toHaveLength(1);
    expect(says(KEPT)).toBe(true);
  });
});
