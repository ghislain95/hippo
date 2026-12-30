// The lists of the library (library delta of library-shelves), on the app's real routes.
import { router } from 'expo-router';
import { act, isHiddenFromAccessibility, screen, within } from 'expo-router/testing-library';

import { anAnalysedItem, plain, techArticleFiche } from '@/features/fiche/__fixtures__/fiche';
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
import { writeAnswers } from '@/testing/fakeWrites';
import {
  activeFilters,
  categoryIconIn,
  drawAll,
  goBack,
  inLibraryList,
  inTop,
  listedTitles,
  openList,
  press,
  pressTab,
  pullLibrary,
  renderApp,
  scrollCommands,
  scrollDown,
  scrollTo,
  searchCommands,
  setHeaderHeight,
  settle,
  shownBands,
  shownTab,
  styleOf,
  topTitle,
  typeSearch,
  type App,
  type AppOptions,
} from '@/testing/renderApp';
import { stateIn } from '@/ui/__fixtures__/state';
import tokens from '@/ui/theme/tokens.json';

import { setFontScale } from './__fixtures__/entries';
import { heldCopy } from './__fixtures__/heldCopy';
import type { ListScope } from './scope';

afterEach(async () => {
  jest.restoreAllMocks();
  await setFontScale();
  await tearDown();
});

const DEV = aCategory(1, 'Dev');
const JAVA = aCategory(2, 'Java & Spring', { parent_id: 1 });
const CUISINE = aCategory(3, 'Cuisine');
const RECIPE = aContentType('recipe', 'Recette');
const TUTO = aContentType('tutorial', 'Tuto');

const ALL: ListScope = { kind: 'all' };
const UNSORTED: ListScope = { kind: 'unsorted' };
const DEV_PAGE: ListScope = { kind: 'category', id: 1, name: 'Dev', colour: '#3A5BC7' };
const CUISINE_PAGE: ListScope = { kind: 'category', id: 3, name: 'Cuisine', colour: '#3A5BC7' };

async function showList(options: AppOptions, scope: ListScope = ALL): Promise<App> {
  const app = await renderApp(options);
  await openList(scope);
  return app;
}

/** `count` items titled « Élément 1 » (the newest) to « Élément n », out of order. */
function numbered(count: number, overrides: Partial<Item> = {}): Item[] {
  const items = Array.from({ length: count }, (_, i) =>
    anItem({
      title: `Élément ${i + 1}`,
      created_at: new Date(Date.parse('2026-11-30T10:00:00Z') - i * 60_000).toISOString(),
      ...overrides,
    }),
  );
  return items.filter((_, i) => i % 2 === 1).concat(items.filter((_, i) => i % 2 === 0));
}

const titles = (count: number) => Array.from({ length: count }, (_, i) => `Élément ${i + 1}`);
/** The list shown, with its bar. */
const list = () => inTop('library');
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const title = () => topTitle('library');

/** Opens the sheet by the button of the bar, or by the chip that replaces it during a search. */
async function openFilters() {
  const [shown] = list().getAllByRole('button', { name: 'Filtrer' });
  await press(shown!);
}
const closeFilters = () => press(button('OK'));

type Choices = 'Catégorie' | 'Type' | 'Tags';

/** Opens the choices of the sheet « Filtrer ». */
async function openChoices(kind: Choices) {
  await openFilters();
  await press(button(new RegExp(`^${kind}, `)));
}

/** Chooses one or several values of a filter. */
async function choose(kind: Choices, ...names: RegExp[]) {
  await openChoices(kind);
  for (const name of names) {
    await press(button(name));
  }
  await closeFilters();
}

/** Presses one of the filters of the first step of the sheet. */
async function toggle(name: string) {
  await openFilters();
  await press(button(name));
  await closeFilters();
}

async function search(text: string) {
  await typeSearch(text);
  await settle(50);
}

describe('A list is a page named by what it was opened on', () => {
  test('A list holds what it names, and going back shows the shelves', async () => {
    const pending = { status: 'queued', content_ok: null } as const;
    const app = await renderApp({
      content: {
        categories: [DEV, JAVA],
        items: [
          anItem({ title: 'Nouveau', category_id: 1 }),
          anItem({ title: 'En file', ...pending }),
          anItem({
            title: 'Commencé',
            category_id: 2,
            read_status: 'in_progress',
            read_progress: 0.4,
          }),
          anItem({ title: 'Lu', category_id: 1, read_status: 'read' }),
          anItem({ title: 'Épingle', category_id: 1, read_status: 'read', is_pinned: true }),
          anItem({ title: 'Réservé', is_private: true, is_pinned: true }),
        ],
      },
    });
    await pressTab('library');
    const shelf = (name: string) =>
      inLibraryList().getByRole('button', { name: new RegExp(`^${name}, `) });
    await press(shelf('Dev'));

    for (const [name, held] of [
      ['À lire', ['En file', 'Nouveau', 'Réservé']],
      ['En cours', ['Commencé']],
      ['Épinglés', ['Épingle', 'Réservé']],
      ['À trier', ['En file', 'Réservé']],
      ['Tous les éléments', ['Commencé', 'En file', 'Épingle', 'Lu', 'Nouveau', 'Réservé']],
    ] as const) {
      await press(shelf(name));
      expect(title()).toBe(name);
      expect(listedTitles().sort((a, b) => a.localeCompare(b, 'fr'))).toEqual(held);

      await goBack();
      expect(app.pathname()).toBe('/library');
      expect(shelf('Dev').props.accessibilityState).toEqual({ expanded: true });
      expect(shelf('Java & Spring')).toBeVisible();
    }
  });

  test('A link to the list opens it over the shelves', async () => {
    const app = await renderApp({
      content: { items: [anItem({ title: 'Tarte' })] },
      initialUrl: '/list',
    });
    expect(shownTab()).toBe('library');
    expect(title()).toBe('Tous les éléments');
    expect(listedTitles()).toEqual(['Tarte']);

    await goBack();

    expect(app.pathname()).toBe('/library');
    expect(inLibraryList().getByText('Catégories')).toBeVisible();
  });

  test('A link to the list starts afresh while the app runs', async () => {
    const app = await showList(
      {
        content: {
          categories: [DEV],
          items: [
            anItem({ title: 'Kubernetes', category_id: 1, is_pinned: true }),
            anItem({ title: 'Tarte' }),
          ],
        },
      },
      DEV_PAGE,
    );
    await toggle('Épinglés');
    await search('kube');
    await goBack();

    await act(async () => router.navigate('/list'));
    await settle();

    expect(app.pathname()).toBe('/list');
    expect(title()).toBe('Tous les éléments');
    expect(listedTitles().sort()).toEqual(['Kubernetes', 'Tarte']);
    expect(activeFilters()).toEqual([]);
    expect(list().queryByText(/résultat/)).toBeNull();
  });

  test('A list opened twice is stacked once', async () => {
    const app = await renderApp({ content: { items: [anItem({ title: 'Tarte' })] } });

    await openList(ALL);
    await openList(ALL);

    expect(shownTab()).toBe('library');
    expect(app.pathname()).toBe('/list');
    expect(title()).toBe('Tous les éléments');
    expect(listedTitles()).toEqual(['Tarte']);
    await goBack();
    expect(app.pathname()).toBe('/library');
  });

  test('a list opened over a screen leaves it as it was, and is stacked once', async () => {
    const october = Date.parse('2025-10-01T00:00:00+02:00');
    const period: ListScope = {
      kind: 'period',
      title: 'Octobre 2025',
      from: october,
      before: Date.parse('2025-11-01T00:00:00+01:00'),
    };
    const tarte = anItem({ title: 'Tarte', created_at: '2025-10-12T10:00:00+02:00' });
    const app = await renderApp({ content: { items: [tarte, anItem({ title: 'Go' })] } });
    await pressTab('library');
    // A fiche, for want of « Plonger ».
    await act(async () => router.push(`/item/${tarte.id}`));
    await settle();
    expect(app.pathname()).toBe(`/item/${tarte.id}`);

    await openList(period, { over: true });
    await openList(period, { over: true });

    expect(app.pathname()).toBe('/list');
    expect(title()).toBe('Octobre 2025');
    expect(listedTitles()).toEqual(['Tarte']);
    await goBack();
    expect(app.pathname()).toBe(`/item/${tarte.id}`);
    await goBack();
    expect(app.pathname()).toBe('/library');

    // What was pressed twice leaves nothing to the next list.
    await act(async () => router.navigate('/list'));
    await settle();
    expect(title()).toBe('Tous les éléments');
    expect(listedTitles().sort()).toEqual(['Go', 'Tarte']);
  });

  test('its bar holds « Capturer » then « Filtrer », and no « Réglages »', async () => {
    const app = await showList({ content: { items: [anItem()] } });

    expect(
      list()
        .getAllByRole('button', { name: /^(Capturer|Filtrer|Réglages)$/ })
        .map((shown) => shown.props.accessibilityLabel),
    ).toEqual(['Capturer', 'Filtrer']);
    await press(list().getByRole('button', { name: 'Capturer' }));
    expect(app.pathname()).toBe('/capture');
  });
});

describe('The page of a category says what the category is', () => {
  const TECH = aCategory(9, 'Tech');
  const summary = () => list().getByTestId('page-summary');

  test('The page of a subcategory shows its path and its number', async () => {
    await showList(
      {
        content: {
          categories: [
            JAVA,
            aCategory(1, 'Dev', { parent_id: 9, icon: 'code', display_icon: 'code' }),
            TECH,
          ],
          items: [
            anItem({ category_id: 1 }),
            anItem({ category_id: 2 }),
            anItem({ category_id: 2, is_private: true }),
          ],
        },
      },
      DEV_PAGE,
    );

    expect(title()).toBe('Dev');
    expect(list().getByLabelText('Tech · 3 éléments')).toBeVisible();
    expect(categoryIconIn(summary())?.symbol).toBe('chevron.left.forwardslash.chevron.right');
  });

  test('The page says no number before it is read', async () => {
    const copy = heldCopy();
    await renderApp({
      content: { categories: [CUISINE], items: [anItem({ category_id: 3 })] },
      openDb: copy.openDb,
    });
    copy.hold();

    await openList(CUISINE_PAGE);
    expect(title()).toBe('Cuisine');
    expect(list().queryByText(/élément/)).toBeNull();
    // Its room is kept: what is below will not move.
    const room = list().getByTestId('page-summary', { includeHiddenElements: true });
    expect(isHiddenFromAccessibility(room)).toBe(true);
    const drawn = room.queryAll((node) => node.props.testID === 'category-icon');
    expect(drawn).toHaveLength(1);

    copy.release();
    await settle();
    expect(list().getByLabelText('1 élément')).toBeVisible();
    expect(isHiddenFromAccessibility(summary())).toBe(false);
  });

  test('The page of a root has no path', async () => {
    await showList(
      { content: { categories: [CUISINE], items: [anItem({ category_id: 3 })] } },
      CUISINE_PAGE,
    );

    expect(list().getByLabelText('1 élément')).toBeVisible();
    expect(list().queryByLabelText(/ · 1 élément/)).toBeNull();
  });

  test('The page follows its category', async () => {
    const item = anItem({ title: 'Tarte', category_id: 3 });
    const app = await showList(
      { content: { categories: [CUISINE, DEV], items: [item] } },
      CUISINE_PAGE,
    );
    expect(title()).toBe('Cuisine');

    await app.syncs({ categories: [aCategory(3, 'Recettes')] });
    expect(title()).toBe('Recettes');
    expect(listedTitles()).toEqual(['Tarte']);

    await app.syncs({ deletedCategories: [3], items: [{ ...item, category_id: 1 }] }, 'T10');
    expect(title()).toBe('Recettes');
    expect(list().getByText('Rien ici')).toBeVisible();
    expect(listedTitles()).toEqual([]);
  });
});

test('On the page of another category a row keeps its main one', async () => {
  const item = anItem({
    title: 'Un agent pour son infra',
    site_name: 'spring.io',
    reading_minutes: null,
    category_id: 7,
    secondary_category_ids: [8],
  });
  await showList(
    {
      content: {
        categories: [
          aCategory(7, 'IA', { icon: 'code', display_icon: 'code' }),
          aCategory(8, 'Infra'),
        ],
        items: [item],
      },
    },
    { kind: 'category', id: 8, name: 'Infra', colour: '#3A5BC7' },
  );

  expect(within(list().getByTestId('page-summary')).getByLabelText('1 élément')).toBeVisible();
  const row = list().getByRole('button', { name: /^Un agent pour son infra, IA, / });
  expect(categoryIconIn(row)?.symbol).toBe('chevron.left.forwardslash.chevron.right');
  expect(within(row).getByText('IA · spring.io')).toBeVisible();
});

describe('The page of a category narrows to one of its subcategories', () => {
  const BOOT = aCategory(4, 'Spring Boot', { parent_id: 2 });
  const content = {
    categories: [BOOT, JAVA, DEV, aCategory(9, 'Tech')],
    items: [
      anItem({ title: 'Go', category_id: 1, created_at: '2026-11-04T09:00:00Z' }),
      anItem({ title: 'Records', category_id: 2, created_at: '2026-11-03T09:00:00Z' }),
      anItem({ title: 'Streams', category_id: 2, created_at: '2026-11-02T09:00:00Z' }),
      anItem({ title: 'Starter', category_id: 4, created_at: '2026-11-01T09:00:00Z' }),
    ],
  };
  const chips = () => list().getAllByTestId('subcategory');
  const texts = () => chips().map((chip) => inText(chip));
  const inText = (chip: ReturnType<typeof chips>[number]) =>
    chip.queryAll((node) => node.type === 'Text').map((node) => node.children.join(''))[0];
  const selected = () =>
    chips()
      .filter((chip) => chip.props.accessibilityState.selected)
      .map(inText);

  test('A subcategory narrows the page', async () => {
    const app = await showList({ content }, DEV_PAGE);
    expect(texts()).toEqual(['Tout', 'Java & Spring 3']);
    expect(selected()).toEqual(['Tout']);

    await press(list().getByRole('button', { name: 'Java & Spring, 3 éléments' }));
    expect(listedTitles()).toEqual(['Records', 'Streams', 'Starter']);
    expect(list().getByLabelText('3 éléments')).toBeVisible();
    expect(selected()).toEqual(['Java & Spring 3']);
    expect(title()).toBe('Dev');

    await press(list().getByRole('button', { name: 'Tout, 4 éléments' }));
    expect(listedTitles()).toEqual(['Go', 'Records', 'Streams', 'Starter']);
    expect(list().getByLabelText('4 éléments')).toBeVisible();
    expect(texts()).toEqual(['Tout', 'Java & Spring 3']);
    expect(title()).toBe('Dev');

    // In the order of the shelves: two arranged, then one that arrived since.
    await app.syncs({
      categories: [
        aCategory(6, 'Bases de données', { parent_id: 1 }),
        aCategory(5, 'Go', { parent_id: 1, position: 2 }),
        { ...JAVA, position: 1 },
      ],
    });
    expect(texts()).toEqual(['Tout', 'Java & Spring 3', 'Go 0', 'Bases de données 0']);
  });

  test('the row scrolls sideways, and wraps at the accessibility sizes', async () => {
    await showList({ content }, DEV_PAGE);
    const row = () => list().getByTestId('subcategories');

    await setFontScale(1);
    expect(row().props.horizontal).toBe(true);
    await setFontScale(3.571);
    expect(row().props.horizontal).toBeUndefined();
    expect(styleOf(row())).toMatchObject({ flexDirection: 'row', flexWrap: 'wrap' });
    // Higher than their target, the chips of two lines would touch.
    expect(styleOf(row()).gap).toBe(tokens.spacing.sm);
  });

  test('A category without subcategory has no row', async () => {
    await showList(
      { content: { categories: [CUISINE], items: [anItem({ category_id: 3 })] } },
      CUISINE_PAGE,
    );

    expect(list().queryByText('Tout')).toBeNull();
  });

  test('A subcategory moved away gives way to the whole category', async () => {
    const app = await showList(
      {
        content: {
          ...content,
          categories: [...content.categories, aCategory(5, 'Go', { parent_id: 1 })],
        },
      },
      DEV_PAGE,
    );
    await press(list().getByRole('button', { name: /^Java & Spring, / }));
    expect(listedTitles()).toHaveLength(3);

    await app.syncs({ categories: [aCategory(2, 'Java & Spring', { parent_id: 9 })] });

    expect(selected()).toEqual(['Tout']);
    expect(listedTitles()).toEqual(['Go']);
    expect(list().getByLabelText('1 élément')).toBeVisible();
  });
});

describe('A list is cut in bands by date', () => {
  const WEDNESDAY = '2026-12-16T10:00:00+01:00';
  const at = (name: string, created: string, overrides: Partial<Item> = {}) =>
    anItem({ title: name, created_at: new Date(created).toISOString(), ...overrides });

  test('The bands follow the calendar', async () => {
    await showList({
      now: WEDNESDAY,
      content: {
        items: [
          at('Réveillon', '2025-12-24T10:00:00+01:00'),
          at('Dimanche', '2026-12-13T23:59:00+01:00'),
          at('Épinglé', '2026-10-05T10:00:00+02:00', { is_pinned: true }),
          at('Lundi', '2026-12-14T00:00:00+01:00'),
          at('Novembre', '2026-11-30T10:00:00+01:00'),
        ],
      },
    });

    expect(shownBands()).toEqual([
      { title: 'Épinglés', count: 1, items: ['Épinglé'] },
      { title: 'Cette semaine', count: 1, items: ['Lundi'] },
      { title: 'Plus tôt en décembre', count: 1, items: ['Dimanche'] },
      { title: 'Novembre', count: 1, items: ['Novembre'] },
      { title: 'Décembre 2025', count: 1, items: ['Réveillon'] },
    ]);
    expect(inLibraryList().getByRole('header', { name: 'Épinglés, 1 élément' })).toBeVisible();
  });

  test('A week that started in the month before takes its days', async () => {
    await showList({
      now: '2026-12-03T10:00:00+01:00',
      content: {
        items: [
          at('Dimanche', '2026-11-29T10:00:00+01:00'),
          at('Mercredi', '2026-12-02T10:00:00+01:00'),
          at('Lundi', '2026-11-30T10:00:00+01:00'),
        ],
      },
    });

    expect(shownBands()).toEqual([
      { title: 'Cette semaine', count: 2, items: ['Mercredi', 'Lundi'] },
      { title: 'Novembre', count: 1, items: ['Dimanche'] },
    ]);
  });

  test('The bands follow midnight', async () => {
    await showList({
      now: '2026-12-20T23:58:30+01:00',
      content: { items: [at('Dimanche', '2026-12-20T18:00:00+01:00')] },
    });
    expect(shownBands()).toEqual([{ title: 'Cette semaine', count: 1, items: ['Dimanche'] }]);

    await settle(90_000);
    // The title before folds.
    await settle();

    expect(shownBands()).toEqual([
      { title: 'Plus tôt en décembre', count: 1, items: ['Dimanche'] },
    ]);
  });

  test('A band counts the items not listed yet', async () => {
    await showList({ now: WEDNESDAY, content: { items: numbered(120) } });

    const [november, ...others] = shownBands();
    expect(november).toMatchObject({ title: 'Novembre', count: 120 });
    expect(november?.items.length).toBeLessThan(120);
    expect(others).toEqual([]);
  });

  test('À trier does not put the pinned items first', async () => {
    const items = [
      at('Ancien', '2026-12-14T10:00:00+01:00', { is_pinned: true }),
      at('Récent', '2026-12-15T10:00:00+01:00'),
    ];
    await showList({ now: WEDNESDAY, content: { items } }, UNSORTED);
    const expected = [{ title: 'Cette semaine', count: 2, items: ['Récent', 'Ancien'] }];
    expect(title()).toBe('À trier');
    expect(shownBands()).toEqual(expected);

    await openList(ALL);
    expect(shownBands().map((band) => band.title)).toEqual(['Épinglés', 'Cette semaine']);
    await toggle('À trier');

    expect(shownBands()).toEqual(expected);
  });

  test('A search has no bands', async () => {
    await showList({
      content: {
        items: [
          at('Pain au levain, levain dur et levain liquide', '2026-11-01T10:00:00Z'),
          at('Le pain de la semaine et son levain', '2026-11-02T10:00:00Z', { is_pinned: true }),
        ],
      },
    });
    expect(shownBands()).toHaveLength(2);

    await search('levain');

    expect(listedTitles()).toEqual(['Pain au levain', 'Le pain de la semaine et son levain']);
    expect(shownBands()).toEqual([]);
  });

  test('a search leaves above its first row the gap a band has above it', async () => {
    await showList({ content: { items: [at('Levain', '2026-11-03T10:00:00Z')] } });
    const above = () => styleOf(inLibraryList().getByTestId('list-header')).paddingBottom;
    expect(styleOf(inLibraryList().getByTestId('band')).paddingTop).toBe(tokens.spacing.lg);
    expect(above()).toBe(0);

    await search('levain');
    expect(listedTitles()).toEqual(['Levain']);
    expect(above()).toBe(tokens.spacing.lg);
  });

  test('a surface has its corners at its first and its last rows', async () => {
    await showList({
      content: {
        items: [at('Un', '2026-11-03T10:00:00Z'), at('Deux', '2026-11-02T10:00:00Z')],
      },
    });
    const corners = (name: string) => {
      const { borderTopLeftRadius, borderBottomLeftRadius } = styleOf(
        inLibraryList().getByRole('button', { name: new RegExp(`^${name}, `) }),
      );
      return [borderTopLeftRadius, borderBottomLeftRadius];
    };

    expect(corners('Un')).toEqual([tokens.radius.card, 0]);
    expect(corners('Deux')).toEqual([0, tokens.radius.card]);
  });
});

describe('A list grows with the scrolling and follows the syncs', () => {
  test('a surface is not closed while more items are to come', async () => {
    const copy = heldCopy();
    await showList({ content: { items: numbered(120) }, openDb: copy.openDb });
    copy.hold();
    await drawAll();

    expect(listedTitles()).toEqual(titles(50));
    const last = inLibraryList().getByRole('button', { name: /^Élément 50, / });
    expect(styleOf(last)).toMatchObject({ borderBottomLeftRadius: 0, borderBottomRightRadius: 0 });
    copy.release();
  });

  test('Scrolling lists the next items', async () => {
    await showList({ content: { items: numbered(120) } });

    await scrollDown();

    expect(listedTitles()).toEqual(titles(120));
  });

  test('cancelling a search never typed keeps the items listed', async () => {
    await showList({ content: { items: numbered(120) } });
    await scrollDown(80);
    const listed = listedTitles().length;
    expect(listed).toBeGreaterThanOrEqual(80);

    await search('');

    expect(listedTitles()).toHaveLength(listed);
  });

  test('reaching the end while the list is read again lists the next items', async () => {
    const copy = heldCopy();
    const app = await showList({ content: { items: numbered(120) }, openDb: copy.openDb });
    copy.hold();
    await app.syncs({ items: [anItem({ created_at: '2026-01-01T10:00:00Z', title: 'Vieux' })] });

    // The end is reached once, during the read, and iOS says it once.
    await scrollDown();
    expect(listedTitles()).toEqual(titles(50));
    copy.release();
    await settle();
    await drawAll();

    expect(listedTitles().length).toBeGreaterThan(50);
  });

  test('A sync updates the list without repeating an item', async () => {
    const items = numbered(120);
    const app = await showList({ content: { items }, now: '2026-12-03T10:00:00+01:00' });
    await scrollDown(100);
    expect(listedTitles().slice(0, 100)).toEqual(titles(100));
    const named = (name: string) => items.find((item) => item.title === name) ?? anItem();

    await app.syncs({
      items: [
        anItem({ title: 'Tout neuf', created_at: '2026-12-01T10:00:00Z' }),
        { ...named('Élément 60'), is_pinned: true },
      ],
      deletedItems: [named('Élément 40').id],
    });
    await scrollDown();

    const others = titles(120).filter((name) => !['Élément 40', 'Élément 60'].includes(name));
    // 30 November 2026 is the Monday of that week.
    expect(shownBands()).toEqual([
      { title: 'Épinglés', count: 1, items: ['Élément 60'] },
      { title: 'Cette semaine', count: 119, items: ['Tout neuf', ...others] },
    ]);
  });
});

describe("A row opens the item's fiche", () => {
  test('A row opens the fiche of its item', async () => {
    const fiche = techArticleFiche();
    const item = anAnalysedItem(fiche, { title: 'Virtual threads' });
    const opened = {
      ...item,
      read_status: 'in_progress',
      read_progress_at: '2026-12-03T09:00:00Z',
    } as const;
    const app = await showList({
      content: { items: [item] },
      server: (server) => {
        server.answer(answers.page(lastPage({}, 'T2')));
        server.fallback = () => answers.page(lastPage({ items: [opened] }, 'T3'));
      },
      writes: (writes) => {
        writes.fallback = () => writeAnswers.ok(opened);
      },
    });

    await press(inLibraryList().getByRole('button', { name: /^Virtual threads, .*à lire$/ }));
    expect(app.pathname()).toBe(`/item/${item.id}`);
    expect(list().getByText(plain(fiche.tldr))).toBeVisible();

    await goBack();
    expect(app.pathname()).toBe('/list');
    expect(title()).toBe('Tous les éléments');
    expect(
      inLibraryList().getByRole('button', { name: /^Virtual threads, .*, lu$/ }),
    ).toBeVisible();
  });
});

describe('The search is local and follows the typing', () => {
  test('Typing searches the copy', async () => {
    const app = await showList({
      content: {
        items: [anItem({ title: 'Kubernetes en production' }), anItem({ title: 'Tarte tatin' })],
      },
    });
    const sent = app.server.requests.length + app.health.requests.length;

    await search('kube');

    expect(listedTitles()).toEqual(['Kubernetes en production']);
    expect(list().getByText('1 résultat')).toBeVisible();
    expect(list().getByText('Kube')).toBeVisible();
    expect(app.server.requests.length + app.health.requests.length).toBe(sent);
  });

  test('Clearing the search lists everything', async () => {
    await showList(
      {
        content: {
          categories: [DEV],
          items: [
            anItem({ title: 'Kubernetes', category_id: 1, created_at: '2026-11-02T09:00:00Z' }),
            anItem({ title: 'Go', category_id: 1, created_at: '2026-10-01T09:00:00Z' }),
            anItem({ title: 'Tarte tatin' }),
          ],
        },
      },
      DEV_PAGE,
    );
    await search('kube');
    expect(listedTitles()).toEqual(['Kubernetes']);
    expect(shownBands()).toEqual([]);

    for (const text of ['', '  ']) {
      await search(text);
      expect(shownBands()).toEqual([
        { title: 'Novembre', count: 1, items: ['Kubernetes'] },
        { title: 'Octobre', count: 1, items: ['Go'] },
      ]);
      expect(list().queryByText(/résultat/)).toBeNull();
    }
  });

  test('The previous list stays while a search is read', async () => {
    const copy = heldCopy();
    await showList({
      content: { items: [anItem({ title: 'Kubernetes' }), anItem({ title: 'Tarte tatin' })] },
      openDb: copy.openDb,
    });
    copy.hold();

    await search('kube');
    await settle(500);
    expect(list().queryByText('Aucun résultat')).toBeNull();
    expect(listedTitles().sort()).toEqual(['Kubernetes', 'Tarte tatin']);

    copy.release();
    await settle(50);
    expect(listedTitles()).toEqual(['Kubernetes']);
  });
});

describe('The filters are in one sheet and combine', () => {
  test('Filters combine', async () => {
    await showList({
      content: {
        items: [
          anItem({ title: 'Tarte', is_pinned: true, content_type: 'recipe' }),
          anItem({ title: 'Soupe', content_type: 'recipe' }),
          anItem({ title: 'Kubernetes', is_pinned: true }),
        ],
        contentTypes: [RECIPE],
      },
    });

    await openFilters();
    await press(button('Épinglés'));
    await press(button('Type, Tous'));
    await press(button(/^Recette, /));
    // Back to the first step, which says what was chosen.
    await press(button('Filtrer'));
    expect(screen.getByRole('button', { name: 'Épinglés', selected: true })).toBeTruthy();
    expect(button('Type, Recette')).toBeTruthy();
    await closeFilters();

    expect(listedTitles()).toEqual(['Tarte']);
    expect(activeFilters()).toEqual(['Épinglés', 'Recette']);
  });

  test('A filter combines with the page and the search', async () => {
    const of = (category_id: number, name: string) => [
      anItem({ title: `Kubernetes tuto ${name}`, category_id, content_type: 'tutorial' }),
      anItem({ title: `Kubernetes ${name}`, category_id }),
      anItem({ title: `Autre tuto ${name}`, category_id, content_type: 'tutorial' }),
    ];
    await showList(
      {
        content: {
          categories: [DEV, CUISINE],
          contentTypes: [TUTO],
          items: [...of(1, 'dev'), ...of(3, 'cuisine')],
        },
      },
      DEV_PAGE,
    );

    await choose('Type', /^Tuto, /);
    await search('kube');

    expect(listedTitles()).toEqual(['Kubernetes tuto dev']);
  });

  test('during a search, when iOS hides the bar, « Filtrer » is above the list', async () => {
    const app = await showList({ content: { items: [anItem({ title: 'Kubernetes' })] } });
    const chip = () => inLibraryList().queryByRole('button', { name: 'Filtrer' });
    expect(chip()).toBeNull();

    await search('kube');
    await press(chip()!);
    expect(app.pathname()).toBe('/filter');
    await press(button('Épinglés'));
    await closeFilters();

    expect(activeFilters()).toEqual(['Épinglés']);
    expect(listedTitles()).toEqual([]);
  });

  test('Reading statuses replace each other', async () => {
    await showList({
      content: {
        items: [
          anItem({ title: 'Tarte' }),
          anItem({ title: 'Soupe', read_status: 'in_progress', read_progress: 0.4 }),
          anItem({ title: 'Pain', read_status: 'read' }),
        ],
      },
    });
    await toggle('À lire');
    expect(listedTitles()).toEqual(['Tarte']);

    await openFilters();
    await press(button('En cours'));
    const selected = () =>
      ['À lire', 'En cours', 'Lu'].filter(
        (name) => screen.queryByRole('button', { name, selected: true }) !== null,
      );
    expect(selected()).toEqual(['En cours']);
    expect(listedTitles()).toEqual(['Soupe']);

    await press(button('En cours'));
    expect(selected()).toEqual([]);
    await closeFilters();
    expect(activeFilters()).toEqual([]);
    expect(listedTitles()).toHaveLength(3);
  });

  test('Lu holds the fiches left in the middle too', async () => {
    await showList({
      content: {
        items: [
          anItem({ title: 'Tarte' }),
          anItem({ title: 'Soupe', read_status: 'in_progress', read_progress: 0.45 }),
          anItem({ title: 'Riz', read_status: 'in_progress', read_progress: 0 }),
          anItem({ title: 'Pain', read_status: 'read', read_progress: 1 }),
        ],
      },
    });
    const listed = () => listedTitles().sort((a, b) => a.localeCompare(b, 'fr'));

    await toggle('Lu');
    expect(listed()).toEqual(['Pain', 'Riz', 'Soupe']);

    await toggle('En cours');
    expect(listed()).toEqual(['Soupe']);
  });

  test('A category includes its subcategories', async () => {
    await showList({
      content: {
        items: [
          anItem({ title: 'Go', category_id: 1, created_at: '2026-11-03T09:00:00Z' }),
          anItem({ title: 'Spring', category_id: 2, created_at: '2026-11-02T09:00:00Z' }),
          anItem({ title: 'Tarte', category_id: 3, created_at: '2026-11-01T09:00:00Z' }),
        ],
        categories: [DEV, JAVA, CUISINE],
      },
    });

    await choose('Catégorie', /^Dev, /);

    expect(listedTitles()).toEqual(['Go', 'Spring']);
    expect(activeFilters()).toEqual(['Dev']);
  });

  test('Several tags are all required', async () => {
    await showList({
      content: {
        items: [
          anItem({ title: 'Les deux', tag_ids: [1, 2] }),
          anItem({ title: 'Un seul', tag_ids: [1] }),
        ],
        tags: [aTag(1, 'kubernetes'), aTag(2, 'helm')],
      },
    });

    await choose('Tags', /^kubernetes/, /^helm/);

    expect(listedTitles()).toEqual(['Les deux']);
    expect(activeFilters()).toEqual(['kubernetes', 'helm']);
    await openFilters();
    expect(button('Tags, kubernetes, helm')).toBeTruthy();
  });

  test('A sheet clears its filters', async () => {
    await showList(
      {
        content: {
          categories: [DEV, CUISINE],
          contentTypes: [TUTO],
          tags: [aTag(1, 'helm')],
          items: [
            anItem({ title: 'Kubernetes', category_id: 1 }),
            anItem({ title: 'Kubectl', category_id: 3 }),
            anItem({ title: 'Go', category_id: 1 }),
          ],
        },
      },
      DEV_PAGE,
    );
    await search('kube');
    await choose('Type', /^Tuto, /);
    await choose('Tags', /^helm, /);
    expect(activeFilters()).toEqual(['Tuto', 'helm']);
    expect(listedTitles()).toEqual([]);

    await openFilters();
    await press(button('Effacer'));
    expect(button('Type, Tous')).toBeTruthy();
    expect(button('Tags, Aucun')).toBeTruthy();
    await closeFilters();

    expect(activeFilters()).toEqual([]);
    expect(title()).toBe('Dev');
    expect(listedTitles()).toEqual(['Kubernetes']);
  });

  test('A sheet without choice says so', async () => {
    await showList({ content: { items: [anItem()] } });

    for (const [kind, nothing] of [
      ['Tags', 'Aucun tag'],
      ['Type', 'Aucun type'],
      ['Catégorie', 'Aucune catégorie'],
    ] as const) {
      await openChoices(kind);
      expect(screen.getByText(nothing)).toBeVisible();
      await closeFilters();
    }
  });

  test('a double press on « Filtrer » opens its sheet once', async () => {
    const app = await showList({ content: { items: [anItem()] } });
    const filter = list().getByRole('button', { name: 'Filtrer' });
    const event = { nativeEvent: {}, persist: () => undefined, stopPropagation: () => undefined };

    await act(async () => {
      filter.props.onClick(event);
      filter.props.onClick(event);
    });
    await settle(50);
    expect(app.pathname()).toBe('/filter');
    await closeFilters();

    expect(app.pathname()).toBe('/list');
  });
});

describe('The sheet offers nothing the page already is', () => {
  test('Each page leaves out what it names', async () => {
    const content = {
      categories: [DEV],
      contentTypes: [RECIPE],
      tags: [aTag(8, 'helm'), aTag(9, 'nas')],
      items: [anItem({ title: 'Kubernetes', category_id: 1, tag_ids: [8, 9] })],
    };
    const everything = [
      'Épinglés',
      'À lire',
      'En cours',
      'Lu',
      'À trier',
      'Catégorie, Toutes',
      'Type, Tous',
      'Tags, Aucun',
    ];
    const without = (...names: string[]) => everything.filter((name) => !names.includes(name));
    const offered = () =>
      screen
        .getByTestId('filter-sheet')
        .queryAll((node) => node.props.accessibilityRole === 'button')
        .map((node) => node.props.accessibilityLabel);
    const helm: ListScope = { kind: 'tag', id: 8, name: 'helm' };
    const week: ListScope = { kind: 'period', title: 'Cette semaine', from: 0, before: null };
    await renderApp({ content });

    for (const [scope, expected] of [
      [DEV_PAGE, without('À trier', 'Catégorie, Toutes')],
      [{ kind: 'type', id: 'recipe', name: 'Recette' }, without('Type, Tous')],
      [helm, everything],
      [{ kind: 'toRead' }, without('À lire', 'En cours', 'Lu')],
      [{ kind: 'inProgress' }, without('À lire', 'En cours', 'Lu')],
      [{ kind: 'pinned' }, without('Épinglés')],
      [UNSORTED, without('À trier', 'Catégorie, Toutes')],
      [week, everything],
      [ALL, everything],
    ] as const) {
      await openList(scope);
      await openFilters();
      expect([scope, offered()]).toEqual([scope, expected]);
      await press(button('Tags, Aucun'));
      const tags = scope === helm ? ['nas, 1 élément'] : ['helm, 1 élément', 'nas, 1 élément'];
      expect([scope, offered()]).toEqual([scope, tags]);
      await closeFilters();
    }

    // The results of the first screen.
    await goBack();
    await search('kube');
    await openFilters();
    expect(offered()).toEqual(everything);
  });
});

describe('What is active is written above the list and removed from there', () => {
  test('An active filter is removed from above the list', async () => {
    await showList(
      {
        content: {
          categories: [DEV],
          tags: [aTag(8, 'helm'), aTag(9, 'nas')],
          items: [
            anItem({ title: 'Les deux', category_id: 1, is_pinned: true, tag_ids: [8, 9] }),
            anItem({ title: 'Un seul', category_id: 1, is_pinned: true, tag_ids: [9] }),
            anItem({ title: 'Aucun', category_id: 1 }),
          ],
        },
      },
      DEV_PAGE,
    );
    await toggle('Épinglés');
    await choose('Tags', /^helm, /, /^nas, /);
    expect(activeFilters()).toEqual(['Épinglés', 'helm', 'nas']);
    expect(listedTitles()).toEqual(['Les deux']);

    await press(inLibraryList().getByRole('button', { name: 'helm' }));

    expect(activeFilters()).toEqual(['Épinglés', 'nas']);
    expect(listedTitles().sort()).toEqual(['Les deux', 'Un seul']);
  });

  test('The filters narrow the list of a period', async () => {
    const captured = (count: number, date: string, overrides: Partial<Item> = {}) =>
      Array.from({ length: count }, () =>
        anItem({ created_at: new Date(date).toISOString(), ...overrides }),
      );
    await showList(
      {
        now: '2026-12-16T10:00:00+01:00',
        content: {
          items: [
            ...captured(29, '2025-10-20T10:00:00+02:00'),
            ...captured(5, '2025-10-01T00:00:00+02:00', { is_pinned: true }),
            ...captured(3, '2025-11-01T00:00:00+01:00', { is_pinned: true }),
            ...captured(2, '2025-09-30T23:59:59+02:00', { is_pinned: true }),
          ],
        },
      },
      {
        kind: 'period',
        title: 'Octobre 2025',
        from: Date.parse('2025-10-01T00:00:00+02:00'),
        before: Date.parse('2025-11-01T00:00:00+01:00'),
      },
    );
    /** Each band by its title and the number it says, read or not yet. */
    const bands = () => shownBands().map((band) => [band.title, band.count]);
    const whole = [
      ['Épinglés', 5],
      ['Octobre 2025', 29],
    ];
    expect(title()).toBe('Octobre 2025');
    expect(bands()).toEqual(whole);
    expect(activeFilters()).toEqual([]);

    await toggle('Épinglés');

    expect(bands()).toEqual([['Épinglés', 5]]);
    expect(list().getByText('5 résultats')).toBeVisible();
    expect(activeFilters()).toEqual(['Épinglés']);

    await press(inLibraryList().getByRole('button', { name: 'Épinglés' }));

    expect(bands()).toEqual(whole);
    expect(activeFilters()).toEqual([]);
    expect(title()).toBe('Octobre 2025');
  });

  test('the lines of the filters do not touch at the accessibility sizes', async () => {
    await showList({ content: { items: [anItem({ title: 'Tarte', is_pinned: true })] } });
    await toggle('Épinglés');
    const between = () => styleOf(list().getByTestId('active-filter').parent!.parent!).rowGap;

    // The target of a chip is higher than its pill: the room is already there.
    await setFontScale(1);
    expect(between()).toBe(0);
    await setFontScale(2);
    expect(between()).toBe(tokens.spacing.sm);
  });

  test('A filter whose target disappeared is removable', async () => {
    const app = await showList({
      content: { items: [anItem({ title: 'Tarte', tag_ids: [1] })], tags: [aTag(1, 'helm')] },
    });
    await choose('Tags', /^helm/);
    expect(listedTitles()).toEqual(['Tarte']);

    await app.syncs({ deletedTags: [1] });
    expect(listedTitles()).toEqual([]);
    expect(activeFilters()).toEqual(['helm']);

    await press(inLibraryList().getByRole('button', { name: 'helm' }));

    expect(listedTitles()).toEqual(['Tarte']);
    expect(activeFilters()).toEqual([]);
  });

  test('Filters stay when the tab changes', async () => {
    await showList({
      content: { items: [anItem({ title: 'Tarte', is_pinned: true }), anItem({ title: 'Go' })] },
    });
    await toggle('Épinglés');

    await pressTab('today');
    await pressTab('library');

    expect(activeFilters()).toEqual(['Épinglés']);
    expect(listedTitles()).toEqual(['Tarte']);
  });

  test('Another list starts without filter', async () => {
    await showList(
      {
        content: {
          categories: [DEV, CUISINE],
          items: [
            anItem({ title: 'Kubernetes', category_id: 1, is_pinned: true }),
            anItem({ title: 'Tarte', category_id: 3, created_at: '2026-11-02T09:00:00Z' }),
            anItem({ title: 'Soupe', category_id: 3, created_at: '2026-11-01T09:00:00Z' }),
          ],
        },
      },
      DEV_PAGE,
    );
    await toggle('Épinglés');
    await search('kube');
    expect(listedTitles()).toEqual(['Kubernetes']);

    await goBack();
    await openList(CUISINE_PAGE);

    expect(title()).toBe('Cuisine');
    expect(listedTitles()).toEqual(['Tarte', 'Soupe']);
    expect(activeFilters()).toEqual([]);
    expect(list().getByLabelText('2 éléments')).toBeVisible();
  });
});

describe('A change of what is listed goes back to the top', () => {
  const HEADER = 166;

  /** A list scrolled down under a native header of `HEADER` points, its commands forgotten. */
  async function showScrolled(scope: ListScope = DEV_PAGE) {
    const app = await showList(
      {
        content: {
          items: numbered(60).map((item, i) => ({
            ...item,
            category_id: i % 3 === 0 ? 2 : 1,
            is_pinned: i % 2 === 0,
          })),
          categories: [DEV, JAVA],
        },
      },
      scope,
    );
    await setHeaderHeight(HEADER);
    await scrollTo(2_000);
    scrollCommands();
    return app;
  }
  const toTop = { animated: false, y: -HEADER };
  const listCommands = () =>
    scrollCommands().filter((command) => command !== null && 'y' in Object(command));

  test('its top is under the native header, not at zero', async () => {
    await showScrolled(ALL);
    expect(list().getByTestId('library-list').props.scrollToOverflowEnabled).toBe(true);

    await search('élément');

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
    await search('élément 2');
    expect(listCommands()).toEqual([toTop]);

    await openFilters();
    await scrollTo(500);
    scrollCommands();
    await press(button('Épinglés'));
    expect(listCommands()).toEqual([toTop]);
    await closeFilters();

    await scrollTo(500);
    scrollCommands();
    await press(list().getByRole('button', { name: /^Java & Spring, / }));
    expect(listCommands()).toEqual([toTop]);
  });

  test('The large title unfolds again after a change of the filters', async () => {
    // Shown with its title unfolded, then scrolled until it folds.
    await showScrolled();
    const FOLDED = 116;
    await setHeaderHeight(FOLDED);
    scrollCommands();

    await openFilters();
    await press(button('Épinglés'));
    // Never to minus the folded height: iOS would stop there, the title left in the bar.
    expect(listCommands()).toEqual([toTop]);
    // iOS unfolds it and pushes the content down by as much: once more to the top.
    await setHeaderHeight(HEADER);
    expect(listCommands()).toEqual([toTop]);
    await setHeaderHeight(HEADER);
    expect(listCommands()).toEqual([]);
  });

  test('A search goes back to the top of the bar iOS shows while it is typed', async () => {
    await showScrolled();
    // Typed, the search moves into the bar and the large title leaves it: a shorter bar.
    const SEARCHING = 100;
    const toSearchTop = { animated: false, y: -SEARCHING };

    await search('élément');
    await setHeaderHeight(SEARCHING);
    await scrollTo(-SEARCHING);
    scrollCommands();
    // At the top of the results: nothing is sent, no void opens above them.
    await search('élément 1');
    expect(listCommands()).toEqual([]);
    await scrollTo(500);
    await search('élément 2');
    expect(listCommands()).toEqual([toSearchTop]);
    // Nothing more once the bar has its height again.
    await setHeaderHeight(SEARCHING);
    expect(listCommands()).toEqual([]);
    // The text erased, the field still open: the bar is still short, and the top is under it, no
    // void above the list.
    await scrollTo(500);
    scrollCommands();
    await search('');
    expect(listCommands()).toEqual([toSearchTop]);
  });

  test('A sync does not move the list', async () => {
    const app = await showScrolled(ALL);

    await app.syncs({ items: [anItem({ title: 'Tout neuf' })] });

    expect(listCommands()).toEqual([]);
  });

  test('« Annuler » without having typed does not move the list', async () => {
    await showScrolled(ALL);

    // iOS tells of an empty text.
    await search('');

    expect(listCommands()).toEqual([]);
  });
});

describe('The sheets list the choices with their counts', () => {
  const rows = () =>
    screen
      .getByTestId('filter-sheet')
      .queryAll((node) => node.props.accessibilityRole === 'button');
  const labels = () => rows().map((row) => row.props.accessibilityLabel);

  test('The category sheet lists the tree with counts', async () => {
    const app = await showList({
      content: {
        items: [anItem({ category_id: 2 }), anItem({ category_id: 1 }), anItem({ category_id: 2 })],
        categories: [JAVA, { ...CUISINE, status: 'proposed' }, DEV],
      },
    });

    await openChoices('Catégorie');

    expect(labels()).toEqual([
      'Cuisine, 0 élément',
      'Dev, 3 éléments',
      'Java & Spring, dans Dev, 2 éléments',
    ]);
    expect(screen.getByText('3')).toBeVisible();
    expect(screen.getByText('2')).toBeVisible();

    // The sheet follows a sync.
    await app.syncs({ items: [anItem({ category_id: 3 })] });
    expect(labels()[0]).toBe('Cuisine, 1 élément');
  });

  test('The category sheet tells apart two categories of the same name', async () => {
    await showList({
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

    await openChoices('Catégorie');

    expect(labels()).toEqual([
      'Maison, 0 élément',
      'Outils, dans Maison, 0 élément',
      'Tech, 0 élément',
      'Dev, dans Tech, 0 élément',
      'Outils, dans Tech › Dev, 0 élément',
    ]);
    expect(screen.getAllByText('Outils')).toHaveLength(2);
  });

  test('the category choice sets every level in further than its parent', async () => {
    await showList({
      content: {
        items: [
          anItem({ title: 'Go', category_id: 1 }),
          anItem({ title: 'Spring', category_id: 2 }),
        ],
        categories: [JAVA, aCategory(1, 'Dev', { parent_id: 9 }), aCategory(9, 'Tech')],
      },
    });
    await openChoices('Catégorie');

    const { lg, sm } = tokens.spacing;
    expect(rows().map((row) => styleOf(row).paddingLeft)).toEqual([lg, lg + sm, lg + 2 * sm]);

    await press(button(/^Java & Spring, /));
    await closeFilters();
    expect(listedTitles()).toEqual(['Spring']);
  });
});

describe('The results are counted', () => {
  test('The count follows the filters', async () => {
    const inDev = { category_id: 1 };
    await showList({
      content: {
        categories: [DEV],
        items: [
          anItem({ ...inDev, is_pinned: true }),
          anItem(inDev),
          anItem({ ...inDev, is_pinned: true }),
        ],
      },
    });
    expect(listedTitles()).toHaveLength(3);
    // The bands have their own numbers; nothing else counts.
    expect(list().queryByText(/résultat|élément/)).toBeNull();

    await toggle('Épinglés');
    expect(list().getByText('2 résultats')).toBeVisible();

    await openList(DEV_PAGE);
    expect(list().getByLabelText('3 éléments')).toBeVisible();
    expect(list().queryByText(/résultat/)).toBeNull();

    await toggle('Épinglés');
    expect(list().getByLabelText('2 résultats')).toBeVisible();
    expect(list().queryByLabelText('3 éléments')).toBeNull();
  });
});

describe('An empty list says why', () => {
  test('No result says why', async () => {
    await showList({ content: { items: [anItem({ title: 'Tarte' })] } });

    await search('zanzibar');
    expect(list().getByText('Aucun résultat')).toBeVisible();
    expect(list().getByText('Aucun élément ne contient tous ces mots.')).toBeVisible();

    await search('');
    await toggle('Épinglés');
    expect(list().getByText('Aucun résultat')).toBeVisible();
    expect(list().getByText('Aucun élément ne correspond à ces filtres.')).toBeVisible();

    await search('zanzibar');
    expect(list().getByText('Aucun résultat')).toBeVisible();
    expect(
      list().getByText('Aucun élément ne contient tous ces mots avec ces filtres.'),
    ).toBeVisible();
  });

  test('Retirer les filtres clears everything', async () => {
    await showList(
      { content: { categories: [DEV], items: [anItem({ title: 'Go', category_id: 1 })] } },
      DEV_PAGE,
    );
    await toggle('Épinglés');
    await search('zanzibar');
    const before = searchCommands().length;

    await press(list().getByRole('button', { name: 'Retirer les filtres' }));

    expect(title()).toBe('Dev');
    expect(listedTitles()).toEqual(['Go']);
    expect(activeFilters()).toEqual([]);
    expect(list().queryByText(/résultat/)).toBeNull();
    expect(searchCommands().slice(before)).toEqual(['cancelSearch']);
  });

  test('An empty library explains how to capture', async () => {
    const app = await showList({ content: {} });

    expect(list().getByText('Encore rien à ranger')).toBeVisible();
    expect(
      list().getByText('Partage un lien depuis Safari ou Instagram. Hippo le rangera cette nuit.'),
    ).toBeVisible();

    await press(inLibraryList().getByRole('button', { name: 'Capturer' }));
    expect(app.pathname()).toBe('/capture');
  });

  test('A page without item says so', async () => {
    await showList(
      { content: { categories: [DEV, CUISINE], items: [anItem({ category_id: 1 })] } },
      CUISINE_PAGE,
    );

    expect(list().getByText('Rien ici')).toBeVisible();
    const state = stateIn(list());
    expect(within(state).getByText("Aucun élément pour l'instant.")).toBeVisible();
    expect(within(state).queryAllByRole('button')).toEqual([]);
  });

  test('A search alone is cleared by its name', async () => {
    await showList({ content: { items: [anItem({ title: 'Tarte' })] } });
    await search('zanzibar');
    expect(list().queryByText('Retirer les filtres')).toBeNull();
    const before = searchCommands().length;

    await press(list().getByRole('button', { name: 'Effacer la recherche' }));

    expect(searchCommands().slice(before)).toEqual(['cancelSearch']);
    expect(listedTitles()).toEqual(['Tarte']);
    expect(list().queryByText('Aucun résultat')).toBeNull();
  });
});

describe('An offline search says what it reads', () => {
  test('An offline search dates its results', async () => {
    await renderApp({
      content: { items: [anItem({ title: 'Kubernetes' })] },
      syncedAt: '2026-12-02T18:04:00+01:00',
      now: '2026-12-03T10:00:00+01:00',
      server: (server) => server.answer(answers.noAnswer()),
    });
    const notice = 'Hors ligne · résultats depuis la copie locale, synchronisée hier à 18:04';
    await pressTab('library');
    expect(list().queryByText(notice)).toBeNull();

    await search('kube');
    expect(list().getByText(notice)).toBeVisible();
    expect(listedTitles()).toEqual(['Kubernetes']);

    await openList(ALL);
    expect(list().queryByText(notice)).toBeNull();
    await search('kube');
    expect(list().getByText(notice)).toBeVisible();
    expect(listedTitles()).toEqual(['Kubernetes']);
  });
});

describe('Pulling the list syncs', () => {
  const refreshing = () => list().getByTestId('library-list').props.refreshing;

  test('Pulling requests a sync and lets go', async () => {
    const app = await showList({ content: { items: [anItem()] } });
    const sent = app.server.requests.length;
    app.server.answer(answers.never());

    await pullLibrary();
    expect(app.server.requests).toHaveLength(sent + 1);
    expect(refreshing()).toBe(true);
    await settle(900);
    expect(refreshing()).toBe(true);
    await settle(100);

    expect(refreshing()).toBe(false);
    expect(app.server.requests).toHaveLength(sent + 1);
    expect(app.engine.getState().kind).toBe('syncing');
  });

  test('a sync that outlives its pull does not release the next one', async () => {
    const app = await showList({ content: { items: [anItem()] } });
    const [first, second] = [app.server.hold(), app.server.hold()];
    app.server.answer(first.answer, second.answer);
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
    const app = await showList({ content: { items: [anItem()] } });
    const sent = app.server.requests.length;

    await pullLibrary();
    await settle(50);

    expect(app.server.requests).toHaveLength(sent + 1);
    expect(refreshing()).toBe(false);
  });
});
