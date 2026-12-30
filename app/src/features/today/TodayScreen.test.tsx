import { act, screen } from 'expo-router/testing-library';
import { AppState, type AppStateStatus } from 'react-native';

import { anAnalysedItem, plain, techArticleFiche } from '@/features/fiche/__fixtures__/fiche';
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
  actionsOf,
  activeFilters,
  followLink,
  goBack,
  inLibraryList,
  inTab,
  inTop,
  listedTitles,
  openList,
  press,
  pressTab,
  renderApp,
  searchCommands,
  settle,
  shownBands,
  shownTab,
  topTitle,
  typeSearch,
  within,
} from '@/testing/renderApp';

import { frontTitle, goThrough, placeShown } from './__fixtures__/reading';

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

    expect(frontTitle()).toBe('Élément 1');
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

    expect(await goThrough()).toEqual([1, 2, 3, 4, 5].map((n) => [`Élément ${n}`, `${n} sur 5`]));
    expect([frontTitle(), placeShown()]).toEqual(['Élément 1', '1 sur 5']);
    expect(today().getByRole('button', { name: 'Tout voir (9)' })).toBeVisible();
  });

  test('An item analysed again keeps its place', async () => {
    await renderApp({
      content: { items: [anItem({ title: 'Élément 1', status: 'queued', content_ok: true })] },
    });

    expect(frontTitle()).toBe('Élément 1');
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

describe("A card opens the item's fiche", () => {
  test("A card opens the fiche of its item in Aujourd'hui", async () => {
    const fiche = techArticleFiche();
    const item = anAnalysedItem(fiche, { title: 'Élément 1' });
    const app = await renderApp({ content: { items: [item] } });

    await press(today().getByRole('button', { name: /^Élément 1, / }));
    expect(app.pathname()).toBe(`/item/${item.id}`);
    expect(shownTab()).toBe('today');
    expect(today().getByText(plain(fiche.tldr))).toBeVisible();

    await goBack();
    expect(app.pathname()).toBe('/');
    expect(shownTab()).toBe('today');
    expect(today().getByText('Jeudi 3 décembre')).toBeVisible();
    expect(screen.queryByText(plain(fiche.tldr))).toBeNull();
  });
});

describe('A card is one accessible button', () => {
  test('A card of À lire keeps its label with its actions', async () => {
    await renderApp({
      content: {
        items: [
          anItem({
            title: 'Élément épinglé',
            is_pinned: true,
            category_id: 1,
            content_type: 'tech_article',
          }),
        ],
        categories: [aCategory(1, 'Dev')],
        contentTypes: [aContentType('tech_article', 'Article technique')],
      },
    });

    const cards = today().getAllByRole('button', { name: /^Élément épinglé, / });
    expect(cards).toHaveLength(1);
    const label = String(cards[0]!.props.accessibilityLabel);
    for (const part of ['Élément épinglé', 'Dev', 'Article technique', 'épinglé']) {
      expect(label).toContain(part);
    }
    expect(actionsOf(cards[0]!)).toEqual([
      'Ne plus épingler',
      'Annoter',
      'Marquer comme lu',
      'Corriger…',
    ]);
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
  /** From any screen: a fiche of the other tab has no tab bar. */
  const seeAll = async () => {
    await followLink('/');
    await press(today().getByRole('button', { name: 'Tout voir (2)' }));
    await settle();
  };
  const filterOnPinned = async () => {
    await press(inTop('library').getByRole('button', { name: 'Filtrer' }));
    await press(screen.getByRole('button', { name: 'Épinglés' }));
    await press(screen.getByRole('button', { name: 'OK' }));
  };
  const searchKube = async () => {
    await typeSearch('kube');
    await settle();
  };

  test('Tout voir replaces the filters and the search', async () => {
    const dev = items().map((item) => ({ ...item, category_id: 1 }));
    const app = await renderApp({
      content: { categories: [aCategory(1, 'Dev')], items: dev },
    });
    const fromResults = async () => {
      await pressTab('library');
      await searchKube();
      await filterOnPinned();
    };
    const fromPage = async () => {
      await openList({ kind: 'category', id: 1, name: 'Dev', colour: '#3A5BC7' });
      await filterOnPinned();
      await searchKube();
    };

    for (const narrowed of [fromResults, fromPage]) {
      await narrowed();
      expect(activeFilters()).toEqual(['Épinglés']);
      expect(listedTitles()).toEqual(['Kubernetes']);

      await seeAll();

      expect(shownTab()).toBe('library');
      expect(app.pathname()).toBe('/list');
      expect(topTitle('library')).toBe('À lire');
      expect(listedTitles()).toEqual(['Élément 1', 'Élément 2']);
      expect(activeFilters()).toEqual([]);
      // Neither searched nor filtered: its bands are there, and no number of results.
      expect(shownBands()).toEqual([
        { title: 'Novembre', count: 2, items: ['Élément 1', 'Élément 2'] },
      ]);
      expect(inTop('library').queryByText(/résultat/)).toBeNull();
      expect(searchCommands().at(-1)).toBe('cancelSearch');

      await goBack();
      expect(app.pathname()).toBe('/library');
      expect(inTop('library').getByText('Catégories')).toBeVisible();
      expect(listedTitles()).toEqual([]);
    }
  });

  test('Tout voir leaves an opened item', async () => {
    const [first, ...others] = items();
    const app = await renderApp({
      content: { items: [{ ...first, user_note: 'Ouvert' } as Item, ...others] },
    });
    await openList({ kind: 'all' });
    await press(inLibraryList().getByRole('button', { name: /^Élément 1/ }));
    expect(app.pathname()).toBe(`/item/${first?.id}`);
    expect(inTop('library').getByText('Ouvert')).toBeVisible();

    await seeAll();

    expect(shownTab()).toBe('library');
    expect(app.pathname()).toBe('/list');
    expect(screen.queryByText('Ouvert')).toBeNull();
    expect(listedTitles()).toEqual(['Élément 1', 'Élément 2']);

    await goBack();
    expect(app.pathname()).toBe('/library');
    expect(shownTab()).toBe('library');
    expect(inTop('library').getByText('Catégories')).toBeVisible();
    expect(screen.queryByText('Ouvert')).toBeNull();
  });

  test('a second « Tout voir » shows the list again', async () => {
    const app = await renderApp({ content: { items: items() } });
    await seeAll();
    await press(inLibraryList().getByRole('button', { name: /^Élément 1/ }));

    await seeAll();

    expect(app.pathname()).toBe('/list');
    expect(topTitle('library')).toBe('À lire');
    await goBack();
    expect(app.pathname()).toBe('/library');
  });
});

describe('Nothing to read is said without filling', () => {
  test('Nothing to read', async () => {
    await renderApp({ content: {} });

    expect(today().getByText(EMPTY)).toBeVisible();
    expect(today().getByText(CAPTURE)).toBeVisible();
  });

  test('it is still there while the copy is read again, then leaves for what comes', async () => {
    const app = await renderApp({ content: {} });
    const message = today().getByText(EMPTY);

    await app.syncs({ items: [anItem({ read_status: 'read' })] });
    // The same one: it neither left nor came back.
    expect(today().getByText(EMPTY)).toBe(message);

    await app.syncs({ items: [inProgress()] }, 'T10');
    expect(today().queryByText(EMPTY)).toBeNull();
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
    expect(frontTitle()).toBe('Élément 1');
    expect(today().getByText(/^Hors ligne/)).toBeVisible();
  });
});
