// « Échecs » in Réglages (settings design D5): the failed items of the copy, each with its reason,
// opened by its row, queued again by the fiche's own « Relancer » (RG-14, RG-35, RG-102).
import { act, screen } from 'expo-router/testing-library';
import { Dimensions } from 'react-native';

import { aCategory, anItem, lastPage, type Item } from '@/features/offline/__fixtures__/builders';
import { answers, TEST_TOKEN } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { createItemWrites } from '@/features/offline/itemWrites';
import { statsAnswers } from '@/testing/fakeStats';
import { writeAnswers } from '@/testing/fakeWrites';
import {
  alertsShown,
  goBack,
  inTab,
  press,
  pressTab,
  renderApp,
  settle,
  shownTab,
  tabSets,
  within,
  type App,
  type AppOptions,
} from '@/testing/renderApp';

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

const settings = () => within(screen.getByTestId('settings-screen'));

async function showSettings(options: AppOptions): Promise<App> {
  const app = await renderApp(options);
  await press(inTab('today').getByRole('button', { name: 'Réglages' }));
  await settle(100);
  return app;
}

const failed = (overrides: Partial<Item> = {}) =>
  anItem({ status: 'failed', last_error: 'request_errored', ...overrides });

/** The row of a failed item, read as one button by VoiceOver: it opens the item. */
const row = (title: string) => settings().getByRole('button', { name: new RegExp(`^${title}, `) });
const relancer = (title: string) => settings().queryByRole('button', { name: `Relancer ${title}` });

const retries = (app: App, item: Item) =>
  app.writes.requests.filter(
    (r) => r.method === 'POST' && r.path === `/api/items/${item.id}/retry`,
  );

/** The sync at launch gets no answer: the sync state is « Hors ligne ». */
const offline: Pick<AppOptions, 'server' | 'stats'> = {
  server: (server) => {
    server.fallback = () => answers.noAnswer();
  },
  stats: statsAnswers.noAnswer(),
};

const DEV = aCategory(1, 'Dev');
const GO = aCategory(2, 'Go', { parent_id: 1 });

describe('Réglages lists the failed items from the copy', () => {
  test('Failed items are listed with their reason', async () => {
    await showSettings({
      content: {
        items: [
          failed({
            title: 'Comprendre les generics en Go 1.24',
            category_id: 2,
            last_error: 'too_long',
            updated_at: '2026-12-01T10:00:00Z',
          }),
          failed({
            title: 'Sans catégorie',
            last_error: 'invalid_response',
            updated_at: '2026-12-02T10:00:00Z',
          }),
          anItem({ title: 'Analysé' }),
        ],
        categories: [DEV, GO],
      },
    });

    expect(settings().getByRole('header', { name: 'Échecs · 2' })).toBeVisible();
    const rows = settings()
      .getAllByRole('button', { name: /^(Sans catégorie|Comprendre|Analysé)/ })
      .map((node) => String(node.props.accessibilityLabel));
    expect(rows).toEqual([
      "Sans catégorie, À trier, Réponse de l'IA refusée",
      'Comprendre les generics en Go 1.24, Dev › Go, Fiche trop longue',
    ]);
    expect(row('Sans catégorie').props.accessibilityHint).toBe("Ouvre l'élément");
    expect(within(row('Sans catégorie')).getByText('À trier')).toBeVisible();
    expect(within(row('Sans catégorie')).getByText("Réponse de l'IA refusée")).toBeVisible();
    expect(within(row('Comprendre les generics en Go 1.24')).getByText('Dev › Go')).toBeVisible();
    expect(
      within(row('Comprendre les generics en Go 1.24')).getByText('Fiche trop longue'),
    ).toBeVisible();
  });

  test('Each reason has its words', async () => {
    await showSettings({
      content: {
        items: [
          failed({ last_error: 'request_errored' }),
          failed({ last_error: 'storage_failed' }),
          failed({ last_error: null }),
        ],
      },
    });

    expect(settings().getByText("Erreur du service d'analyse")).toBeVisible();
    expect(settings().getByText('Enregistrement impossible')).toBeVisible();
    expect(settings().getByText('Analyse en échec')).toBeVisible();
  });

  test('No failure is said', async () => {
    await showSettings({ content: { items: [anItem()] } });

    expect(settings().getByText('Aucun échec.')).toBeVisible();
    expect(settings().getByRole('header', { name: 'Échecs' })).toBeVisible();
  });

  test('A failed item opens', async () => {
    const item = failed({ title: 'En échec' });
    const app = await showSettings({ content: { items: [item] } });

    await press(row('En échec'));
    await settle();

    expect(app.pathname()).toBe(`/item/${item.id}`);
    expect(
      within(screen.getByTestId('fiche-scroll')).getByRole('header', { name: 'En échec' }),
    ).toBeVisible();
    expect(screen.queryByTestId('settings-screen')).toBeNull();
  });

  test.each(['today', 'library'] as const)(
    'A failed item opens in the tabs below the sheet, opened from %s',
    async (tab) => {
      const item = failed({ title: 'En échec' });
      const app = await renderApp({ content: { items: [item] } });
      await pressTab(tab);
      await press(inTab(tab).getByRole('button', { name: 'Réglages' }));
      await settle(100);

      await press(row('En échec'));
      await settle();

      expect(tabSets()).toBe(1);
      expect(screen.queryByTestId('settings-screen')).toBeNull();
      expect(shownTab()).toBe('today');
      expect(inTab('today').getByTestId('fiche-scroll')).toBeVisible();

      await goBack();

      expect(app.pathname()).toBe('/');
      expect(shownTab()).toBe('today');
      expect(screen.queryByTestId('fiche-scroll')).toBeNull();
      expect(screen.queryByTestId('settings-screen')).toBeNull();
    },
  );

  test('Failures are listed offline', async () => {
    await showSettings({ content: { items: [failed({ title: 'En échec' })] }, ...offline });

    expect(row('En échec')).toBeVisible();
  });
});

describe('« Relancer » queues a failed item again', () => {
  test('Relancer queues the item and syncs', async () => {
    const item = failed({ title: 'En échec' });
    const queued = { ...item, status: 'extracted' as const, last_error: null };
    const app = await showSettings({
      content: { items: [item] },
      server: (server) => {
        // The launch's sync changes nothing; the ones after bring the item queued again.
        server.answer(answers.page(lastPage({}, 'T2')));
        server.fallback = () => answers.page(lastPage({ items: [queued] }, 'T3'));
      },
    });
    const held = app.writes.hold();
    app.writes.answer(held.answer);
    await press(relancer('En échec')!);
    const syncsBefore = app.server.requests.length;

    held.release(writeAnswers.ok(queued));
    await settle();

    expect(retries(app, item)).toEqual([
      expect.objectContaining({ authorization: `Bearer ${TEST_TOKEN}` }),
    ]);
    expect(app.server.requests.length).toBeGreaterThan(syncsBefore);
    expect(settings().queryByRole('button', { name: /^En échec, / })).toBeNull();
    expect(settings().getByText('Aucun échec.')).toBeVisible();
    expect(alertsShown()).toEqual([]);
  });

  test('Relancer waits for its answer', async () => {
    const item = failed({ title: 'En échec' });
    const app = await showSettings({ content: { items: [item] } });
    const held = app.writes.hold();
    app.writes.answer(held.answer);

    await press(relancer('En échec')!);
    expect(within(relancer('En échec')!).getByText('Envoi…')).toBeVisible();
    await press(relancer('En échec')!);
    await settle(1_000);

    expect(retries(app, item)).toHaveLength(1);
    held.release(writeAnswers.ok(item));
    await settle();
  });

  test('A refused retry is said', async () => {
    const item = failed({ title: 'En échec' });
    const app = await showSettings({ content: { items: [item] } });
    app.writes.answer(writeAnswers.problem(409, 'about:blank', 'This item cannot be queued again'));
    const syncsBefore = app.server.requests.length;

    await press(relancer('En échec')!);
    await settle();

    const alert = alertsShown().at(-1);
    expect(`${alert?.title} ${alert?.message ?? ''}`).toContain('This item cannot be queued again');
    expect(app.server.requests.length).toBeGreaterThan(syncsBefore);
  });

  test('Relancer waits for the changes of its item', async () => {
    const item = failed({ title: 'En échec' });
    const app = await showSettings({ content: { items: [item] } });
    app.writes.fallback = () => writeAnswers.ok(item);
    const held = app.writes.hold();
    app.writes.answer(held.answer);
    await act(() => createItemWrites(app.engine).setPinned(item.id, true));

    await press(relancer('En échec')!);
    await settle(2_000);
    expect(retries(app, item)).toEqual([]);

    held.release(writeAnswers.ok(item));
    await settle(1_000);
    expect(retries(app, item)).toHaveLength(1);
  });

  test('Offline, Relancer is not offered', async () => {
    const app = await showSettings({
      content: { items: [failed({ title: 'En échec' })] },
      ...offline,
    });

    // Aujourd'hui, below the sheet, says it.
    expect(
      inTab('today').getByText(/^Hors ligne/, { includeHiddenElements: true }),
    ).toBeOnTheScreen();
    expect(relancer('En échec')).toBeNull();
    const failureRow = screen.getByTestId('failure-row');
    expect(within(failureRow).getByText('Disponible avec le réseau')).toBeVisible();
    expect(app.writes.requests).toEqual([]);
  });
});

describe('A private failed item is never queued again', () => {
  test('A private failed item offers no Relancer', async () => {
    const item = failed({ title: 'Secret', is_private: true });
    const app = await showSettings({ content: { items: [item] } });

    const failureRow = screen.getByTestId('failure-row');
    expect(within(failureRow).getByText('Privé · jamais relancé')).toBeVisible();
    expect(relancer('Secret')).toBeNull();
    for (const button of within(failureRow).queryAllByRole('button')) {
      await press(button);
      if (app.pathname() !== '/settings') {
        break;
      }
    }
    await settle();

    expect(retries(app, item)).toEqual([]);
    expect(app.writes.requests).toEqual([]);
  });
});

describe('A failure row is never cut', () => {
  const window = Dimensions.get('window');
  const setFontScale = (fontScale: number) =>
    act(async () => Dimensions.set({ window: { ...window, fontScale } }));

  afterEach(() => setFontScale(window.fontScale));

  test('at the accessibility sizes, Relancer goes under the item', async () => {
    await showSettings({ content: { items: [failed({ title: 'En échec' })] } });

    await setFontScale(2);
    expect(screen.getByTestId('failure-row')).toHaveStyle({
      flexDirection: 'column',
      alignItems: 'flex-start',
    });
    expect(screen.getByTestId('failure-side')).not.toHaveStyle({ maxWidth: '40%' });
    expect(relancer('En échec')).toBeVisible();

    await setFontScale(1);
    expect(screen.getByTestId('failure-row')).toHaveStyle({ flexDirection: 'row' });
    expect(screen.getByTestId('failure-side')).toHaveStyle({ maxWidth: '40%' });
  });
});

describe('One network write at a time', () => {
  test('while one Relancer waits, every row waits', async () => {
    const first = failed({ title: 'Premier', updated_at: '2026-12-02T10:00:00Z' });
    const second = failed({ title: 'Second', updated_at: '2026-12-01T10:00:00Z' });
    const app = await showSettings({ content: { items: [first, second] } });
    const held = app.writes.hold();
    app.writes.answer(held.answer);

    await press(relancer('Premier')!);

    expect(relancer('Second')).toBeDisabled();
    await press(relancer('Second')!);
    expect(app.writes.requests.map((r) => r.path)).toEqual([`/api/items/${first.id}/retry`]);

    held.release(writeAnswers.ok(first));
    await settle();
    expect(relancer('Second')).toBeEnabled();
  });
});
