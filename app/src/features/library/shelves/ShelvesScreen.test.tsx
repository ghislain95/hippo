// The first screen of the library, its shelves (library-shelves), on the app's real routes.
import { act, fireEvent, isHiddenFromAccessibility, screen } from 'expo-router/testing-library';
import { AccessibilityInfo, View, type ViewProps } from 'react-native';

import * as bandTitle from '@/features/library/BandTitle';
import { setFontScale, setPhone, SHOWN } from '@/features/library/__fixtures__/entries';
import { heldCopy } from '@/features/library/__fixtures__/heldCopy';
import {
  aCategory,
  aContentType,
  anItem,
  aShoppingLine,
  aTag,
  type Item,
} from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { onionsOfTwo } from '@/features/shopping/__fixtures__/lines';
import { writeAnswers } from '@/testing/fakeWrites';
import {
  actionsOf,
  activeFilters,
  allTexts,
  chooseAction,
  goBack,
  headerTitles,
  inLibraryList,
  inTop,
  listedTitles,
  menuChildStyles,
  press,
  pressAlertButton,
  pressTab,
  pullLibrary,
  readTexts,
  renderApp,
  scrollCommands,
  scrollDown,
  scrollTo,
  searchCommands,
  setHeaderHeight,
  settle,
  shownBands,
  styleOf,
  textOf,
  searchBarProps,
  topTitle,
  typeSearch,
  unfoldAll,
  within,
  type App,
  type AppOptions,
} from '@/testing/renderApp';
import { movements } from '@/ui/motion/movements';
import tokens from '@/ui/theme/tokens.json';

beforeEach(() => {
  // Already mocks in React Native's jest setup: restoring mocks does not undo what a test set.
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(false);
  jest
    .mocked(AccessibilityInfo.addEventListener)
    .mockReturnValue({ remove: () => undefined } as never);
});

afterEach(async () => {
  jest.restoreAllMocks();
  await setFontScale();
  await tearDown();
});

const shelves = () => inLibraryList();
const button = (name: string | RegExp) => shelves().getByRole('button', { name });
/** A row of the shelves, by its name. */
const row = (name: string) => button(new RegExp(`^${name}, `));
const SHORTCUTS = ['À lire', 'En cours', 'Épinglés', 'À trier', 'Tous les éléments'];
/** The sea a library with one item, which has its fiche, ends in. */
const SEA = ['1 chose dort là-dessous.', 'Plonger dans ta mémoire'];

async function showShelves(options: AppOptions): Promise<App> {
  const app = await renderApp(options);
  await pressTab('library');
  return app;
}

/** Touches rows, in order. */
async function unfold(...names: string[]): Promise<void> {
  for (const name of names) {
    await press(row(name));
  }
}

/** Every text seen on the shelves, in order. */
const texts = () =>
  readTexts(inTop('library').getByTestId('library-list'))
    .filter((text) => !isHiddenFromAccessibility(text))
    .map(textOf);

/** The categories shown and « Tout … », as VoiceOver reads them, in order. */
const categories = () =>
  shelves()
    .getAllByTestId(/^(category|whole-category)$/)
    .map((shown) => String(shown.props.accessibilityLabel));
/** The names of the categories shown, in order. */
const names = () => categories().map((label) => label.split(', ')[0]);

const isUnfolded = (name: string) => row(name).props.accessibilityState?.expanded;
const badgeOf = (name: string) =>
  allTexts(row(name))
    .map(textOf)
    .find((text) => /ropos/.test(text)) ?? null;

const search = async (text: string) => {
  await typeSearch(text);
  await settle();
};

const items = (count: number, overrides: Partial<Item>) =>
  Array.from({ length: count }, () => anItem(overrides));

const TECH = aCategory(9, 'Tech');
const DEV = aCategory(1, 'Dev', { parent_id: 9 });
const JAVA = aCategory(2, 'Java & Spring', { parent_id: 1 });
const CUISINE = aCategory(3, 'Cuisine');

describe('The library opens on its shelves', () => {
  test('The shelves are in order and folded', async () => {
    await showShelves({
      content: {
        categories: [TECH, DEV, CUISINE],
        contentTypes: [aContentType('recipe', 'Recette')],
        tags: [aTag(8, 'helm')],
        items: [anItem({ tag_ids: [8], category_id: 1 })],
      },
      shopping: [],
    });
    await settle();

    expect(topTitle('library')).toBe('Bibliothèque');
    expect(texts()).toEqual([
      ...['1', 'À lire', '0', 'En cours', '0', 'Épinglés', '0', 'À trier'],
      ...['Tous les éléments', '1', 'Plonger dans ta mémoire', 'Liste de courses', '0'],
      ...['Catégories', 'Organiser'],
      ...['Cuisine', '0', 'Tech', '1'],
      ...['Types', '1', 'Tags', '1'],
      ...SEA,
    ]);
  });

  test('Without any item the shelves are still there', async () => {
    await showShelves({ content: { categories: [CUISINE] } });

    for (const name of [...SHORTCUTS, 'Cuisine']) {
      expect(button(`${name}, 0 élément`)).toBeVisible();
    }
    for (const name of ['Plonger dans ta mémoire', 'Types', 'Tags']) {
      expect(shelves().queryByText(name)).toBeNull();
    }
  });

  test('« Plonger dans ta mémoire » comes with the first fiche', async () => {
    const pending = items(2, { status: 'queued', content_ok: null });
    const app = await showShelves({ content: { items: pending } });
    expect(button('Tous les éléments, 2 éléments')).toBeVisible();
    expect(shelves().queryByText('Plonger dans ta mémoire')).toBeNull();

    await app.syncs({ items: [{ ...pending[0]!, status: 'analyzed', content_ok: true }] });
    await settle();
    const dive = button('Plonger dans ta mémoire, du plus récent au plus ancien');
    expect(allTexts(dive).map(textOf)).toEqual(['Plonger dans ta mémoire']);

    await press(dive);
    await settle();
    expect(app.pathname()).toBe('/dive');
    expect(topTitle('library')).toBe('Plonger');

    await goBack();
    expect(app.pathname()).toBe('/library');
    expect(row('Tous les éléments')).toBeVisible();
  });

  test('its bar holds « Capturer » then « Réglages »', async () => {
    await showShelves({ content: { items: [anItem()] } });

    expect(
      inTop('library')
        .getAllByRole('button', { name: /^(Capturer|Filtrer|Réglages)$/ })
        .map((shown) => shown.props.accessibilityLabel),
    ).toEqual(['Capturer', 'Réglages']);
  });
});

describe('The library leads to the shopping list', () => {
  test('The row counts what is left to buy', async () => {
    const app = await showShelves({
      content: { categories: [CUISINE] },
      shopping: [
        ...onionsOfTwo(),
        aShoppingLine('lait de coco'),
        aShoppingLine('café', { ticked: true }),
      ],
    });
    await settle();
    const shown = texts();
    expect(shown.slice(shown.indexOf('Tous les éléments'), shown.indexOf('Catégories'))).toEqual([
      ...['Tous les éléments', '0', 'Liste de courses', '2'],
    ]);

    await press(button('Liste de courses, 2 à acheter'));
    await settle();

    expect(app.pathname()).toBe('/shopping');
    expect(inTop('library').getByRole('checkbox', { name: /^Oignon, 4/ })).toBeVisible();
  });

  test('The row is there for an empty list', async () => {
    await showShelves({ content: {}, shopping: [] });
    await settle();

    expect(button('Liste de courses, 0 à acheter')).toBeVisible();
    expect(allTexts(button(/^Liste de courses/)).map(textOf)).toEqual(['Liste de courses', '0']);
  });

  test('A list never received has no number', async () => {
    await showShelves({ content: {} });
    await settle();

    expect(allTexts(button('Liste de courses')).map(textOf)).toEqual(['Liste de courses']);
  });
});

describe('A shortcut counts what its list holds', () => {
  test('Each number is that of its list', async () => {
    await showShelves({
      content: {
        categories: [CUISINE],
        items: [
          ...items(60, { category_id: 3 }),
          ...items(2, { status: 'queued', content_ok: null }),
          ...items(3, {
            read_status: 'in_progress',
            read_progress: 0.45,
            category_id: 3,
            is_private: true,
          }),
          // Opened, left at its top: read, without a place to go back to.
          anItem({ read_status: 'in_progress', read_progress: 0, category_id: 3 }),
          ...items(4, { read_status: 'read', category_id: 3 }),
          ...items(2, { is_pinned: true, read_status: 'read', is_private: true }),
          anItem({ status: 'failed', content_ok: null }),
        ],
      },
    });
    const expected = {
      'À lire': 63,
      'En cours': 3,
      Épinglés: 2,
      'À trier': 5,
      'Tous les éléments': 73,
    };

    for (const [name, count] of Object.entries(expected)) {
      await press(button(`${name}, ${count} éléments`));
      expect(topTitle('library')).toBe(name);
      await scrollDown();
      expect([name, listedTitles().length]).toEqual([name, count]);
      await goBack();
    }
  });

  test('A shortcut is one button, on its own line at the accessibility sizes', async () => {
    await setFontScale(1);
    await showShelves({ content: { items: items(12, {}) } });
    const toRead = () => button('À lire, 12 éléments');
    const arranged = () => styleOf(shelves().getByTestId('shortcuts')).flexDirection;
    const order = () =>
      within(shelves().getByTestId('shortcuts'))
        .getAllByRole('button')
        .map((shown) => String(shown.props.accessibilityLabel).split(', ')[0]);

    for (const [scale, direction] of [
      [1, 'row'],
      [3.571, 'column'],
    ] as const) {
      await setFontScale(scale);
      expect(arranged()).toBe(direction);
      expect(order()).toEqual(SHORTCUTS.slice(0, 4));
      expect(Number(styleOf(toRead()).minHeight)).toBeGreaterThanOrEqual(tokens.sizes.target);
      expect(within(toRead()).queryAllByRole('button')).toEqual([]);
    }
  });
});

describe.each(SHOWN)('Categories are folded and unfold in place, %s', (_, scale) => {
  beforeEach(() => setPhone(402, scale));

  test('Touching a category unfolds it in place', async () => {
    const app = await showShelves({ content: { categories: [TECH, DEV, CUISINE] } });
    expect(names()).toEqual(['Cuisine', 'Tech']);
    expect(isUnfolded('Tech')).toBe(false);
    scrollCommands();

    await unfold('Tech');
    expect(isUnfolded('Tech')).toBe(true);
    expect(names()).toEqual(['Cuisine', 'Tech', 'Tout Tech', 'Dev']);

    await unfold('Tech');
    expect(isUnfolded('Tech')).toBe(false);
    expect(names()).toEqual(['Cuisine', 'Tech']);
    expect(app.pathname()).toBe('/library');
    expect(scrollCommands()).toEqual([]);
  });

  test('Nothing above the touched row changes', async () => {
    await showShelves({ content: { categories: [CUISINE, TECH, DEV] } });
    const heading = () => shelves().getByTestId('categories-heading');
    const layout = () => ({
      style: styleOf(heading()),
      read: within(heading())
        .getAllByRole('button')
        .map(({ props }) => String(props.accessibilityLabel)),
      // Nothing keeps a room there for what is not offered.
      nodes: heading().queryAll(() => true).length,
    });
    const before = layout();
    expect(before.read).toEqual(['Organiser', 'Nouvelle catégorie']);
    expect(shelves().queryByRole('button', { name: 'Tout replier' })).toBeNull();

    await unfold('Tech');

    expect(layout()).toEqual(before);
    expect(within(heading()).queryByText('Tout replier')).toBeNull();
    // Under all the categories.
    const shown = texts();
    expect(shown.indexOf('Tout replier')).toBe(shown.lastIndexOf('Dev') + 2);
    expect(Number(styleOf(button('Tout replier')).minHeight)).toBeGreaterThanOrEqual(44);
  });

  test('« Organiser » waits for the answer of a management write', async () => {
    const app = await showShelves({ content: { categories: [CUISINE, TECH] } });
    app.writes.answer(writeAnswers.never());

    await chooseAction(row('Cuisine'), 'Supprimer');
    await pressAlertButton('Supprimer');
    await press(button('Organiser'));

    expect(app.pathname()).toBe('/library');
    expect(button('Organiser')).toBeDisabled();
  });

  test('A folded category keeps what was unfolded in it', async () => {
    await showShelves({ content: { categories: [TECH, DEV, JAVA] } });
    await unfold('Tech', 'Dev');
    expect(names()).toContain('Java & Spring');

    await unfold('Tech');
    expect(names()).toEqual(['Tech']);
    await unfold('Tech');

    expect(names()).toEqual(['Tech', 'Tout Tech', 'Dev', 'Tout Dev', 'Java & Spring']);
  });

  const arrowOf = (name: string) =>
    styleOf(within(row(name)).getByTestId('arrow', { includeHiddenElements: true }));
  const turnOf = (name: string) => {
    const [turn] = arrowOf(name).transform as [{ rotate: string }];
    return Number.parseFloat(turn.rotate);
  };

  test('The arrow turns at once with reduced motion', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    await showShelves({ content: { categories: [TECH, DEV] } });
    expect(turnOf('Tech')).toBe(0);

    // Before any timer runs.
    await act(async () => row('Tech').props.onClick({ nativeEvent: {}, persist: () => undefined }));

    expect(turnOf('Tech')).toBe(90);
    expect(arrowOf('Tech').transitionDuration).toBeUndefined();
  });

  test('without reduced motion, the arrow turns with what it unfolds, then folds', async () => {
    await showShelves({ content: { categories: [TECH, DEV] } });

    await unfold('Tech');
    expect(arrowOf('Tech')).toMatchObject({
      transitionProperty: 'transform',
      transitionDuration: movements.unfold.duration,
    });
    await unfold('Tech');
    expect(arrowOf('Tech')).toMatchObject({ transitionDuration: movements.fold.duration });
  });

  test('an unfolded row still points down once a search is left', async () => {
    await showShelves({ content: { categories: [TECH, DEV], items: [anItem()] } });
    await unfold('Tech');
    await settle();

    await search('kube');
    await search('');

    expect(turnOf('Tech')).toBe(90);
  });

  test('the setting of iOS is followed while the app runs', async () => {
    const listeners: Record<string, (reduced: boolean) => void> = {};
    jest.mocked(AccessibilityInfo.addEventListener).mockImplementation(((
      event: string,
      listener: (reduced: boolean) => void,
    ) => {
      listeners[event] = listener;
      return { remove: () => undefined };
    }) as never);
    await showShelves({ content: { categories: [TECH, DEV] } });

    await act(async () => listeners.reduceMotionChanged?.(true));
    await unfold('Tech');

    expect(arrowOf('Tech').transitionDuration).toBeUndefined();
  });
});

describe.each(SHOWN)('Unfolded categories last while the app runs, %s', (_, scale) => {
  beforeEach(() => setPhone(402, scale));

  test('The state is kept until the app starts again', async () => {
    const app = await showShelves({
      content: {
        categories: [TECH, DEV],
        tags: [aTag(8, 'helm')],
        items: [anItem({ tag_ids: [8] })],
      },
    });
    await unfold('Tech', 'Tags');
    const unfolded = () => [isUnfolded('Tech'), isUnfolded('Tags')];

    await press(button('Tous les éléments, 1 élément'));
    await goBack();
    expect(unfolded()).toEqual([true, true]);
    await pressTab('today');
    await pressTab('library');
    expect(unfolded()).toEqual([true, true]);
    await app.syncs({ items: [anItem()] });
    expect(unfolded()).toEqual([true, true]);
    expect(names()).toContain('Dev');

    await renderApp({ relaunch: app });
    await pressTab('library');
    expect(unfolded()).toEqual([false, false]);
  });

  test('Going back finds the shelves where they were', async () => {
    await showShelves({
      content: { categories: [TECH, DEV], items: [anItem({ category_id: 1 })] },
    });
    await setHeaderHeight(166);
    await unfold('Tech');
    await scrollTo(900);
    scrollCommands();

    await press(row('Dev'));
    expect(topTitle('library')).toBe('Dev');
    await goBack();

    expect(scrollCommands()).toEqual([]);
  });

  test('Tout replier folds every category', async () => {
    await showShelves({
      content: {
        categories: [
          TECH,
          DEV,
          JAVA,
          aCategory(5, 'Maison'),
          aCategory(6, 'Ménage', { parent_id: 5 }),
        ],
        contentTypes: [aContentType('recipe', 'Recette')],
      },
    });
    await unfold('Tech', 'Dev', 'Maison', 'Types');

    await press(button('Tout replier'));
    expect(names()).toEqual(['Maison', 'Tech']);
    expect(shelves().queryByRole('button', { name: 'Tout replier' })).toBeNull();
    expect(isUnfolded('Types')).toBe(true);
    expect(row('Recette')).toBeVisible();

    await unfold('Tech');
    expect(isUnfolded('Dev')).toBe(false);
    expect(names()).toEqual(['Maison', 'Tech', 'Tout Tech', 'Dev']);
  });

  test('Tout replier leaves the eye on the categories', async () => {
    const focused = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent').mockImplementation();
    const forty = Array.from({ length: 40 }, (_, id) =>
      aCategory(id + 20, `Sous ${id + 20}`, { parent_id: 9 }),
    );
    await showShelves({ content: { categories: [TECH, ...forty] } });
    await setHeaderHeight(116);
    let headingAt = -500;
    jest
      .spyOn(
        (View as unknown as { prototype: { getBoundingClientRect: () => object } }).prototype,
        'getBoundingClientRect',
      )
      .mockImplementation(function (this: { props: ViewProps }) {
        const y = this.props.testID === 'categories-heading' ? headingAt : 0;
        return { x: 0, y, width: 402, height: 44 };
      });
    await unfold('Tech');
    await scrollTo(900);
    scrollCommands();

    focused.mockClear();
    await press(button('Tout replier'));
    // Right under the bar, at once: what was under the finger is gone.
    expect(scrollCommands()).toEqual([{ y: 900 - 500 - 116 - tokens.spacing.sm, animated: false }]);

    // It leaves with what it folds: VoiceOver goes to the heading.
    await settle();
    expect(focused.mock.calls.map(([, event]) => event)).toEqual(['focus']);
    expect(focused.mock.calls[0]![0]).toMatchObject({ props: { accessibilityRole: 'header' } });

    headingAt = 300;
    await unfold('Tech');
    await press(button('Tout replier'));
    expect(scrollCommands()).toEqual([]);
  });

  test('a category unfolded inside a folded one leaves nothing to fold', async () => {
    await showShelves({ content: { categories: [TECH, DEV, JAVA] } });

    await unfold('Tech', 'Dev', 'Tech');

    expect(names()).toEqual(['Tech']);
    expect(shelves().queryByRole('button', { name: 'Tout replier' })).toBeNull();
  });
});

describe.each(SHOWN)('Touching a shelf opens its list, %s', (_, scale) => {
  beforeEach(() => setPhone(402, scale));

  const dev = { categories: [aCategory(1, 'Dev'), JAVA, CUISINE] };

  test('Tout opens the whole category', async () => {
    const app = await showShelves({
      content: {
        ...dev,
        items: [
          anItem({ title: 'Go', category_id: 1, created_at: '2026-11-03T09:00:00Z' }),
          anItem({ title: 'Records', category_id: 2, created_at: '2026-11-02T09:00:00Z' }),
          anItem({ title: 'Tarte', category_id: 3 }),
        ],
      },
    });
    await unfold('Dev');

    await press(button('Tout Dev, 2 éléments'));

    expect(app.pathname()).toBe('/list');
    expect(topTitle('library')).toBe('Dev');
    expect(listedTitles()).toEqual(['Go', 'Records']);
  });

  test('A category without subcategory opens at once', async () => {
    await showShelves({
      content: { ...dev, items: [anItem({ title: 'Tarte', category_id: 3 })] },
    });
    expect(isUnfolded('Cuisine')).toBeUndefined();
    const arrow = (name: string) =>
      within(row(name)).queryByTestId('arrow', { includeHiddenElements: true });
    expect(arrow('Cuisine')).toBeNull();
    expect(arrow('Dev')).not.toBeNull();

    await press(row('Cuisine'));

    expect(topTitle('library')).toBe('Cuisine');
    expect(listedTitles()).toEqual(['Tarte']);
  });

  test('A type opens its list', async () => {
    await showShelves({
      content: {
        contentTypes: [aContentType('recipe', 'Recette'), aContentType('tutorial', 'Tuto')],
        items: [
          anItem({ title: 'Tarte tatin', content_type: 'recipe' }),
          anItem({ title: 'Go', content_type: 'tutorial' }),
        ],
      },
    });
    await unfold('Types');

    await press(row('Recette'));

    expect(topTitle('library')).toBe('Recette');
    expect(listedTitles()).toEqual(['Tarte tatin']);
    expect(activeFilters()).toEqual([]);
  });

  test('A tag opens its list, leaving the one before', async () => {
    const app = await showShelves({
      content: {
        ...dev,
        tags: [aTag(8, 'helm')],
        items: [
          anItem({ title: 'Ouvert', category_id: 1, is_pinned: true, user_note: 'Note ouverte' }),
          anItem({ title: 'Chart', tag_ids: [8], created_at: '2026-11-02T09:00:00Z' }),
          anItem({ title: 'Values', tag_ids: [8], created_at: '2026-11-01T09:00:00Z' }),
        ],
      },
    });
    await unfold('Dev', 'Tags');
    await press(row('Tout Dev'));
    await press(inTop('library').getByRole('button', { name: 'Filtrer' }));
    await press(screen.getByRole('button', { name: 'Épinglés' }));
    await press(screen.getByRole('button', { name: 'OK' }));
    await press(inLibraryList().getByRole('button', { name: /^Ouvert, / }));
    expect(inTop('library').getByText('Note ouverte')).toBeVisible();
    await goBack();
    await goBack();

    await press(row('helm'));

    expect(topTitle('library')).toBe('helm');
    expect(listedTitles()).toEqual(['Chart', 'Values']);
    expect(activeFilters()).toEqual([]);
    await goBack();
    expect(app.pathname()).toBe('/library');
    expect(shelves().getByText('Catégories')).toBeVisible();
  });
});

describe.each(SHOWN)('The tree has its order, its counts and its setting in, %s', (_, scale) => {
  beforeEach(() => setPhone(402, scale));

  test('The unfolded tree lists its levels by name with their counts', async () => {
    await showShelves({
      content: {
        categories: [
          JAVA,
          aCategory(1, 'Dev'),
          aCategory(4, 'Bases de données', { parent_id: 1 }),
          CUISINE,
        ],
        items: [
          anItem({ category_id: 1 }),
          ...items(2, { category_id: 2 }),
          anItem({ category_id: 3 }),
        ],
      },
    });

    await unfold('Dev');

    expect(categories()).toEqual([
      'Cuisine, 1 élément',
      'Dev, 3 éléments',
      'Tout Dev, 3 éléments',
      'Bases de données, dans Dev, 0 élément',
      'Java & Spring, dans Dev, 2 éléments',
    ]);
  });

  test('Private items are counted', async () => {
    await showShelves({
      content: {
        categories: [aCategory(9, 'Ménage')],
        items: [anItem({ category_id: 9, is_private: true })],
      },
    });

    expect(categories()).toEqual(['Ménage, 1 élément']);
  });

  test('A subcategory whose root is not in the copy is listed among the roots', async () => {
    await showShelves({
      content: {
        categories: [aCategory(5, 'Lille', { parent_id: 4 }), CUISINE],
        items: [anItem({ category_id: 5 })],
      },
    });

    expect(categories()).toEqual(['Cuisine, 0 élément', 'Lille, 1 élément']);
  });

  /** Where the content of a row starts. */
  const startOf = (name: string) => {
    const { padding, paddingLeft = padding } = styleOf(row(name));
    return Number(paddingLeft);
  };

  test('A category whose parent is not in the copy keeps those below it', async () => {
    const app = await showShelves({
      content: {
        categories: [
          aCategory(4, 'Voyages'),
          aCategory(5, 'Lille', { parent_id: 4 }),
          aCategory(6, 'Vieux-Lille', { parent_id: 5 }),
        ],
      },
    });
    await app.syncs({ deletedCategories: [4] });
    expect(names()).toEqual(['Lille']);

    await unfold('Lille');

    expect(categories()).toEqual([
      'Lille, 0 élément',
      'Tout Lille, 0 élément',
      'Vieux-Lille, dans Lille, 0 élément',
    ]);
    expect(startOf('Vieux-Lille')).toBeGreaterThan(startOf('Lille'));
  });

  test('A tree of four levels is unfolded in order with its counts', async () => {
    await showShelves({
      content: {
        categories: [
          aCategory(4, 'Spring Boot', { parent_id: 2 }),
          aCategory(5, 'IA', { parent_id: 9 }),
          JAVA,
          DEV,
          TECH,
        ],
        items: [9, 1, 5, 2, 4].map((id) => anItem({ category_id: id })),
      },
    });

    await unfold('Tech', 'Dev', 'Java & Spring');

    expect(categories().filter((label) => !label.startsWith('Tout '))).toEqual([
      'Tech, 5 éléments',
      'Dev, dans Tech, 3 éléments',
      'Java & Spring, dans Tech › Dev, 2 éléments',
      'Spring Boot, dans Tech › Dev › Java & Spring, 1 élément',
      'IA, dans Tech, 1 élément',
    ]);
    expect(startOf('Dev')).toBeGreaterThan(startOf('Tech'));
    expect(startOf('Java & Spring')).toBeGreaterThan(startOf('Dev'));
    expect(startOf('Spring Boot')).toBeGreaterThan(startOf('Java & Spring'));
    expect(startOf('IA')).toBe(startOf('Dev'));
    // « Tout Dev » is set in as what is under Dev.
    expect(startOf('Tout Dev')).toBe(startOf('Java & Spring'));
  });

  test('Beyond the fifth level the rows are set in no further', async () => {
    const levels = ['Un', 'Deux', 'Trois', 'Quatre', 'Cinq', 'Six', 'Sept'];
    await showShelves({
      content: {
        categories: levels.map((name, i) =>
          aCategory(i + 1, name, { parent_id: i === 0 ? null : i }),
        ),
      },
    });

    await unfoldAll();

    expect(startOf('Cinq')).toBeGreaterThan(startOf('Quatre'));
    expect(startOf('Six')).toBe(startOf('Cinq'));
    expect(startOf('Sept')).toBe(startOf('Cinq'));
    expect(row('Sept').props.accessibilityLabel).toBe(
      'Sept, dans Un › Deux › Trois › Quatre › Cinq › Six, 0 élément',
    );
  });
});

describe('The tree has its order, its counts and its setting in', () => {
  test('At an accessibility text size the rows are set in by a smaller step', async () => {
    await showShelves({ content: { categories: [TECH, DEV, JAVA] } });
    await unfold('Tech', 'Dev');
    const { sm, xl } = tokens.spacing;
    const step = () => {
      const [java, dev] = ['Java & Spring', 'Dev'].map((name) => styleOf(row(name)).paddingLeft);
      return Number(java) - Number(dev);
    };

    await setFontScale(1);
    expect(step()).toBe(xl);
    await setFontScale(3.571);
    expect(step()).toBe(sm);
  });

  test('in rows, the unfolded tree follows the order of the user', async () => {
    await showShelves({
      content: {
        categories: [
          aCategory(4, 'Dev', { parent_id: 9 }),
          aCategory(8, 'Actus'),
          aCategory(3, 'Cuisine', { position: 2 }),
          aCategory(9, 'Tech', { position: 1 }),
          aCategory(5, 'Cloud', { parent_id: 9 }),
        ],
      },
    });

    await unfold('Tech');

    expect(names()).toEqual(['Tech', 'Tout Tech', 'Cloud', 'Dev', 'Cuisine', 'Actus']);
  });
});

describe('A row of the shelves leaves its name its room', () => {
  test('At the accessibility sizes a name has the whole line', async () => {
    await showShelves({
      content: {
        categories: [
          TECH,
          aCategory(4, 'Cloud', { parent_id: 9 }),
          { ...DEV, status: 'proposed' },
          JAVA,
        ],
      },
    });
    await unfold('Tech');
    const parts = (name: string) => {
      const lines = row(name).queryAll((node) => node.props.testID === 'shelf-texts');
      return {
        room: within(row(name)).queryByTestId('arrow-room') !== null,
        arrow: within(row(name)).queryByTestId('arrow', { includeHiddenElements: true }) !== null,
        wraps: lines.map((node) => styleOf(node).flexWrap),
        badge: lines.flatMap((node) =>
          node
            .queryAll((child) => child.props.testID === 'shelf-badge')
            .map((child) => styleOf(child).flexBasis),
        ),
      };
    };

    // At the standard sizes, the numbers stay under each other.
    await setFontScale(1);
    expect(parts('Cloud')).toEqual({ room: true, arrow: false, wraps: [], badge: [] });
    expect(parts('Dev')).toEqual({ room: false, arrow: true, wraps: [], badge: [] });

    // At the others, no empty column; the number goes under a name that needs the whole line, and
    // the badge has its own.
    await setFontScale(3.571);
    expect(parts('Cloud')).toEqual({ room: false, arrow: false, wraps: ['wrap'], badge: [] });
    expect(parts('Dev')).toEqual({ room: false, arrow: true, wraps: ['wrap'], badge: ['100%'] });
    expect(parts('Tous les éléments')).toMatchObject({ room: false, wraps: ['wrap'] });
  });
});

describe.each(SHOWN)('A proposal is told, folded or not, %s', (_, scale) => {
  beforeEach(() => setPhone(402, scale));

  const INFRA = aCategory(3, 'Infra & DevOps');

  test('A proposal carries its badge', async () => {
    await showShelves({
      content: {
        categories: [INFRA, aCategory(7, 'Kubernetes', { parent_id: 3, status: 'proposed' })],
      },
    });

    await unfold('Infra & DevOps');

    expect(badgeOf('Kubernetes')).toBe('Proposée');
    expect(row('Kubernetes').props.accessibilityLabel).toBe(
      'Kubernetes, dans Infra & DevOps, proposée, 0 élément',
    );
    expect(badgeOf('Infra & DevOps')).toBeNull();
  });

  test('A folded category tells the proposals it holds', async () => {
    const proposed = { parent_id: 3, status: 'proposed' } as const;
    await showShelves({
      content: {
        categories: [
          TECH,
          { ...INFRA, parent_id: 9 },
          aCategory(7, 'Kubernetes', proposed),
          aCategory(8, 'Helm', proposed),
        ],
      },
    });
    const label = (name: string) => row(name).props.accessibilityLabel;
    expect(badgeOf('Tech')).toBe('2 proposées');
    expect(label('Tech')).toBe('Tech, 2 proposées, 0 élément');

    await unfold('Tech');
    expect(badgeOf('Tech')).toBeNull();
    expect(label('Tech')).toBe('Tech, 0 élément');
    expect(badgeOf('Infra & DevOps')).toBe('2 proposées');
    expect(label('Infra & DevOps')).toBe('Infra & DevOps, dans Tech, 2 proposées, 0 élément');

    await unfold('Infra & DevOps');
    expect(badgeOf('Infra & DevOps')).toBeNull();
    expect(badgeOf('Helm')).toBe('Proposée');
  });

  test('a folded proposal that holds another says it is one', async () => {
    await showShelves({
      content: {
        categories: [
          { ...INFRA, status: 'proposed' },
          aCategory(7, 'Kubernetes', { parent_id: 3, status: 'proposed' }),
        ],
      },
    });

    expect(badgeOf('Infra & DevOps')).toBe('Proposée');
  });

  test('Types tells the proposals it holds while folded', async () => {
    await showShelves({
      content: {
        contentTypes: [
          aContentType('tutorial', 'Tuto'),
          aContentType('video_guide', 'Guide vidéo', { status: 'proposed', has_template: false }),
        ],
      },
    });
    expect(badgeOf('Types')).toBe('1 proposé');
    expect(row('Types').props.accessibilityLabel).toBe('Types, 1 proposé, 2 types');

    await unfold('Types');

    expect(badgeOf('Types')).toBeNull();
    expect(badgeOf('Guide vidéo')).toBe('Proposé');
    expect(badgeOf('Tuto')).toBeNull();
  });
});

describe('The types are listed under their row, which has a plus', () => {
  const hidden = { includeHiddenElements: true };

  test('Types are listed by name with their counts and badge', async () => {
    await showShelves({
      content: {
        contentTypes: [
          aContentType('tutorial', 'Tuto'),
          aContentType('video_guide', 'Guide vidéo', { status: 'proposed', has_template: false }),
        ],
        items: [...items(2, { content_type: 'tutorial' }), anItem({ content_type: 'video_guide' })],
      },
    });

    await unfold('Types');

    expect(row('Types').props.accessibilityLabel).toBe('Types, 2 types');
    expect(
      shelves()
        .getAllByTestId('type')
        .map((shown) => shown.props.accessibilityLabel),
    ).toEqual(['Guide vidéo, proposé, 1 élément', 'Tuto, 2 éléments']);
  });

  /** iOS lays out the line of « Types »: where its name ends, and the box of its texts, if it has one. */
  async function layOutTypes(at: { x: number; y: number }, box?: { x: number; y: number }) {
    const layout = (place: { x: number; y: number }) => ({
      nativeEvent: { layout: { width: 44, height: 0, ...place } },
    });
    const line = within(row('Types'));
    await fireEvent(line.getByTestId('plus-room', hidden), 'layout', layout(at));
    if (box !== undefined) {
      await fireEvent(line.getByTestId('shelf-texts'), 'layout', layout(box));
    }
  }
  const plus = () => shelves().queryByRole('button', { name: 'Nouveau type' });

  test('The plus of Types opens the creation sheet', async () => {
    // A standard text size, then the largest: there, the name and the room are in a box of their own.
    for (const { scale, name, box } of [
      { scale: 1, name: { x: 70, y: 26 }, box: undefined },
      { scale: 3.571, name: { x: 160, y: 40 }, box: { x: 16, y: 8 } },
    ]) {
      await setPhone(402, scale);
      const app = await showShelves({
        content: {
          contentTypes: [aContentType('recipe', 'Recette'), aContentType('tutorial', 'Tuto')],
        },
      });
      await layOutTypes(name, box);
      expect(plus()).toBeNull();

      await unfold('Types');

      expect(plus()).toBeVisible();
      expect(styleOf(plus()!)).toMatchObject({ minWidth: 44, minHeight: 44 });
      // A button of its own over the line, not one in it, out of the reach of VoiceOver.
      expect(within(row('Types')).queryByRole('button', { name: 'Nouveau type' })).toBeNull();
      // From the end of the name, centred on it, in the room the line keeps for it.
      const place = styleOf(shelves().getByTestId('types-plus'));
      const size = Number(place.width);
      expect(size).toBeGreaterThanOrEqual(44);
      expect(place).toMatchObject({
        position: 'absolute',
        left: name.x + (box?.x ?? 0),
        top: name.y + (box?.y ?? 0) - size / 2,
      });
      const room = within(row('Types')).getByTestId('plus-room', hidden);
      expect(styleOf(room).width).toBe(size);
      // No row says it again: the last type ends the list.
      const shown = texts();
      expect(shown.slice(shown.indexOf('Tuto'))).toEqual(['Tuto', '0']);

      await press(plus()!);
      expect(app.pathname()).toBe('/type/new');
      expect(headerTitles()).toContain('Nouveau type');

      await press(screen.getByRole('button', { name: 'Annuler' }));
      expect(app.pathname()).toBe('/library');
      expect(isUnfolded('Types')).toBe(true);
    }
  });

  test('The line of Types folds beside its plus', async () => {
    for (const scale of [1, 3.571]) {
      await setPhone(393, scale);
      const app = await showShelves({
        content: {
          contentTypes: [
            aContentType('tutorial', 'Tuto'),
            // Said on the folded line only: nothing it takes away may move the plus.
            aContentType('video_guide', 'Guide vidéo', { status: 'proposed' }),
          ],
        },
      });
      const inLine = () => within(row('Types'));
      /** All that places the name, the plus, the number and the arrow, the weight of the name included. */
      const line = () => {
        const room = inLine().getByTestId('plus-room', hidden);
        const name = inLine().getByText('Types');
        const beside = room.parent!.children;
        return {
          row: styleOf(row('Types')),
          name: styleOf(name),
          number: styleOf(inLine().getByText('2')),
          room: styleOf(room),
          roomAfterName: beside.indexOf(room) - beside.indexOf(name),
        };
      };
      const folded = line();
      expect(folded.roomAfterName).toBe(1);
      expect(inLine().getByText('1 proposé')).toBeVisible();

      await unfold('Types');
      expect(plus()).not.toBeNull();
      expect(inLine().queryByText('1 proposé')).toBeNull();
      expect(line()).toEqual(folded);

      await unfold('Types');
      expect(isUnfolded('Types')).toBe(false);
      expect(plus()).toBeNull();
      expect(line()).toEqual(folded);
      expect(app.pathname()).toBe('/library');
    }
  });
});

describe('Tags are listed under their row with their numbers', () => {
  test('A tag carried by no item is not shown', async () => {
    await showShelves({
      content: {
        tags: [aTag(1, 'kubernetes'), aTag(2, 'vinaigre')],
        items: [anItem({ tag_ids: [1] })],
      },
    });

    await unfold('Tags');

    expect(row('Tags').props.accessibilityLabel).toBe('Tags, 1 tag');
    expect(button('kubernetes, 1 élément')).toBeVisible();
    expect(shelves().queryByText('vinaigre')).toBeNull();
  });

  test('The number of a tag is written beside it', async () => {
    await showShelves({
      content: {
        tags: [aTag(3, 'nas'), aTag(1, 'kubernetes'), aTag(2, 'helm')],
        items: [
          ...items(3, { tag_ids: [1, 2] }),
          ...items(3, { tag_ids: [1] }),
          anItem({ tag_ids: [3] }),
        ],
      },
    });

    await unfold('Tags');

    const tags = shelves().getAllByTestId('tag');
    expect(tags.map((tag) => allTexts(tag).map(textOf).join(' '))).toEqual([
      'helm 3',
      'kubernetes 6',
      'nas 1',
    ]);
    expect(tags.map((tag) => tag.props.accessibilityLabel)).toEqual([
      'helm, 3 éléments',
      'kubernetes, 6 éléments',
      'nas, 1 élément',
    ]);
    for (const tag of tags) {
      expect(styleOf(tag)).toMatchObject({
        minWidth: tokens.sizes.target,
        minHeight: tokens.sizes.target,
      });
    }
  });

  test('Without any carried tag there is no Tags row', async () => {
    await showShelves({ content: { categories: [CUISINE], tags: [aTag(2, 'vinaigre')] } });

    expect(row('Cuisine')).toBeVisible();
    expect(shelves().queryByText('Tags')).toBeNull();
  });

  test('a tag is shown and read on one line', async () => {
    await showShelves({
      content: { tags: [aTag(1, 'pain\nfrais')], items: [anItem({ tag_ids: [1] })] },
    });
    await unfold('Tags');

    // Raw props: the queries of the testing library fold white space.
    const tag = button(/^pain/);
    expect(tag.props.accessibilityLabel).toBe('pain frais, 1 élément');
    expect(within(tag).getByText(/^pain/).props.children).toBe('pain frais');
  });
});

describe.each(SHOWN)('The search of the shelves covers the whole library, %s', (_, scale) => {
  beforeEach(() => setPhone(402, scale));

  test('Typing on the shelves shows results in their place', async () => {
    const app = await showShelves({
      content: {
        categories: [aCategory(1, 'Dev'), CUISINE],
        items: [
          anItem({ title: 'Kubernetes en production', category_id: 1 }),
          anItem({ title: 'Tarte tatin', category_id: 3 }),
        ],
      },
    });
    const sent = app.server.requests.length + app.health.requests.length;

    await search('kube');

    expect(listedTitles()).toEqual(['Kubernetes en production']);
    expect(shownBands()).toEqual([]);
    expect(shelves().getByText('1 résultat')).toBeVisible();
    expect(shelves().queryByText('Catégories')).toBeNull();
    expect(app.server.requests.length + app.health.requests.length).toBe(sent);
  });

  test('A search shows nothing it did not find', async () => {
    const copy = heldCopy();
    await showShelves({
      content: { items: [anItem({ title: 'Kubernetes' }), anItem({ title: 'Tarte tatin' })] },
      openDb: copy.openDb,
    });
    // The whole library, then another search, were read before.
    await press(button('Tous les éléments, 2 éléments'));
    await goBack();
    copy.hold();
    await search('tarte');
    expect(listedTitles()).toEqual([]);
    expect(shownBands()).toEqual([]);
    expect(shelves().queryByText('Aucun résultat')).toBeNull();
    copy.release();
    await settle();
    expect(listedTitles()).toEqual(['Tarte tatin']);

    await search('');
    copy.hold();
    await search('kube');
    expect(listedTitles()).toEqual([]);
    expect(shelves().queryByText(/résultat/)).toBeNull();
    copy.release();
    await settle();
    expect(listedTitles()).toEqual(['Kubernetes']);

    // The same search again is already read.
    await search('');
    await search('kube');
    expect(listedTitles()).toEqual(['Kubernetes']);
  });

  test('a search left is not shown under the next one', async () => {
    const copy = heldCopy();
    await showShelves({
      content: { items: [anItem({ title: 'Kubernetes' }), anItem({ title: 'Tarte tatin' })] },
      openDb: copy.openDb,
    });
    await search('kube');
    expect(listedTitles()).toEqual(['Kubernetes']);
    await search('');
    copy.hold();

    await search('tarte');

    expect(listedTitles()).toEqual([]);
    expect(shelves().queryByText(/résultat/)).toBeNull();
    copy.release();
    await settle();
    expect(listedTitles()).toEqual(['Tarte tatin']);
  });

  test('the whole library, read before, is never cut in bands under a search', async () => {
    await showShelves({ content: { items: [anItem({ title: 'Kubernetes' })] } });
    await press(button('Tous les éléments, 1 élément'));
    expect(shownBands()).toHaveLength(1);
    await goBack();
    // Not drawn even for the moment the list is a letter late: what is drawn is looked at.
    const drawn = jest.spyOn(bandTitle, 'BandTitle');

    await search('k');

    expect(drawn).not.toHaveBeenCalled();
    expect(listedTitles()).toEqual(['Kubernetes']);
  });

  test('the first letter reads what it searches, not the whole library', async () => {
    const copy = heldCopy();
    await showShelves({
      content: { items: [anItem({ title: 'Kubernetes' })] },
      openDb: copy.openDb,
    });
    copy.forget();

    await search('k');

    const ofItems = copy.reads().filter((sql) => /FROM (items|items_fts)\b/.test(sql));
    expect(ofItems.length).toBeGreaterThan(0);
    expect(ofItems.filter((sql) => !sql.includes('MATCH'))).toEqual([]);
  });

  test('the results before stay while the search goes on', async () => {
    const copy = heldCopy();
    await showShelves({
      content: { items: [anItem({ title: 'Kubernetes' }), anItem({ title: 'Tarte tatin' })] },
      openDb: copy.openDb,
    });
    await search('ku');
    copy.hold();

    await search('kube');

    expect(listedTitles()).toEqual(['Kubernetes']);
    copy.release();
  });

  test('the search bar is there at first, then leaves with the scrolling', async () => {
    await renderApp({ content: { categories: [CUISINE] } });
    await settle(5_000);
    // Not while another tab is shown: iOS would open the library without it.
    expect(searchBarProps().hideWhenScrolling).toBe(false);

    await pressTab('library');
    expect(searchBarProps().hideWhenScrolling).toBe(false);
    const applied = () => searchBarProps().header.disableBackButtonMenu;
    const before = applied();
    await settle(300);
    expect(searchBarProps().hideWhenScrolling).toBe(true);
    // UIKit is given the bar's prop when the header changes, in a later transaction.
    expect(applied()).toBe(before);
    await settle(200);
    expect(applied()).not.toBe(before);

    await pressTab('today');
    await pressTab('library');
    expect(searchBarProps().hideWhenScrolling).toBe(true);
  });

  const filter = () => press(shelves().getByRole('button', { name: 'Filtrer' }));
  const close = () => press(screen.getByRole('button', { name: 'OK' }));

  test('Leaving the search shows the shelves as they were', async () => {
    await showShelves({
      content: {
        categories: [TECH, DEV],
        items: [anItem({ title: 'Kubernetes', is_pinned: true }), anItem({ title: 'Kubectl' })],
      },
    });
    await unfold('Tech');
    const before = texts();
    await search('kube');
    await filter();
    await press(screen.getByRole('button', { name: 'Épinglés' }));
    await close();
    expect(activeFilters()).toEqual(['Épinglés']);
    expect(listedTitles()).toEqual(['Kubernetes']);

    await search('');
    expect(texts()).toEqual(before);
    expect(isUnfolded('Tech')).toBe(true);
    expect(listedTitles()).toEqual([]);
    await search('kube');

    expect(activeFilters()).toEqual([]);
    expect(listedTitles().sort()).toEqual(['Kubectl', 'Kubernetes']);
  });

  test('The results of the shelves are filtered', async () => {
    await showShelves({
      content: {
        contentTypes: [aContentType('recipe', 'Recette'), aContentType('tutorial', 'Tuto')],
        items: [
          anItem({ title: 'Pain au levain', content_type: 'recipe', is_pinned: true }),
          anItem({ title: 'Entretenir un levain', content_type: 'tutorial', is_pinned: true }),
          anItem({ title: 'Brioche au levain', content_type: 'recipe' }),
        ],
      },
    });

    await search('levain');
    await filter();
    await press(screen.getByRole('button', { name: 'Épinglés' }));
    await press(screen.getByRole('button', { name: 'Type, Tous' }));
    await press(screen.getByRole('button', { name: /^Recette, / }));
    await close();

    expect(listedTitles()).toEqual(['Pain au levain']);
    expect(activeFilters()).toEqual(['Épinglés', 'Recette']);
  });

  test('« Effacer la recherche » shows the shelves again', async () => {
    await showShelves({ content: { categories: [CUISINE], items: [anItem()] } });
    await search('zanzibar');
    const before = searchCommands().length;

    await press(button('Effacer la recherche'));

    expect(searchCommands().slice(before)).toEqual(['cancelSearch']);
    expect(row('Cuisine')).toBeVisible();
    expect(shelves().queryByText('Aucun résultat')).toBeNull();
  });
});

describe.each(SHOWN)('The shelves follow the copy, online or not, %s', (_, scale) => {
  beforeEach(() => setPhone(402, scale));

  test('A sync updates the shelves', async () => {
    const app = await showShelves({
      content: {
        categories: [CUISINE],
        tags: [aTag(1, 'four')],
        items: [anItem({ tag_ids: [1] })],
      },
    });
    await unfold('Tags');
    expect(button('À lire, 1 élément')).toBeVisible();

    await app.syncs({
      categories: [aCategory(3, 'Recettes')],
      tags: [aTag(5, 'pain')],
      items: [anItem({ tag_ids: [5] })],
    });

    expect(names()).toEqual(['Recettes']);
    expect(button('pain, 1 élément')).toBeVisible();
    expect(button('À lire, 2 éléments')).toBeVisible();
    expect(button('Tous les éléments, 2 éléments')).toBeVisible();
  });

  test('Offline the shelves show the copy', async () => {
    await showShelves({
      content: { categories: [CUISINE] },
      syncedAt: '2026-12-03T08:12:00+01:00',
      server: (server) => server.answer(answers.noAnswer()),
    });

    expect(row('Cuisine')).toBeVisible();
    expect(shelves().getByText('Hors ligne · copie de 08:12')).toBeVisible();
  });

  test('Pulling the shelves requests a sync', async () => {
    const app = await showShelves({ content: { categories: [CUISINE] } });
    const sent = app.server.requests.length;
    app.server.answer(answers.never());
    const refreshing = () => inTop('library').getByTestId('library-list').props.refreshing;

    await pullLibrary();
    expect(app.server.requests).toHaveLength(sent + 1);
    expect(refreshing()).toBe(true);
    await settle(1_000);

    expect(refreshing()).toBe(false);
    expect(app.server.requests).toHaveLength(sent + 1);
  });
});

describe.each(SHOWN)(
  'Every shelf has its gestures, and a plus creates a category, %s',
  (_, scale) => {
    beforeEach(() => setPhone(402, scale));

    test('A category that unfolds keeps its gestures', async () => {
      const app = await showShelves({
        content: { categories: [aCategory(1, 'Dev'), JAVA, CUISINE] },
      });

      expect(actionsOf(row('Dev'))).toEqual([
        'Modifier…',
        'Déplacer vers…',
        'Nouvelle sous-catégorie',
        'Fusionner dans…',
      ]);
      await chooseAction(row('Dev'), 'Modifier…');
      expect(app.pathname()).toBe('/category/1');
      expect(headerTitles()).toContain('Modifier');

      await press(screen.getByRole('button', { name: 'Annuler' }));
      expect(app.pathname()).toBe('/library');
      expect(isUnfolded('Dev')).toBe(false);
    });

    test('No line explains the long press', async () => {
      await showShelves({
        content: {
          categories: [CUISINE],
          contentTypes: [aContentType('recipe', 'Recette')],
          tags: [aTag(1, 'pain')],
          items: [anItem({ category_id: 3, content_type: 'recipe', tag_ids: [1] })],
        },
      });
      await unfoldAll();
      expect(texts()).toEqual(expect.arrayContaining(['Cuisine', 'Recette', 'pain']));
      expect(texts().filter((text) => /appui long|appuie longtemps/i.test(text))).toEqual([]);
      // Nothing between the last shelf and the sea.
      expect(texts().slice(-4)).toEqual(['pain', '1', ...SEA]);
      for (const shelf of [row('Cuisine'), row('Recette'), button('pain, 1 élément')]) {
        expect(actionsOf(shelf).length).toBeGreaterThan(0);
      }
    });

    test('Nouvelle catégorie opens the creation sheet', async () => {
      const app = await showShelves({ content: {} });
      const creates = shelves().getAllByRole('button', { name: 'Nouvelle catégorie' });
      expect(creates).toHaveLength(1);
      const [plus] = creates;
      expect(
        within(shelves().getByTestId('categories-heading')).getByRole('button', {
          name: 'Nouvelle catégorie',
        }),
      ).toBe(plus);
      expect(styleOf(plus!)).toMatchObject({ minWidth: 44, minHeight: 44 });
      expect(shelves().queryByText('Nouvelle catégorie')).toBeNull();

      await press(plus!);

      expect(app.pathname()).toBe('/category/new');
      expect(headerTitles()).toContain('Nouvelle catégorie');
      expect(screen.getByRole('button', { name: 'Premier niveau', selected: true })).toBeVisible();
    });

    test('every row and tag gives the context menu a flat style', async () => {
      await showShelves({
        content: {
          categories: [aCategory(1, 'Dev'), JAVA],
          contentTypes: [aContentType('recipe', 'Recette')],
          tags: [aTag(1, 'pain')],
          items: [anItem({ category_id: 2, content_type: 'recipe', tag_ids: [1] })],
        },
      });
      await unfoldAll();
      const styles = menuChildStyles();

      // Dev, Java & Spring, Recette and pain, at least once each.
      expect(styles.length).toBeGreaterThanOrEqual(4);
      for (const style of styles) {
        // The menu's link (a Radix Slot) drops an array or a function on iOS.
        expect(typeof style).toBe('object');
        expect(style).not.toBeNull();
        expect(Array.isArray(style)).toBe(false);
      }
    });
  },
);
