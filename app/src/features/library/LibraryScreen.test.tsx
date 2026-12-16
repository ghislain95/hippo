import { act, screen } from 'expo-router/testing-library';

import {
  aCategory,
  aContentType,
  anItem,
  aTag,
  lastPage,
  type Item,
} from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import type { CacheDb } from '@/features/offline/db/CacheDb';
import {
  inTab,
  listedTitles,
  press,
  pressTab,
  drawAll,
  pullLibrary,
  renderApp,
  scrollCommands,
  scrollDown,
  scrollTo,
  searchCommands,
  setHeaderHeight,
  settle,
  styleOf,
  typeSearch,
  type App,
  type AppOptions,
} from '@/testing/renderApp';
import tokens from '@/ui/theme/tokens.json';

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

const DEV = aCategory(1, 'Dev');
const JAVA = aCategory(2, 'Java & Spring', { parent_id: 1 });
const CUISINE = aCategory(3, 'Cuisine');
const RECIPE = aContentType('recipe', 'Recette');

async function showLibrary(options: AppOptions): Promise<App> {
  const app = await renderApp(options);
  await pressTab('library');
  return app;
}

/** `count` items titled « Élément 1 » (the newest) to « Élément n », out of order. */
function numbered(count: number): Item[] {
  const items = Array.from({ length: count }, (_, i) =>
    anItem({
      title: `Élément ${i + 1}`,
      created_at: new Date(Date.parse('2026-11-30T10:00:00Z') - i * 60_000).toISOString(),
    }),
  );
  return items.filter((_, i) => i % 2 === 1).concat(items.filter((_, i) => i % 2 === 0));
}

const titles = (count: number) => Array.from({ length: count }, (_, i) => `Élément ${i + 1}`);
const library = () => inTab('library');
const chip = (name: string) => library().getByRole('button', { name });
const isSelected = (name: string) =>
  library().queryByRole('button', { name, selected: true }) !== null;

async function choose(kind: 'Type' | 'Catégorie' | 'Tags', name: RegExp) {
  await press(chip(kind));
  await press(screen.getByRole('button', { name }));
  await press(screen.getByRole('button', { name: 'OK' }));
}

async function search(text: string) {
  await typeSearch(text);
  await settle(50);
}

describe('The library lists every item as a card, newest first', () => {
  test('Cards are listed newest first', async () => {
    await showLibrary({
      content: {
        items: [
          anItem({ title: 'Milieu', created_at: '2026-11-02T09:00:00Z', is_private: true }),
          anItem({ title: 'Ancien', created_at: '2026-11-01T09:00:00Z' }),
          anItem({ title: 'Récent', created_at: '2026-11-03T09:00:00Z' }),
        ],
      },
    });

    expect(listedTitles()).toEqual(['Récent', 'Milieu', 'Ancien']);
  });

  test('Scrolling lists the next items', async () => {
    await showLibrary({ content: { items: numbered(120) } });

    await scrollDown();

    expect(listedTitles()).toEqual(titles(120));
  });

  test('cancelling a search never typed keeps the cards listed', async () => {
    await showLibrary({ content: { items: numbered(120) } });
    await scrollDown(80);
    const listed = listedTitles().length;
    expect(listed).toBeGreaterThanOrEqual(80);

    await typeSearch('');
    await settle(50);

    expect(listedTitles()).toHaveLength(listed);
  });

  test('reaching the end while the list is read again lists the next items', async () => {
    let held: Promise<void> | null = null;
    let release = () => {};
    const app = await showLibrary({
      content: { items: numbered(120) },
      openDb: async (db: CacheDb) => ({
        ...db,
        all: async <T,>(sql: string, params?: Parameters<CacheDb['all']>[1]) => {
          await held;
          return db.all<T>(sql, params);
        },
      }),
    });
    held = new Promise((resolve) => {
      release = resolve;
    });
    await app.syncs({ items: [anItem({ created_at: '2026-01-01T10:00:00Z', title: 'Vieux' })] });

    // The end is reached once, during the read, and iOS says it once.
    await scrollDown();
    expect(listedTitles()).toEqual(titles(50));
    held = null;
    release();
    await settle();
    await drawAll();

    expect(listedTitles().length).toBeGreaterThan(50);
  });

  test('A sync updates the list without repeating a card', async () => {
    const items = numbered(120);
    const app = await showLibrary({ content: { items } });
    await scrollDown(100);
    expect(listedTitles().slice(0, 100)).toEqual(titles(100));
    const removed = items.find((item) => item.title === 'Élément 40');

    await app.syncs({
      items: [anItem({ title: 'Tout neuf', created_at: '2026-12-01T10:00:00Z' })],
      deletedItems: [removed?.id ?? ''],
    });

    const listed = listedTitles();
    expect(listed[0]).toBe('Tout neuf');
    expect(listed).not.toContain('Élément 40');
    expect(new Set(listed).size).toBe(listed.length);
    await scrollDown();
    expect(listedTitles()).toEqual([
      'Tout neuf',
      ...titles(120).filter((title) => title !== 'Élément 40'),
    ]);
  });
});

describe('A change of what is listed shows its beginning', () => {
  const HEADER = 166;

  /** The library scrolled down under a native header of `HEADER` points, its commands forgotten. */
  async function showScrolled() {
    const app = await showLibrary({
      content: {
        items: numbered(60).map((item, i) => ({ ...item, is_pinned: i % 2 === 0 })),
        tags: [aTag(1, 'helm')],
        categories: [DEV, CUISINE],
      },
    });
    await setHeaderHeight(HEADER);
    await scrollTo(2_000);
    scrollCommands();
    return app;
  }
  const toTop = { animated: false, y: -HEADER };
  const listCommands = () =>
    scrollCommands().filter((command) => command !== null && 'y' in Object(command));

  test('its top is under the native header, not at zero', async () => {
    await showScrolled();
    expect(library().getByTestId('library-list').props.scrollToOverflowEnabled).toBe(true);

    await press(chip('Épinglés'));

    expect(listCommands()).toEqual([toTop]);
  });

  test('A change of the filters or of the search goes back to the top', async () => {
    await showScrolled();

    await search('élément');
    expect(listCommands()).toEqual([toTop]);
    // Already there, as iOS tells: nothing is sent, the title or the search may be unfolding.
    await scrollTo(-HEADER);
    await search('élément 1');
    expect(listCommands()).toEqual([]);
    await scrollTo(500);
    await search('');
    expect(listCommands()).toEqual([toTop]);
    await scrollTo(-200);
    await press(chip('Épinglés'));

    expect(listCommands()).toEqual([]);
  });

  test('« Tout voir » twice on the same filter', async () => {
    await showScrolled();
    for (let i = 0; i < 2; i++) {
      await scrollTo(2_000);
      await pressTab('today');
      await press(inTab('today').getByRole('button', { name: /^Tout voir/ }));
      expect(listCommands()).toEqual([toTop]);
    }
  });

  test('not when nothing changes, nor when the copy does', async () => {
    const app = await showScrolled();

    // « Annuler » without having typed: iOS tells of an empty text.
    await typeSearch('');
    await settle(50);
    await app.syncs({ items: [anItem({ title: 'Tout neuf' })] });

    expect(listCommands()).toEqual([]);
  });

  test('The active filters are shown when they change', async () => {
    await showScrolled();

    await choose('Tags', /^helm/);
    expect(scrollCommands()).toContainEqual({ animated: false, x: 0 });

    // One choice replaced by another shows the new one too.
    for (const name of [/^Dev/, /^Cuisine/]) {
      await choose('Catégorie', name);
      expect(scrollCommands()).toContainEqual({ animated: false, x: 0 });
    }

    await search('élément');
    expect(scrollCommands()).not.toContainEqual({ animated: false, x: 0 });
  });
});

describe('The search is local and follows the typing', () => {
  test('Typing searches the copy', async () => {
    const app = await showLibrary({
      content: {
        items: [anItem({ title: 'Kubernetes en production' }), anItem({ title: 'Tarte tatin' })],
      },
    });
    const sent = app.server.requests.length + app.health.requests.length;

    await search('kube');

    expect(listedTitles()).toEqual(['Kubernetes en production']);
    expect(library().getByText('1 résultat')).toBeVisible();
    expect(library().getByText('Kube')).toBeVisible();
    expect(app.server.requests.length + app.health.requests.length).toBe(sent);
  });

  test('Clearing the search lists everything', async () => {
    await showLibrary({
      content: {
        items: [
          anItem({ title: 'Kubernetes', created_at: '2026-11-02T09:00:00Z' }),
          anItem({ title: 'Tarte tatin', created_at: '2026-11-01T09:00:00Z' }),
        ],
      },
    });
    await search('kube');
    expect(listedTitles()).toEqual(['Kubernetes']);

    for (const text of ['', '  ']) {
      await search(text);
      expect(listedTitles()).toEqual(['Kubernetes', 'Tarte tatin']);
      expect(library().queryByText(/résultat/)).toBeNull();
    }
  });

  test('The previous list stays while a search is read', async () => {
    let held: Promise<void> | null = null;
    let release = () => {};
    await showLibrary({
      content: { items: [anItem({ title: 'Kubernetes' }), anItem({ title: 'Tarte tatin' })] },
      // A real copy whose reads can be held.
      openDb: async (db: CacheDb) => ({
        ...db,
        all: async <T,>(sql: string, params?: Parameters<CacheDb['all']>[1]) => {
          await held;
          return db.all<T>(sql, params);
        },
      }),
    });
    held = new Promise((resolve) => {
      release = resolve;
    });

    await search('kube');
    await settle(500);
    expect(library().queryByText('Aucun résultat')).toBeNull();
    expect(listedTitles().sort()).toEqual(['Kubernetes', 'Tarte tatin']);

    release();
    await settle(50);
    expect(listedTitles()).toEqual(['Kubernetes']);
  });
});

describe('Filters are chips that combine and can be removed', () => {
  test('Filters combine', async () => {
    await showLibrary({
      content: {
        items: [
          anItem({ title: 'Tarte', is_pinned: true, content_type: 'recipe' }),
          anItem({ title: 'Soupe', content_type: 'recipe' }),
          anItem({ title: 'Kubernetes', is_pinned: true }),
        ],
        contentTypes: [RECIPE],
      },
    });

    await press(chip('Épinglés'));
    await choose('Type', /^Recette/);

    expect(listedTitles()).toEqual(['Tarte']);
    expect(isSelected('Épinglés')).toBe(true);
    expect(isSelected('Recette')).toBe(true);
  });

  test('Reading statuses replace each other', async () => {
    await showLibrary({
      content: {
        items: [
          anItem({ title: 'Tarte' }),
          anItem({ title: 'Soupe', read_status: 'in_progress' }),
          anItem({ title: 'Pain', read_status: 'read' }),
        ],
      },
    });
    await press(chip('À lire'));
    expect(listedTitles()).toEqual(['Tarte']);

    await press(chip('En cours'));

    expect(listedTitles()).toEqual(['Soupe']);
    expect(['À lire', 'En cours', 'Lu'].filter(isSelected)).toEqual(['En cours']);
  });

  test('a chip pressed again removes its filter', async () => {
    await showLibrary({
      content: {
        items: [
          anItem({ title: 'Tarte', category_id: 3, created_at: '2026-11-02T09:00:00Z' }),
          anItem({ title: 'Soupe', is_private: true, created_at: '2026-11-01T09:00:00Z' }),
        ],
        categories: [CUISINE],
      },
    });
    await press(chip('À trier'));
    expect(listedTitles()).toEqual(['Soupe']);

    await press(chip('À trier'));

    expect(isSelected('À trier')).toBe(false);
    expect(listedTitles()).toEqual(['Tarte', 'Soupe']);
  });

  test('A category includes its subcategories', async () => {
    await showLibrary({
      content: {
        items: [
          anItem({ title: 'Go', category_id: 1, created_at: '2026-11-03T09:00:00Z' }),
          anItem({ title: 'Spring', category_id: 2, created_at: '2026-11-02T09:00:00Z' }),
          anItem({ title: 'Tarte', category_id: 3, created_at: '2026-11-01T09:00:00Z' }),
        ],
        categories: [DEV, JAVA, CUISINE],
      },
    });

    await choose('Catégorie', /^Dev/);

    expect(listedTitles()).toEqual(['Go', 'Spring']);
    expect(isSelected('Dev')).toBe(true);
  });

  test('the category filter lists every level, each set in further than its parent', async () => {
    await showLibrary({
      content: {
        items: [
          anItem({ title: 'Go', category_id: 1, created_at: '2026-11-03T09:00:00Z' }),
          anItem({ title: 'Spring', category_id: 2, created_at: '2026-11-02T09:00:00Z' }),
          anItem({ title: 'Tarte', category_id: 3, created_at: '2026-11-01T09:00:00Z' }),
        ],
        categories: [JAVA, aCategory(1, 'Dev', { parent_id: 9 }), aCategory(9, 'Tech'), CUISINE],
      },
    });
    await press(chip('Catégorie'));

    const choices = screen.getAllByRole('button', { name: /, \d+ éléments?$/ });
    const listed = choices.filter((choice) =>
      /^(Cuisine|Tech|Dev|Java & Spring), /.test(String(choice.props.accessibilityLabel)),
    );
    expect(listed.map((choice) => choice.props.accessibilityLabel)).toEqual([
      'Cuisine, 1 élément',
      'Tech, 2 éléments',
      'Dev, dans Tech, 2 éléments',
      'Java & Spring, dans Tech › Dev, 1 élément',
    ]);
    const { lg, sm } = tokens.spacing;
    expect(listed.map((choice) => styleOf(choice).paddingLeft)).toEqual([
      lg,
      lg,
      lg + sm,
      lg + 2 * sm,
    ]);

    await press(screen.getByRole('button', { name: /^Java & Spring, / }));
    await press(screen.getByRole('button', { name: 'OK' }));
    expect(listedTitles()).toEqual(['Spring']);
  });

  test('Several tags are all required', async () => {
    await showLibrary({
      content: {
        items: [
          anItem({ title: 'Les deux', tag_ids: [1, 2] }),
          anItem({ title: 'Un seul', tag_ids: [1] }),
        ],
        tags: [aTag(1, 'kubernetes'), aTag(2, 'helm')],
      },
    });

    await press(chip('Tags'));
    await press(screen.getByRole('button', { name: /^kubernetes/ }));
    await press(screen.getByRole('button', { name: /^helm/ }));
    await press(screen.getByRole('button', { name: 'OK' }));

    expect(listedTitles()).toEqual(['Les deux']);
    expect(isSelected('kubernetes')).toBe(true);
    expect(isSelected('helm')).toBe(true);
  });

  test('A filter whose target disappeared is removable', async () => {
    const app = await showLibrary({
      content: { items: [anItem({ title: 'Tarte', tag_ids: [1] })], tags: [aTag(1, 'helm')] },
    });
    await choose('Tags', /^helm/);
    expect(listedTitles()).toEqual(['Tarte']);

    await app.syncs({ deletedTags: [1] });
    expect(listedTitles()).toEqual([]);
    expect(isSelected('helm')).toBe(true);

    await press(chip('helm'));

    expect(listedTitles()).toEqual(['Tarte']);
    expect(library().queryByRole('button', { name: 'helm' })).toBeNull();
  });

  test('A sheet clears its filter', async () => {
    await showLibrary({
      content: {
        items: [
          anItem({ title: 'Go', category_id: 1, created_at: '2026-11-02T09:00:00Z' }),
          anItem({ title: 'Tarte', category_id: 3, created_at: '2026-11-01T09:00:00Z' }),
        ],
        categories: [DEV, CUISINE],
      },
    });
    await choose('Catégorie', /^Dev/);
    expect(listedTitles()).toEqual(['Go']);

    await press(chip('Catégorie'));
    expect(screen.getByRole('button', { name: /^Dev/, selected: true })).toBeTruthy();
    await press(screen.getByRole('button', { name: 'Effacer' }));
    expect(screen.queryByRole('button', { name: /^Dev,/, selected: true })).toBeNull();
    await press(screen.getByRole('button', { name: 'OK' }));

    expect(listedTitles()).toEqual(['Go', 'Tarte']);
    expect(isSelected('Dev')).toBe(false);
  });

  test('Filters stay when the tab changes', async () => {
    await showLibrary({
      content: { items: [anItem({ title: 'Tarte', is_pinned: true }), anItem({ title: 'Go' })] },
    });
    await press(chip('Épinglés'));

    await pressTab('today');
    await pressTab('library');

    expect(isSelected('Épinglés')).toBe(true);
    expect(listedTitles()).toEqual(['Tarte']);
  });

  test('A sheet without choice says so', async () => {
    await showLibrary({ content: { items: [anItem()] } });

    await press(chip('Tags'));

    expect(screen.getByText('Aucun tag')).toBeVisible();
  });

  test('the category and type sheets without choice say so', async () => {
    await showLibrary({ content: { items: [anItem()] } });

    await press(chip('Catégorie'));
    expect(screen.getByText('Aucune catégorie')).toBeVisible();
    await press(screen.getByRole('button', { name: 'OK' }));
    await press(chip('Type'));

    expect(screen.getByText('Aucun type')).toBeVisible();
  });
});

describe('The sheets list the choices with their counts', () => {
  test('The category sheet tells apart two categories of the same name', async () => {
    await showLibrary({
      content: {
        categories: [
          aCategory(9, 'Tech'),
          aCategory(1, 'Dev', { parent_id: 9 }),
          aCategory(2, 'Outils', { parent_id: 1 }),
          aCategory(5, 'Maison'),
          aCategory(6, 'Outils', { parent_id: 5 }),
        ],
      },
    });

    await press(chip('Catégorie'));

    const labels = screen
      .getAllByRole('button', { name: /, \d+ éléments?$/ })
      .map((choice) => choice.props.accessibilityLabel);
    expect(labels).toEqual([
      'Maison, 0 élément',
      'Outils, dans Maison, 0 élément',
      'Tech, 0 élément',
      'Dev, dans Tech, 0 élément',
      'Outils, dans Tech › Dev, 0 élément',
    ]);
    expect(screen.getAllByText('Outils')).toHaveLength(2);
  });

  test('The category sheet lists the tree with counts', async () => {
    const app = await showLibrary({
      content: {
        items: [anItem({ category_id: 2 }), anItem({ category_id: 1 }), anItem({ category_id: 2 })],
        categories: [JAVA, { ...CUISINE, status: 'proposed' }, DEV],
      },
    });

    await press(chip('Catégorie'));

    const rows = () =>
      screen
        .getAllByRole('button', { name: /, \d+ éléments?$/ })
        .map((row) => row.props.accessibilityLabel);
    expect(rows()).toEqual([
      'Cuisine, 0 élément',
      'Dev, 3 éléments',
      'Java & Spring, dans Dev, 2 éléments',
    ]);
    expect(screen.getByText('3')).toBeVisible();
    expect(screen.getByText('2')).toBeVisible();

    // The sheet follows a sync.
    await app.syncs({ items: [anItem({ category_id: 3 })] });
    expect(rows()[0]).toBe('Cuisine, 1 élément');
  });
});

describe('The results are counted', () => {
  test('The count follows the filters', async () => {
    await showLibrary({
      content: {
        items: [anItem({ is_pinned: true }), anItem(), anItem({ is_pinned: true })],
      },
    });
    expect(listedTitles()).toHaveLength(3);
    expect(library().queryByText(/résultat/)).toBeNull();

    await press(chip('Épinglés'));

    expect(library().getByText('2 résultats')).toBeVisible();
  });
});

describe('An empty list says why', () => {
  test('No result says why', async () => {
    await showLibrary({ content: { items: [anItem({ title: 'Tarte' })] } });

    await search('zanzibar');
    expect(library().getByText('Aucun résultat')).toBeVisible();
    expect(library().getByText('Aucun élément ne contient tous ces mots.')).toBeVisible();

    await search('');
    await press(chip('Épinglés'));
    expect(library().getByText('Aucun résultat')).toBeVisible();
    expect(library().getByText('Aucun élément ne correspond à ces filtres.')).toBeVisible();

    await search('zanzibar');
    expect(library().getByText('Aucun résultat')).toBeVisible();
    expect(
      library().getByText('Aucun élément ne contient tous ces mots avec ces filtres.'),
    ).toBeVisible();
  });

  test('Retirer les filtres clears everything', async () => {
    await showLibrary({ content: { items: [anItem({ title: 'Tarte' })] } });
    await press(chip('Épinglés'));
    await search('zanzibar');

    await press(library().getByRole('button', { name: 'Retirer les filtres' }));

    expect(listedTitles()).toEqual(['Tarte']);
    expect(isSelected('Épinglés')).toBe(false);
    expect(library().queryByText(/résultat/)).toBeNull();
    expect(searchCommands()).toEqual(['cancelSearch']);
  });

  test('An empty library explains how to capture', async () => {
    await showLibrary({ content: {} });

    expect(library().getByText('Bibliothèque vide')).toBeVisible();
    expect(
      library().getByText(
        "Partage un lien, un texte ou une image depuis n'importe quelle appli. Hippo le range dans la nuit.",
      ),
    ).toBeVisible();
  });
});

describe('An offline search says what it reads', () => {
  test('An offline search dates its results', async () => {
    await showLibrary({
      content: { items: [anItem({ title: 'Kubernetes' })] },
      syncedAt: '2026-12-02T18:04:00+01:00',
      now: '2026-12-03T10:00:00+01:00',
      server: (server) => server.answer(answers.noAnswer()),
    });
    const notice = 'Hors ligne · résultats depuis la copie locale, synchronisée hier à 18:04';
    expect(library().queryByText(notice)).toBeNull();

    await search('kube');

    expect(library().getByText(notice)).toBeVisible();
    expect(listedTitles()).toEqual(['Kubernetes']);
  });
});

describe('Pulling the list syncs', () => {
  test('Pulling requests a sync and lets go', async () => {
    const app = await showLibrary({ content: { items: [anItem()] } });
    const sent = app.server.requests.length;
    app.server.answer(answers.never());

    await pullLibrary();
    expect(app.server.requests).toHaveLength(sent + 1);
    expect(library().getByTestId('library-list').props.refreshing).toBe(true);
    await settle(900);
    expect(library().getByTestId('library-list').props.refreshing).toBe(true);
    await settle(100);

    expect(library().getByTestId('library-list').props.refreshing).toBe(false);
    expect(app.server.requests).toHaveLength(sent + 1);
    expect(app.engine.getState().kind).toBe('syncing');
  });

  test('a sync that outlives its pull does not release the next one', async () => {
    const app = await showLibrary({ content: { items: [anItem()] } });
    const [first, second] = [app.server.hold(), app.server.hold()];
    app.server.answer(first.answer, second.answer);
    const refreshing = () => library().getByTestId('library-list').props.refreshing;
    await pullLibrary();
    await settle(1_000);
    expect(refreshing()).toBe(false);

    await pullLibrary();
    await settle(50);
    await act(async () => first.release(answers.page(lastPage({}, 'T3'))));
    await settle(50);

    expect(refreshing()).toBe(true);
  });

  test('the indicator goes as soon as the sync ends', async () => {
    const app = await showLibrary({ content: { items: [anItem()] } });
    const sent = app.server.requests.length;

    await pullLibrary();
    await settle(50);

    expect(app.server.requests).toHaveLength(sent + 1);
    expect(library().getByTestId('library-list').props.refreshing).toBe(false);
  });
});
