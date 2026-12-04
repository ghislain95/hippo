import { act } from 'expo-router/testing-library';

import { anItem, lastPage, middlePage } from '@/features/offline/__fixtures__/builders';
import { answers, type Held } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { inTab, renderApp, settle, type AppOptions } from '@/testing/renderApp';

afterEach(tearDown);

const LINE =
  /^(À jour|Synchronisation|Resynchronisation complète|Hors ligne|Accès refusé :|Copie locale)/;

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

    expect(await lineOf({ content })).toBe('À jour');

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

  test('a failure before any sync has started is said', async () => {
    let reads = 0;
    const app = await renderApp({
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

    expect(app.engine.hasStarted()).toBe(false);
    expect(line()).toBe('Synchronisation en échec');
  });

  test('a copy opened days later is not « À jour » before a sync has started', async () => {
    let open = () => {};
    const opened = new Promise<void>((resolve) => {
      open = resolve;
    });
    const app = await renderApp({
      content: { items: [anItem()] },
      syncedAt: '2026-11-30T10:00:00+01:00',
      // The copy answers what it remembers, then its next read waits: no sync has started.
      openDb: async (db) => {
        let reads = 0;
        return {
          ...db,
          first: async (sql, params) => {
            reads += 1;
            if (reads > 1) {
              await opened;
            }
            return db.first(sql, params);
          },
        };
      },
      server: (server) => server.answer(answers.page(lastPage({}, 'T2'))),
    });
    expect(app.engine.getState().kind).toBe('upToDate');
    expect(line()).toBeNull();

    await act(async () => open());
    await settle();

    expect(line()).toBe('À jour');
  });
});
