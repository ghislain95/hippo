import { act, screen } from 'expo-router/testing-library';
import { router } from 'expo-router';
import { AppState, type AppStateStatus } from 'react-native';

import {
  aCategory,
  aContentType,
  anItem,
  type Item,
} from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { statsAnswers } from '@/testing/fakeStats';
import {
  inTab,
  listedTitles,
  press,
  pressTab,
  renderApp,
  searchCommands,
  settle,
  shownTab,
  typeSearch,
  within,
} from '@/testing/renderApp';

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

const today = () => inTab('today');
const EMPTY = 'Rien à lire';
const CAPTURE =
  "Partage un lien, un texte ou une image depuis n'importe quelle appli. Hippo le range dans la nuit.";

/** An item in progress at 45 %, with a reading time of 11 minutes. */
function inProgress(overrides: Partial<Item> = {}): Item {
  return anItem({
    title: 'Kubernetes : régler les probes',
    read_status: 'in_progress',
    read_progress: 0.45,
    read_progress_at: '2026-12-02T20:00:00Z',
    reading_minutes: 11,
    ...overrides,
  });
}

function resumeCard() {
  return today().getByRole('button', { name: /^Reprendre la lecture/ });
}

/** The titles of the cards of « À lire », in order. */
function readingTitles(): string[] {
  return today()
    .queryAllByRole('button', { name: /^Élément/ })
    .map((card) => String(card.props.accessibilityLabel).split(', ')[0] ?? '');
}

describe("Aujourd'hui is dated", () => {
  test('The date of the day is shown', async () => {
    await renderApp({ content: {}, now: '2026-12-03T12:00:00+01:00' });

    expect(today().getByText('Jeudi 3 décembre')).toBeVisible();
  });

  test('The date follows midnight and the foreground', async () => {
    const listeners: ((state: AppStateStatus) => void)[] = [];
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
      listeners.push(listener as (state: AppStateStatus) => void);
      return { remove: () => undefined };
    });
    const moveTo = (state: AppStateStatus) =>
      act(async () => listeners.forEach((listener) => listener(state)));
    await renderApp({ content: {}, now: '2026-12-03T23:59:00+01:00' });
    expect(today().getByText('Jeudi 3 décembre')).toBeVisible();

    await settle(60_000);
    expect(today().getByText('Vendredi 4 décembre')).toBeVisible();

    await moveTo('background');
    jest.setSystemTime(Date.parse('2026-12-05T08:00:00+01:00'));
    await moveTo('active');
    await settle();
    expect(today().getByText('Samedi 5 décembre')).toBeVisible();
  });
});

describe('« Reprendre la lecture » shows the item read last', () => {
  test('The item to resume is shown with what is left', async () => {
    const item = inProgress({ category_id: 2, content_type: 'tutorial' });
    const app = await renderApp({
      content: {
        items: [inProgress({ title: 'Lu avant', read_progress_at: '2026-12-01T20:00:00Z' }), item],
        categories: [aCategory(1, 'Infra'), aCategory(2, 'Conteneurs', { parent_id: 1 })],
        contentTypes: [aContentType('tutorial', 'Tutoriel')],
      },
    });

    const card = resumeCard();
    expect(card).toBeVisible();
    expect(within(card).getByText('Reprendre la lecture')).toBeVisible();
    expect(within(card).getByText('Kubernetes : régler les probes')).toBeVisible();
    expect(within(card).getByText('Infra › Conteneurs · Tutoriel · encore ~7 min')).toBeVisible();
    expect(within(card).getByText('45 %')).toBeVisible();

    await press(resumeCard());
    expect(app.pathname()).toBe(`/item/${item.id}`);
    expect(shownTab()).toBe('today');
  });

  test('An unknown reading time shows no remaining time', async () => {
    await renderApp({ content: { items: [inProgress({ reading_minutes: null })] } });

    expect(within(resumeCard()).getByText('Kubernetes : régler les probes')).toBeVisible();
    expect(within(resumeCard()).queryByText(/encore|min/)).toBeNull();
  });

  test('Nothing in progress shows no resume block', async () => {
    await renderApp({
      content: { items: [anItem({ title: 'Élément 1' }), anItem({ read_status: 'read' })] },
    });

    expect(readingTitles()).toEqual(['Élément 1']);
    expect(screen.queryByText('Reprendre la lecture')).toBeNull();
  });
});

describe('« À lire » shows the newest items ready to read', () => {
  test('À lire shows five items at most, newest first', async () => {
    const analysed = [3, 7, 1, 5, 2, 6, 4].map((n) =>
      anItem({ title: `Élément ${n}`, created_at: `2026-11-${20 - n}T09:00:00Z` }),
    );
    const pending = [8, 9].map((n) =>
      anItem({
        title: `Élément ${n}`,
        status: 'queued',
        content_ok: null,
        created_at: '2026-12-01T09:00:00Z',
      }),
    );
    await renderApp({
      content: {
        items: [...analysed, ...pending, inProgress(), anItem({ read_status: 'read' })],
      },
    });

    expect(readingTitles()).toEqual([1, 2, 3, 4, 5].map((n) => `Élément ${n}`));
    expect(today().getByRole('button', { name: 'Tout voir (9)' })).toBeVisible();
  });

  test('An item analysed again keeps its place', async () => {
    await renderApp({
      content: { items: [anItem({ title: 'Élément 1', status: 'queued', content_ok: true })] },
    });

    expect(readingTitles()).toEqual(['Élément 1']);
    expect(today().getByText('En attente')).toBeVisible();
  });

  test('Pending items alone show no À lire block', async () => {
    await renderApp({
      content: {
        items: Array.from({ length: 12 }, (_, n) =>
          anItem({ title: `Élément ${n}`, status: 'submitted', content_ok: null }),
        ),
      },
    });

    expect(today().queryByText('À lire')).toBeNull();
    expect(today().queryByText(/^Tout voir/)).toBeNull();
    expect(today().getByText(EMPTY)).toBeVisible();
  });
});

describe('« Tout voir » opens the library on what is to read', () => {
  const items = () => [
    anItem({ title: 'Élément 1', created_at: '2026-11-03T09:00:00Z' }),
    anItem({
      title: 'Kubernetes',
      is_pinned: true,
      read_status: 'read',
      created_at: '2026-11-02T09:00:00Z',
    }),
    anItem({
      title: 'Élément 2',
      status: 'queued',
      content_ok: null,
      created_at: '2026-11-01T09:00:00Z',
    }),
  ];
  const library = () => inTab('library');
  const selected = () =>
    library()
      .queryAllByRole('button', { selected: true })
      .map((chip) => chip.props.accessibilityLabel);

  test('Tout voir replaces the filters and the search', async () => {
    const app = await renderApp({ content: { items: items() } });
    await pressTab('library');
    await press(library().getByRole('button', { name: 'Épinglés' }));
    await typeSearch('kube');
    await settle(50);
    expect(listedTitles()).toEqual(['Kubernetes']);
    await pressTab('today');

    await press(today().getByRole('button', { name: 'Tout voir (2)' }));

    expect(shownTab()).toBe('library');
    expect(app.pathname()).toBe('/library');
    expect(listedTitles()).toEqual(['Élément 1', 'Élément 2']);
    expect(selected()).toEqual(['À lire']);
    expect(library().getByText('2 résultats')).toBeVisible();
    expect(searchCommands()).toEqual(['cancelSearch']);
  });

  test('Tout voir leaves an opened item', async () => {
    const [first, ...others] = items();
    const app = await renderApp({
      content: { items: [{ ...first, user_note: 'Ouvert' } as Item, ...others] },
    });
    await pressTab('library');
    await press(library().getByRole('button', { name: /^Élément 1/ }));
    expect(app.pathname()).toBe(`/item/${first?.id}`);
    expect(library().getByText('Ouvert')).toBeVisible();
    await pressTab('today');

    await press(today().getByRole('button', { name: 'Tout voir (2)' }));

    expect(shownTab()).toBe('library');
    expect(app.pathname()).toBe('/library');
    expect(library().queryByText('Ouvert')).toBeNull();
    expect(listedTitles()).toEqual(['Élément 1', 'Élément 2']);
    // The way back from a tab is Aujourd'hui.
    expect(router.canGoBack()).toBe(true);
    await act(async () => router.back());
    await settle(50);
    expect(app.pathname()).toBe('/');
    expect(shownTab()).toBe('today');
    expect(screen.queryByText('Ouvert')).toBeNull();
  });

  test('a second « Tout voir » on the same filter shows the list again', async () => {
    const app = await renderApp({ content: { items: items() } });
    await press(today().getByRole('button', { name: 'Tout voir (2)' }));
    await press(library().getByRole('button', { name: /^Élément 1/ }));
    await pressTab('today');

    await press(today().getByRole('button', { name: 'Tout voir (2)' }));

    expect(app.pathname()).toBe('/library');
    expect(selected()).toEqual(['À lire']);
  });
});

describe('Nothing to read is said without filling', () => {
  test('Nothing to read', async () => {
    await renderApp({ content: {} });

    expect(today().getByText(EMPTY)).toBeVisible();
    expect(today().getByText(CAPTURE)).toBeVisible();
  });
});

describe("Aujourd'hui works offline", () => {
  test("Aujourd'hui offline shows the copy", async () => {
    await renderApp({
      content: { items: [inProgress(), anItem({ title: 'Élément 1' })] },
      server: (server) => server.answer(answers.noAnswer()),
      stats: statsAnswers.noAnswer(),
    });

    expect(resumeCard()).toBeVisible();
    expect(readingTitles()).toEqual(['Élément 1']);
    expect(today().getByText(/^Hors ligne/)).toBeVisible();
  });
});
