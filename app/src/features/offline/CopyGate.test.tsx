import { act, screen } from 'expo-router/testing-library';

import { aCategory, anItem, lastPage, middlePage } from '@/features/offline/__fixtures__/builders';
import { answers, type Answer } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import type { CacheDb } from '@/features/offline/db/CacheDb';
import {
  inLibraryList,
  inTab,
  inTop,
  listedTitles,
  openList,
  press,
  pressTab,
  renderApp,
  settle,
  type TabName,
} from '@/testing/renderApp';

afterEach(tearDown);

const TABS: TabName[] = ['today', 'library'];
const title = (tab: TabName, name: string) => inTab(tab).queryByRole('header', { name });

describe('Without any copy, a tab says why it is empty', () => {
  test('The first sync is explained', async () => {
    for (const tab of TABS) {
      await renderApp({ server: (server) => server.answer(answers.never()) });
      await pressTab(tab);

      expect(title(tab, 'Première synchronisation')).toBeVisible();
      expect(
        inTab(tab).getByText("Hippo copie ta bibliothèque sur l'iPhone pour la lire hors ligne."),
      ).toBeVisible();
      expect(inTab(tab).queryByText('Réessayer')).toBeNull();
      expect(screen.queryByText('Encore rien à ranger')).toBeNull();
      expect(screen.queryByText('Rien à lire')).toBeNull();
    }
  });

  test('no empty library is announced between the end of the first sync and its first read', async () => {
    const held: { release?: (answer: Answer) => void } = {};
    await renderApp({
      server: (server) => {
        const last = server.hold();
        held.release = last.release;
        server.answer(answers.page(middlePage({ items: [anItem()] }, 'C1')), last.answer);
      },
    });
    await pressTab('library');
    const seen: boolean[] = [];

    // Every commit on the way is looked at.
    await act(async () => held.release?.(answers.page(lastPage({ items: [anItem()] }, 'T1'))));
    for (let i = 0; i < 50; i++) {
      seen.push(
        screen.queryByText('Encore rien à ranger') !== null ||
          screen.queryByText('Rien à lire') !== null,
      );
      await act(async () => {
        await jest.advanceTimersByTimeAsync(10);
      });
    }

    expect(seen).not.toContain(true);
    expect(
      inLibraryList().getByRole('button', { name: 'Tous les éléments, 2 éléments' }),
    ).toBeVisible();
  });

  test('Nothing copied and no server', async () => {
    for (const tab of TABS) {
      const app = await renderApp({ server: (server) => server.answer(answers.noAnswer()) });
      await pressTab(tab);
      expect(title(tab, 'Serveur injoignable')).toBeVisible();
      expect(
        inTab(tab).getByText(
          "Rien n'est encore copié sur l'iPhone. Vérifie que Tailscale est actif, puis réessaie.",
        ),
      ).toBeVisible();
      expect(app.server.requests).toHaveLength(1);

      await press(inTab(tab).getByRole('button', { name: 'Réessayer' }));
      await settle();

      expect(app.server.requests).toHaveLength(2);
      expect(title(tab, 'Serveur injoignable')).toBeNull();
    }
  });

  test('Nothing copied and a refused token or a failed sync', async () => {
    const cases = [
      [
        401,
        'Accès refusé',
        "Le token de l'appli ne correspond plus au serveur. Reconstruis l'appli.",
      ],
      [500, 'Synchronisation en échec', "Hippo n'a pas pu copier ta bibliothèque."],
    ] as const;

    for (const tab of TABS) {
      for (const [status, name, text] of cases) {
        await renderApp({ server: (server) => server.answer(answers.status(status)) });
        await pressTab(tab);

        expect(title(tab, name)).toBeVisible();
        expect(inTab(tab).getByText(text)).toBeVisible();
        expect(inTab(tab).getByRole('button', { name: 'Réessayer' })).toBeVisible();
      }
    }
  });

  test('An unavailable copy offers no retry', async () => {
    const unavailable = { openDb: async () => null };
    const unreadable = {
      content: { items: [anItem()] },
      // The reads of the screens fail; the engine's own does not.
      openDb: async (db: CacheDb) => ({
        ...db,
        all: async () => {
          throw new Error('Injected failure');
        },
      }),
    };

    for (const tab of TABS) {
      for (const options of [unavailable, unreadable]) {
        await renderApp(options);
        await pressTab(tab);

        expect(title(tab, 'Copie locale indisponible')).toBeVisible();
        expect(inTab(tab).getByText("Ferme puis rouvre l'appli.")).toBeVisible();
        expect(inTab(tab).queryByText('Réessayer')).toBeNull();
      }
    }
  });

  test('An error with a copy keeps the content', async () => {
    for (const answer of [answers.noAnswer(), answers.status(401), answers.status(500)]) {
      await renderApp({
        content: { items: [anItem({ title: 'Tarte tatin' })] },
        server: (server) => server.answer(answer),
      });
      await pressTab('library');
      const all = inLibraryList().getByRole('button', { name: 'Tous les éléments, 1 élément' });
      expect(all).toBeVisible();
      expect(inTop('library').queryByText('Réessayer')).toBeNull();

      await press(all);

      expect(listedTitles()).toEqual(['Tarte tatin']);
      expect(inTop('library').queryByText('Réessayer')).toBeNull();
    }
  });
});

describe('A full resync is explained', () => {
  test('A full resync keeps the content and says why', async () => {
    await renderApp({
      content: {
        categories: [aCategory(2, 'Cuisine')],
        items: [anItem({ title: 'Tarte tatin', category_id: 2 })],
      },
      server: (server) => server.answer(answers.expired(), answers.never()),
    });
    const why =
      'La copie locale ne correspond plus au serveur (sauvegarde restaurée ou plus de 30 jours sans synchro). Hippo la recopie en entier.';

    await pressTab('library');
    expect(inTop('library').getByText(why)).toBeVisible();
    expect(inLibraryList().getByRole('button', { name: 'Cuisine, 1 élément' })).toBeVisible();

    await openList({ kind: 'all' });
    expect(inTop('library').getByText(why)).toBeVisible();
    expect(listedTitles()).toEqual(['Tarte tatin']);

    await pressTab('today');
    expect(inTab('today').getByText(why)).toBeVisible();
    expect(inTab('today').getByRole('button', { name: /^Tarte tatin/ })).toBeVisible();
  });
});
