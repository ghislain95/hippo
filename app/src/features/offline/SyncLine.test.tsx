import { act } from 'expo-router/testing-library';
import { router } from 'expo-router';

import { anItem, lastPage, middlePage } from '@/features/offline/__fixtures__/builders';
import { answers, type Held } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import {
  followLink,
  goBack,
  inTab,
  inTop,
  openList,
  renderApp,
  settle,
  type AppOptions,
} from '@/testing/renderApp';

afterEach(tearDown);

/** How long a sync goes on before it is said. */
const LASTS_MS = 2_000;

const LINE = /^(Synchronisation|Resynchronisation complète|Hors ligne|Accès refusé :|Copie locale)/;

/** The sync line of both tabs, which say the same. */
function line(): string | null {
  const [today, library] = (['today', 'library'] as const).map((tab) => {
    const found = inTab(tab)
      .queryAllByText(LINE)
      // The full-screen states have their own titles, with the same words.
      .filter((text) => text.props.accessibilityRole !== 'header');
    expect(found.length).toBeLessThanOrEqual(1);
    return found[0]?.props.children ?? null;
  });
  expect(library).toEqual(today);
  return today ?? null;
}

async function lineOf(options: AppOptions): Promise<string | null> {
  await renderApp(options);
  return line();
}

describe('The sync line says what the copy is worth', () => {
  test('Each state has its line', async () => {
    const content = { items: [anItem()] };

    expect(await lineOf({ content })).toBeNull();
    expect(inTab('today').queryByText('À jour')).toBeNull();

    // A sync of a copy that was synced already, which lasts.
    await lineOf({ content, server: (server) => server.answer(answers.never()) });
    await settle(LASTS_MS);
    expect(line()).toBe('Synchronisation…');

    // A full sync of a new copy, page by page.
    const pages: Held[] = [];
    const app = await renderApp({
      server: (server) => {
        pages.push(server.hold(), server.hold(), server.hold());
        server.answer(...pages.map((page) => page.answer));
      },
    });
    expect(line()).toBe('Synchronisation…');
    await act(async () => pages[0]?.release(answers.page(middlePage({ items: [anItem()] }, 'C1'))));
    await app.server.receivedRequests(2);
    await settle(50);
    expect(line()).toBe('Synchronisation… 1 élément');
    const more = Array.from({ length: 149 }, () => anItem());
    await act(async () => pages[1]?.release(answers.page(middlePage({ items: more }, 'C2'))));
    await app.server.receivedRequests(3);
    await settle(50);
    expect(line()).toBe('Synchronisation… 150 éléments');

    expect(
      await lineOf({
        content,
        server: (server) => server.answer(answers.expired(), answers.never()),
      }),
    ).toBe('Resynchronisation complète…');
    expect(await lineOf({ content, server: (server) => server.answer(answers.status(401)) })).toBe(
      "Accès refusé : reconstruis l'appli",
    );
    expect(await lineOf({ content, server: (server) => server.answer(answers.status(500)) })).toBe(
      'Synchronisation en échec',
    );
    expect(await lineOf({ openDb: async () => null })).toBe('Copie locale indisponible');
    expect(await lineOf({ content, openDb: () => new Promise(() => undefined) })).toBeNull();
  });

  test('The offline line dates the copy by calendar day', async () => {
    const offlineSince = (syncedAt: string) =>
      lineOf({
        content: { items: [anItem()] },
        syncedAt,
        now: '2026-12-03T00:30:00+01:00',
        server: (server) => server.answer(answers.noAnswer()),
      });

    expect(await offlineSince('2026-12-03T00:10:00+01:00')).toBe('Hors ligne · copie de 00:10');
    expect(await offlineSince('2026-12-02T23:50:00+01:00')).toBe(
      "Hors ligne · copie d'hier, 23:50",
    );
    expect(await offlineSince('2026-11-28T18:04:00+01:00')).toBe(
      'Hors ligne · copie du 28 novembre, 18:04',
    );
    expect(await offlineSince('2025-11-28T18:04:00+01:00')).toBe(
      'Hors ligne · copie du 28 novembre 2025, 18:04',
    );
  });

  test('Offline without any copy has no date', async () => {
    expect(await lineOf({ server: (server) => server.answer(answers.noAnswer()) })).toBe(
      'Hors ligne',
    );
  });

  test('A short sync says nothing', async () => {
    const content = { items: [anItem()] };
    let page: Held | undefined;
    await renderApp({
      content,
      server: (server) => {
        page = server.hold();
        server.answer(page.answer);
      },
    });
    await settle(LASTS_MS - 500);
    expect(line()).toBeNull();
    await act(async () => page?.release(answers.page(lastPage({}, 'T2'))));
    await settle(LASTS_MS);
    expect(line()).toBeNull();

    const app = await renderApp({
      content,
      syncedAt: '2026-12-03T00:10:00+01:00',
      now: '2026-12-03T00:30:00+01:00',
      server: (server) => server.answer(answers.noAnswer()),
    });
    expect(line()).toBe('Hors ligne · copie de 00:10');
    const next = app.server.hold();
    app.server.answer(next.answer);
    await act(async () => void app.engine.sync());
    await settle(LASTS_MS - 500);
    expect(app.engine.getState().kind).toBe('syncing');
    expect(line()).toBe('Hors ligne · copie de 00:10');
    await act(async () => next.release(answers.page(lastPage({}, 'T2'))));
    await settle();
    expect(line()).toBeNull();
  });

  test('The first sync is said at once', async () => {
    await renderApp({ server: (server) => server.answer(answers.never()) });

    expect(line()).toBe('Synchronisation…');
  });

  test('each sync waits before it is said', async () => {
    const pages: Held[] = [];
    const app = await renderApp({
      content: { items: [anItem()] },
      server: (server) => {
        pages.push(server.hold(), server.hold());
        server.answer(...pages.map((page) => page.answer));
      },
    });
    await settle(LASTS_MS);
    expect(line()).toBe('Synchronisation…');
    await act(async () => pages[0]?.release(answers.page(lastPage({}, 'T2'))));
    await settle();
    expect(line()).toBeNull();

    await act(async () => void app.engine.sync());
    await settle(LASTS_MS - 500);
    expect(app.engine.getState().kind).toBe('syncing');
    expect(line()).toBeNull();
    await settle(500);
    expect(line()).toBe('Synchronisation…');
  });

  test('a sync that starts after a cancelled one waits too', async () => {
    const app = await renderApp({
      content: { items: [anItem()] },
      server: (server) => server.answer(answers.never(), answers.never()),
    });
    await settle(LASTS_MS);
    expect(line()).toBe('Synchronisation…');
    await act(async () => app.engine.cancel());
    await settle();
    expect(line()).toBeNull();

    await act(async () => void app.engine.sync());
    await settle(LASTS_MS - 500);
    expect(app.engine.getState().kind).toBe('syncing');
    expect(line()).toBeNull();
  });

  test('a screen opened during a sync says what the others say, from its first image', async () => {
    const app = await renderApp({
      content: { items: [anItem()] },
      syncedAt: '2026-12-03T00:10:00+01:00',
      now: '2026-12-03T00:30:00+01:00',
      server: (server) => server.answer(answers.noAnswer(), answers.never()),
    });
    const onList = () =>
      inTop('today')
        .queryAllByText(LINE)
        .map((text) => text.props.children);
    await act(async () => void app.engine.sync());
    await settle(500);
    await followLink('/shopping');
    expect(onList()).toEqual(['Hors ligne · copie de 00:10']);
    await goBack();

    await settle(LASTS_MS);
    await act(async () => router.push('/shopping'));
    expect(onList()).toEqual(['Synchronisation…']);
    await goBack();

    // Nor is any room kept where there is nothing to say.
    await act(async () => app.engine.cancel());
    app.server.answer(answers.page(lastPage({}, 'T2')));
    await act(() => app.engine.sync());
    await openList({ kind: 'toRead' });
    expect(inTop('library').queryByTestId('sync-top')).toBeNull();
  });

  test('a failure before anything was read from the server is said', async () => {
    let reads = 0;
    await renderApp({
      content: { items: [anItem()] },
      // The copy opens, then the run cannot read it.
      openDb: async (db) => ({
        ...db,
        first: async (sql, params) => {
          reads += 1;
          if (reads > 1) {
            throw new Error('Injected failure');
          }
          return db.first(sql, params);
        },
      }),
    });

    expect(line()).toBe('Synchronisation en échec');
  });
});
