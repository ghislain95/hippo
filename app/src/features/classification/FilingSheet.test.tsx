// « Ranger » and the choice of the type, opened from the header of a fiche (item-fiche,
// secondary-categories design D8), on the app's real routes: every change saved at once through the
// queue, with or without network, and undone from the message shown once the sheet is closed.
import { act, fireEvent, screen } from 'expo-router/testing-library';
import { router } from 'expo-router';
import { AccessibilityInfo, Animated } from 'react-native';

import { pressUndo, toastBottom, toastText } from '@/features/edition/__fixtures__/edition';
import { setFontScale } from '@/features/library/__fixtures__/entries';
import {
  anAnalysedItem,
  genericExample,
  openFiche,
  tipExample,
} from '@/features/fiche/__fixtures__/fiche';
import { NO_BREAK_SPACE } from '@/features/library/itemText';
import {
  aCategory,
  aContentType,
  anItem,
  type Category,
  type Item,
} from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { writeAnswers } from '@/testing/fakeWrites';
import {
  actionsOf,
  alertsShown,
  allTexts,
  chooseAction,
  followLink,
  goBack,
  headerTitles,
  inLibraryList,
  press,
  pressTab,
  setSafeArea,
  settle,
  styleOf,
  swipeSheetDown,
  textOf,
  within,
  type App,
  type AppOptions,
} from '@/testing/renderApp';
import tokens from '@/ui/theme/tokens.json';

import { busyCopy, following, patches } from './__fixtures__/followedItem';

afterEach(async () => {
  jest.restoreAllMocks();
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(false);
  await setFontScale();
  await tearDown();
});

const DEV = 1;
const JAVA = 2;
const CUISINE = 3;
const MAISON = 5;
const JARDIN = 6;
const IA = 7;
const INFRA = 8;
const TECH = 9;

/** Roots, by name: Cuisine, Dev, IA, Infra, Maison. */
const FLAT = [
  aCategory(IA, 'IA'),
  aCategory(INFRA, 'Infra'),
  aCategory(DEV, 'Dev'),
  aCategory(MAISON, 'Maison'),
  aCategory(CUISINE, 'Cuisine'),
];
/** Cuisine; Maison holding Jardin; Tech holding Dev, which holds Java & Spring. */
const DEEP = [
  aCategory(TECH, 'Tech'),
  aCategory(DEV, 'Dev', { parent_id: TECH }),
  aCategory(JAVA, 'Java & Spring', { parent_id: DEV }),
  aCategory(MAISON, 'Maison'),
  aCategory(JARDIN, 'Jardin', { parent_id: MAISON }),
  aCategory(CUISINE, 'Cuisine'),
];
const TYPES = [
  aContentType('tip', 'Astuce'),
  aContentType('tutorial', 'Tuto'),
  aContentType('note', 'Note'),
  aContentType('video_guide', 'Guide vidéo', { status: 'proposed', has_template: false }),
];

const anItemIn = (main: number | null, others: number[] = [], overrides: Partial<Item> = {}) =>
  anAnalysedItem(tipExample(), {
    title: 'Virtual threads',
    category_id: main,
    secondary_category_ids: others,
    content_type: 'tip',
    read_status: 'read',
    read_progress: 1,
    read_at: '2026-11-25T08:00:00Z',
    ...overrides,
  });

const filed = (main: number | null, ...others: number[]) => ({
  category_id: main,
  secondary_category_ids: others,
});

const fiche = () => within(screen.getByTestId('fiche-scroll', { includeHiddenElements: true }));
const sheet = () => within(screen.getByTestId('filing-sheet'));
const typeSheet = () => within(screen.getByTestId('item-type-sheet'));
/** The box of a category, or its whole row when it has no subcategory. */
const box = (name: string) => sheet().getByRole('checkbox', { name: new RegExp(`^${name}(, |$)`) });
/** The row of a category that has subcategories, its box aside. */
const row = (name: string) => sheet().getByRole('button', { name: new RegExp(`^${name}, `) });
const isShown = (name: string) =>
  sheet().queryByRole('checkbox', { name: new RegExp(`^${name}(, |$)`) }) !== null;
const isChecked = (name: string) => box(name).props.accessibilityState.checked;
const makeMain = (name: string) =>
  press(sheet().getByRole('button', { name: `En principale, ${name}` }));
const type = (within_: ReturnType<typeof sheet>, name: string) =>
  within_.getByRole('button', { name: new RegExp(`^${name}, `) });

const labels = () =>
  sheet()
    .getAllByRole('checkbox')
    .map((shown) => String(shown.props.accessibilityLabel));
/** The main category shown, then the others, in the order of the tree. */
const shownFiling = () => {
  const checked = sheet()
    .getAllByRole('checkbox', { checked: true })
    .map((shown) => String(shown.props.accessibilityLabel));
  const nameOf = (label: string) => label.split(', ')[0];
  return [
    checked.filter((label) => label.includes('catégorie principale')).map(nameOf),
    checked.filter((label) => !label.includes('catégorie principale')).map(nameOf),
  ];
};

/** The fiche of `item`, on a server that follows its writes. */
async function showFiche(
  item: Item,
  categories: Category[] = FLAT,
  options: Pick<AppOptions, 'server' | 'writes'> = following(item),
): Promise<App> {
  return openFiche([item], { content: { categories, contentTypes: TYPES }, ...options });
}

/** « Ranger », opened by the category of the fiche of `item`. */
async function showRanger(...args: Parameters<typeof showFiche>): Promise<App> {
  const app = await showFiche(...args);
  await press(fiche().getByRole('button', { name: /^Ranger, / }));
  await settle();
  return app;
}

async function check(...names: string[]): Promise<void> {
  for (const name of names) {
    await press(box(name));
    await settle();
  }
}

async function close(): Promise<void> {
  await press(screen.getByRole('button', { name: 'OK' }));
  await settle();
}

/**
 * The reads of an item end only once the function answered is called, with what they read before;
 * no time passes then, so that no other read is begun.
 */
function slowReads(app: App): () => Promise<void> {
  let free: () => void = () => undefined;
  const freed = new Promise<void>((resolve) => {
    free = resolve;
  });
  const first = app.db.first.bind(app.db);
  jest.spyOn(app.db, 'first').mockImplementation(async (sql, params) => {
    const row = await first(sql, params);
    if (sql.includes('FROM items WHERE id')) {
      await freed;
    }
    return row as never;
  });
  return async () => {
    await act(async () => free());
    await settle(20);
  };
}

/** The next write of the item waits, then fails once the function answered is called. */
function failingWrite(app: App): () => Promise<void> {
  let fail: () => void = () => undefined;
  jest.spyOn(app.engine, 'writeItem').mockImplementationOnce(
    () =>
      new Promise((_, reject) => {
        fail = () => reject(new Error('disk I/O error'));
      }),
  );
  return async () => {
    await act(async () => fail());
    await settle();
  };
}

/** What VoiceOver is told from now on. */
const announcements = () => jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockClear();

const chooseTypeOf = () => press(fiche().getByRole('button', { name: /^Type, / }));

describe('An item is filed from its fiche', () => {
  test('Touching the category opens Ranger and a change is saved at once', async () => {
    const item = anItemIn(DEV);
    const app = await showRanger(item);
    expect(app.pathname()).toBe(`/filing/${item.id}`);
    expect(headerTitles()).toContain('Ranger');

    await check('Cuisine');

    expect(app.pathname()).toBe(`/filing/${item.id}`);
    expect(patches(app)).toEqual([filed(DEV, CUISINE)]);
  });

  test('An item in À trier is filed without network', async () => {
    const item = anItem({ title: 'Journal', is_private: true, status: 'extracted' });
    const app = await showFiche(item, FLAT, {
      server: (server) => {
        server.fallback = () => answers.noAnswer();
      },
      writes: (writes) => {
        writes.networkOff = true;
      },
    });
    expect(fiche().getByText('À trier')).toBeVisible();

    await press(fiche().getByRole('button', { name: 'Ranger, À trier' }));
    await settle();
    await check('Maison');
    await close();

    expect(fiche().getByText('Maison')).toBeVisible();
    expect(fiche().queryByText('À trier')).toBeNull();
    expect((await app.queue.pending()).map(({ kind, body }) => [kind, body])).toEqual([
      ['category', filed(MAISON)],
    ]);
  });

  test('Unfolding and closing write nothing', async () => {
    const app = await showRanger(anItemIn(DEV), DEEP);

    await press(row('Maison'));
    await press(row('Tech'));
    expect([isShown('Jardin'), isShown('Dev')]).toEqual([true, false]);
    await close();

    expect(patches(app)).toEqual([]);
    expect(await app.queue.pending()).toEqual([]);
    expect(toastText()).toBeNull();
  });

  test('« Aussi dans » opens it too, and a sheet swiped down says what was done', async () => {
    const app = await showFiche(anItemIn(IA, [INFRA]));
    expect(fiche().getByText('Aussi dans Infra')).toBeVisible();
    await press(fiche().getByRole('button', { name: 'Ranger, IA, aussi dans Infra' }));
    await settle();

    await check('Dev');
    await swipeSheetDown();
    await settle();

    expect(patches(app)).toEqual([filed(IA, INFRA, DEV)]);
    expect(fiche().getByText('Aussi dans Dev, Infra')).toBeVisible();
    expect(toastText()).toBe('Rangé dans IA.');
  });

  test('A message stands above what floats over a fiche', async () => {
    await setFontScale(1);
    await showFiche(anItemIn(IA, [], { read_status: 'in_progress', read_progress: 0.4 }));
    await setSafeArea({ bottom: 34, height: 874 });
    const layOut = (testID: string, height: number) =>
      fireEvent(screen.getByTestId(testID), 'layout', {
        nativeEvent: { layout: { x: 0, y: 660, width: 402, height } },
      });
    await layOut('fiche-reading-bar', 52);
    await layOut('fiche-footer', 44);
    expect(screen.getByRole('button', { name: 'Reprendre à 40 %' })).toBeVisible();
    await press(fiche().getByRole('button', { name: /^Ranger, / }));
    await settle();
    await check('Dev');
    const { sm } = tokens.spacing;
    /** Where there are tabs, over them. */
    const usual = 34 + tokens.sizes.tabBar + sm;
    /** On the fiche, which has none: over its bar, then over the offer and its gap. */
    const onFiche = 34 + 52 + sm + 44 + sm;
    await press(screen.getByRole('button', { name: 'OK' }));

    // From its first image.
    expect(toastText()).toBe('Rangé dans IA.');
    expect(toastBottom()).toBe(onFiche);
    await settle();
    expect(toastBottom()).toBe(onFiche);

    // The fiche stays open in its tab, unseen.
    await followLink('/');
    expect(toastBottom()).toBe(usual);
    await pressTab('library');
    expect(toastBottom()).toBe(onFiche);

    await goBack();
    expect(toastText()).toBe('Rangé dans IA.');
    expect(toastBottom()).toBe(usual);
  });

  test('an item the copy does not hold is said', async () => {
    await showFiche(anItemIn(DEV));
    await act(async () => router.push('/filing/01JB8Z6Q4M1X2Y3Z4A99999999'));
    await settle();

    expect(sheet().getByText("Cet élément n'est plus dans ta bibliothèque.")).toBeVisible();
    expect(sheet().queryAllByRole('checkbox')).toEqual([]);
  });

  test('a category deleted meanwhile leaves the sheet as the item now is', async () => {
    const item = anItemIn(IA, [INFRA]);
    const app = await showRanger(item);

    // Merged into Dev from elsewhere: the server moved the item.
    const moved = { ...item, category_id: DEV };
    const { server, writes } = following(moved);
    server(app.server);
    writes(app.writes);
    await app.syncs({ items: [moved], deletedCategories: [IA] }, 'T3');
    await settle();
    expect(shownFiling()).toEqual([['Dev'], ['Infra']]);
    await check('Cuisine');

    expect(patches(app)).toEqual([filed(DEV, INFRA, CUISINE)]);
  });
});

describe('A sheet opened again starts from the last choice', () => {
  const openRanger = () => press(fiche().getByRole('button', { name: /^Ranger, / }));

  test('Ranger opened again at once starts from the last choice', async () => {
    const app = await showRanger(anItemIn(IA));
    await press(box('Cuisine'));
    await press(box('IA'));
    await press(screen.getByRole('button', { name: 'OK' }));

    await openRanger();
    expect(shownFiling()).toEqual([['Cuisine'], []]);
    await check('Dev');

    expect(patches(app).at(-1)).toEqual(filed(CUISINE, DEV));
  });

  test('also while a full sync replaces the copy', async () => {
    const app = await showRanger(anItemIn(IA));
    const free = busyCopy(app);
    await press(box('Cuisine'));
    await press(box('IA'));
    await press(screen.getByRole('button', { name: 'OK' }));

    await openRanger();
    expect(shownFiling()).toEqual([['Cuisine'], []]);
    await press(box('Dev'));
    await press(screen.getByRole('button', { name: 'OK' }));
    await free();

    expect(patches(app)).toEqual([filed(CUISINE, DEV)]);
    expect(fiche().getByText('Aussi dans Dev')).toBeVisible();
  });

  test('a read begun before a choice does not take it back', async () => {
    const app = await showRanger(anItemIn(IA));
    const free = slowReads(app);

    // The first one has the item read again, the second one comes before that read ends.
    await press(box('Cuisine'));
    await press(box('Dev'));
    await free();

    expect(shownFiling()).toEqual([['IA'], ['Cuisine', 'Dev']]);
    await check('Maison');
    expect(patches(app).at(-1)).toEqual(filed(IA, CUISINE, DEV, MAISON));
  });

  test('the type too', async () => {
    const app = await showFiche(anItemIn(IA));
    const free = busyCopy(app);
    await chooseTypeOf();
    await press(type(typeSheet(), 'Tuto'));
    await swipeSheetDown();

    await chooseTypeOf();

    expect(type(typeSheet(), 'Tuto').props.accessibilityState).toMatchObject({ selected: true });
    await free();
  });

  test('until something is touched, the sheet follows the item', async () => {
    const item = anItemIn(IA);
    const app = await showRanger(item);

    // Filed elsewhere meanwhile.
    await app.syncs({ items: [{ ...item, category_id: MAISON }] }, 'T3');
    expect(shownFiling()).toEqual([['Maison'], []]);
    await close();

    expect(toastText()).toBeNull();
    expect(patches(app)).toEqual([]);
  });
});

describe('Ranger shows the tree of the library with a box on each category', () => {
  test('The branches of the item are unfolded, the others folded', async () => {
    const app = await showRanger(anItemIn(JAVA), DEEP);
    expect(labels()).toEqual([
      'Cuisine, 0 élément',
      'Maison',
      'Tech',
      'Dev, dans Tech',
      'Java & Spring, dans Tech › Dev, catégorie principale, 1 élément',
    ]);
    expect(isChecked('Java & Spring')).toBe(true);

    await press(row('Maison'));

    expect(isShown('Jardin')).toBe(true);
    expect(isChecked('Maison')).toBe(false);
    await settle();
    expect(patches(app)).toEqual([]);
    expect(await app.queue.pending()).toEqual([]);
  });

  test('A category that has subcategories is checked by its box', async () => {
    const app = await showRanger(anItemIn(CUISINE), DEEP);

    await check('Tech');

    expect(isChecked('Tech')).toBe(true);
    expect(row('Tech').props.accessibilityState).toEqual({ expanded: false });
    expect(isShown('Dev')).toBe(false);
    expect(patches(app)).toEqual([filed(CUISINE, TECH)]);
  });

  test('A category without subcategory is checked by its whole row', async () => {
    await showRanger(
      anItemIn(CUISINE),
      DEEP.filter(({ id }) => id !== JARDIN),
    );
    const maison = box('Maison');
    // Its name and its box are in the one control: a touch on either is a touch on the row.
    expect(within(maison).getByText('Maison')).toBeVisible();
    expect(within(maison).getByTestId('check-circle')).toBeVisible();

    await act(async () => fireEvent.press(within(maison).getByText('Maison')));
    await settle();
    expect(isChecked('Maison')).toBe(true);
    await act(async () => fireEvent.press(within(box('Maison')).getByTestId('check-circle')));
    await settle();

    expect(isChecked('Maison')).toBe(false);
  });

  test('The shelves stay as they were', async () => {
    await showRanger(anItemIn(CUISINE), DEEP);
    await press(row('Tech'));
    expect(isShown('Dev')).toBe(true);
    await close();
    // The fiche, then the list « Tous les éléments » it was opened from.
    await goBack();
    await goBack();

    const tech = inLibraryList().getByRole('button', { name: /^Tech, / });
    expect(tech.props.accessibilityState).toEqual({ expanded: false });
  });

  test('VoiceOver says what is checked and names the gestures', async () => {
    const app = await showRanger(anItemIn(DEV, [CUISINE]), DEEP.slice(0, 2).concat(DEEP.slice(-1)));

    expect(box('Dev').props.accessibilityLabel).toBe(
      'Dev, dans Tech, catégorie principale, 1 élément',
    );
    expect(isChecked('Dev')).toBe(true);
    expect(actionsOf(box('Dev'))).toEqual([]);
    expect(isChecked('Cuisine')).toBe(true);
    expect(actionsOf(box('Cuisine'))).toEqual(['En principale']);
    expect(box('Tech').props.accessibilityLabel).toBe('Tech');
    expect(isChecked('Tech')).toBe(false);
    expect(row('Tech').props.accessibilityLabel).toBe('Tech, 1 élément');
    expect(row('Tech').props.accessibilityState).toEqual({ expanded: true });
    for (const control of [
      ...sheet().getAllByRole('checkbox'),
      row('Tech'),
      sheet().getByRole('button', { name: 'En principale, Cuisine' }),
    ]) {
      const { minHeight, minWidth } = styleOf(control);
      expect(Number(minHeight)).toBeGreaterThanOrEqual(tokens.sizes.target);
      // Nothing beside the box of a category that unfolds makes it as wide.
      expect(
        control === box('Tech') ? Number(minWidth) : tokens.sizes.target,
      ).toBeGreaterThanOrEqual(tokens.sizes.target);
    }

    await chooseAction(box('Cuisine'), 'En principale');
    await settle();
    expect(patches(app)).toEqual([filed(CUISINE, DEV)]);
  });

  test('the arrows turn at once with reduced motion', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    await showRanger(anItemIn(CUISINE), DEEP);
    const timing = jest.spyOn(Animated, 'timing');

    await press(row('Tech'));

    expect(row('Tech').props.accessibilityState).toEqual({ expanded: true });
    expect(timing).not.toHaveBeenCalled();
  });

  test('the box has the colour of its category, and a proposed one says it', async () => {
    const orange = '#BC5805';
    await showRanger(anItemIn(CUISINE), [
      aCategory(CUISINE, 'Cuisine', { color: orange, display_color: orange }),
      aCategory(TECH, 'Tech', { status: 'proposed', proposal_reason: 'Trois éléments.' }),
    ]);

    expect(styleOf(within(box('Cuisine')).getByTestId('check-circle'))).toMatchObject({
      // Its shade in the light theme.
      backgroundColor: '#96562A',
      borderColor: '#96562A',
    });
    expect(within(box('Tech')).getByText('Proposée')).toBeVisible();
    expect(box('Tech').props.accessibilityLabel).toBe('Tech, proposée, 0 élément');
  });
});

describe('The categories of an item are checked, one of them the main one', () => {
  test('Categories are checked and unchecked', async () => {
    const app = await showRanger(anItemIn(IA));

    await check('Infra', 'Dev', 'Infra');

    expect(patches(app).at(-1)).toEqual(filed(IA, DEV));
    expect(within(box('IA')).getByText('Principale')).toBeVisible();
    expect(sheet().getAllByText('En principale')).toHaveLength(1);
    expect(sheet().getByRole('button', { name: 'En principale, Dev' })).toBeVisible();
    await close();
    expect(fiche().getByText('Aussi dans Dev')).toBeVisible();
  });

  test('More than three categories are accepted', async () => {
    const app = await showRanger(anItemIn(IA));

    await check('Cuisine', 'Dev', 'Infra', 'Maison');

    expect(shownFiling()).toEqual([['IA'], ['Cuisine', 'Dev', 'Infra', 'Maison']]);
    expect(patches(app).at(-1)).toEqual(filed(IA, CUISINE, DEV, INFRA, MAISON));
    expect(alertsShown()).toEqual([]);
  });

  test('En principale exchanges the two', async () => {
    const app = await showRanger(anItemIn(IA, [INFRA]));
    const announced = announcements();

    await makeMain('Infra');
    await settle();

    expect(patches(app)).toEqual([filed(INFRA, IA)]);
    expect(within(box('Infra')).getByText('Principale')).toBeVisible();
    expect(sheet().getByRole('button', { name: 'En principale, IA' })).toBeVisible();
    expect(announced.mock.calls).toEqual([['Infra, catégorie principale']]);
  });

  test('Unchecking the main category makes the first of the tree the main one', async () => {
    // The server gives them by id: Dev is before Maison in the tree, whatever the ids.
    const item = anItemIn(IA, [MAISON, 20]);
    const app = await showRanger(item, [
      aCategory(IA, 'IA'),
      aCategory(20, 'Dev'),
      aCategory(MAISON, 'Maison'),
    ]);

    await check('IA');

    expect(shownFiling()).toEqual([['Dev'], ['Maison']]);
    expect(patches(app)).toEqual([filed(20, MAISON)]);
  });

  test('Those checked in the sheet come after, in the order they were', async () => {
    await showRanger(anItemIn(IA, [MAISON]));
    await check('Dev', 'Cuisine');

    const mains: unknown[] = [];
    for (const name of ['IA', 'Maison', 'Dev']) {
      await check(name);
      mains.push(shownFiling()[0]);
    }

    expect(mains).toEqual([['Maison'], ['Dev'], ['Cuisine']]);
  });

  test('Unchecking the last category puts the item in À trier and says it', async () => {
    const app = await showRanger(anItemIn(IA));
    const said = "Sans catégorie, l'élément est dans À trier.";
    const announced = announcements();
    expect(sheet().queryByText(said)).toBeNull();

    await check('IA');
    expect(sheet().getByText(said)).toBeVisible();
    expect(announced).toHaveBeenCalledWith(said);
    expect(patches(app)).toEqual([filed(null)]);

    await check('Cuisine');
    expect(within(box('Cuisine')).getByText('Principale')).toBeVisible();
    expect(sheet().queryByText(said)).toBeNull();
    expect(patches(app)).toEqual([filed(null), filed(CUISINE)]);
  });

  test('One category more than the server takes is refused in words', async () => {
    const others = Array.from({ length: 50 }, (_, index) => 100 + index);
    const app = await showRanger(anItemIn(IA, others), [
      ...FLAT,
      ...others.map((id) => aCategory(id, `Rayon ${id}`)),
    ]);

    await press(box('Dev'));
    await settle();

    expect(alertsShown()).toMatchObject([
      { title: '51 catégories au plus', message: 'Retires-en une pour en ajouter une autre.' },
    ]);
    expect(isChecked('Dev')).toBe(false);
    expect(patches(app)).toEqual([]);

    // Exchanging the main one, or taking one out, still works.
    await makeMain('Rayon 100');
    await settle();
    await check('Rayon 101', 'Dev');
    expect(patches(app)).toEqual([
      filed(100, IA, ...others.slice(1)),
      filed(100, IA, ...others.slice(2)),
      filed(100, IA, ...others.slice(2), DEV),
    ]);
  }, 60_000);

  test('a write the iPhone cannot keep is said, and the box is as it was', async () => {
    const item = anItemIn(IA);
    const app = await showRanger(item);
    jest.spyOn(app.engine, 'writeItem').mockRejectedValue(new Error('disk I/O error'));

    await check('Dev');

    expect(alertsShown()).toMatchObject([{ title: 'Enregistrement impossible' }]);
    expect(shownFiling()).toEqual([['IA'], []]);
    await close();
    expect(toastText()).toBeNull();
  });
});

describe('Ranger also gives the type', () => {
  test('A category and a type are given in one sheet', async () => {
    const item = anItemIn(DEV);
    const app = await showRanger(item);
    expect(sheet().getByText('Type')).toBeVisible();
    expect(sheet().getByText('La fiche garde sa mise en forme.')).toBeVisible();
    expect(within(type(sheet(), 'Guide vidéo')).getByText('Proposé')).toBeVisible();
    expect(type(sheet(), 'Astuce').props.accessibilityState).toMatchObject({ selected: true });

    await check('Cuisine');
    await press(type(sheet(), 'Tuto'));
    await settle();

    expect(patches(app)).toEqual([filed(DEV, CUISINE), { content_type: 'tutorial' }]);
    expect(type(sheet(), 'Tuto').props.accessibilityState).toMatchObject({ selected: true });
    expect(type(sheet(), 'Astuce').props.accessibilityState).toMatchObject({ selected: false });
    expect(app.pathname()).toBe(`/filing/${item.id}`);
  });

  test('touching the current type in Ranger writes nothing', async () => {
    const app = await showRanger(anItemIn(DEV));

    await press(type(sheet(), 'Astuce'));
    await settle();
    await close();

    expect(patches(app)).toEqual([]);
    expect(await app.queue.pending()).toEqual([]);
    expect(toastText()).toBeNull();
  });

  test('a failed write of the categories leaves the type given meanwhile', async () => {
    const app = await showRanger(anItemIn(IA));
    const fail = failingWrite(app);

    await press(box('Dev'));
    await press(type(sheet(), 'Tuto'));
    await fail();

    expect(alertsShown()).toMatchObject([{ title: 'Enregistrement impossible' }]);
    expect(shownFiling()).toEqual([['IA'], []]);
    expect(type(sheet(), 'Tuto').props.accessibilityState).toMatchObject({ selected: true });
    await close();
    expect(toastText()).toBe(`Type${NO_BREAK_SPACE}: Tuto.`);
  });

  test('a failed write of the type leaves the categories checked meanwhile', async () => {
    const app = await showRanger(anItemIn(IA));
    const fail = failingWrite(app);

    await press(type(sheet(), 'Tuto'));
    await press(box('Dev'));
    await fail();

    expect(shownFiling()).toEqual([['IA'], ['Dev']]);
    expect(type(sheet(), 'Astuce').props.accessibilityState).toMatchObject({ selected: true });
  });

  test('A type created from Ranger can be given at once', async () => {
    const item = anItemIn(DEV);
    const app = await showRanger(item);
    const podcast = aContentType('podcast', 'Podcast', { has_template: false });
    const { fallback } = app.writes;
    app.writes.fallback = (seen) =>
      seen.method === 'POST' ? writeAnswers.created(podcast) : fallback(seen);

    await press(sheet().getByRole('button', { name: 'Nouveau type' }));
    await settle();
    expect(app.pathname()).toBe('/type/new');
    await fireEvent.changeText(screen.getByLabelText('Nom'), 'Podcast');
    await settle(50);
    await press(screen.getByRole('button', { name: 'Créer' }));
    await settle();
    await app.syncs({ contentTypes: [podcast] }, 'T3');
    await settle();

    expect(app.pathname()).toBe(`/filing/${item.id}`);
    expect(type(sheet(), 'Astuce').props.accessibilityState).toMatchObject({ selected: true });
    expect(patches(app)).toEqual([]);
    await press(type(sheet(), 'Podcast'));
    await settle();
    expect(patches(app)).toEqual([{ content_type: 'podcast' }]);
  });
});

describe('The type is chosen from the header', () => {
  test('A type is chosen in two touches', async () => {
    const item = anItemIn(DEV, [], { site_name: 'exemple.fr', reading_minutes: 4 });
    const app = await showFiche(item);
    const written = () => allTexts(screen.getByTestId('fiche-template')).map(textOf);
    const before = written();

    await press(fiche().getByRole('button', { name: 'Type, exemple.fr · Astuce · 4 min' }));
    await settle();
    expect(app.pathname()).toBe(`/item-type/${item.id}`);
    expect(typeSheet().getByText('La fiche garde sa mise en forme.')).toBeVisible();
    await press(type(typeSheet(), 'Tuto'));
    await settle();

    expect(patches(app)).toEqual([{ content_type: 'tutorial' }]);
    expect(app.pathname()).toBe(`/item/${item.id}`);
    expect(fiche().getByText('exemple.fr · Tuto · 4 min')).toBeVisible();
    expect(written()).toEqual(before);
  });

  test('An item without a type is given one', async () => {
    const item = anItem({
      title: 'Journal',
      is_private: true,
      status: 'extracted',
      reading_minutes: null,
    });
    const app = await showFiche(item);

    await press(fiche().getByText('Choisir un type'));
    await settle();
    // It has no fiche to keep.
    expect(typeSheet().queryByText('La fiche garde sa mise en forme.')).toBeNull();
    await press(type(typeSheet(), 'Note'));
    await settle();

    expect(fiche().getByText('example.com · Note')).toBeVisible();
    expect(app.writes.requests.map(({ method, path, body }) => [method, path, body])).toEqual([
      ['PATCH', `/api/items/${item.id}`, { content_type: 'note' }],
    ]);
  });

  test('the sheet stays open when the type could not be kept', async () => {
    const item = anItemIn(DEV);
    const app = await showFiche(item);
    await chooseTypeOf();
    await settle();
    const fail = failingWrite(app);

    await press(type(typeSheet(), 'Tuto'));
    await fail();

    expect(alertsShown()).toMatchObject([{ title: 'Enregistrement impossible' }]);
    expect(app.pathname()).toBe(`/item-type/${item.id}`);
    expect(type(typeSheet(), 'Astuce').props.accessibilityState).toMatchObject({ selected: true });
  });

  test('Touching the current type writes nothing', async () => {
    const item = anItemIn(DEV);
    const app = await showFiche(item);
    await chooseTypeOf();
    await settle();

    await press(type(typeSheet(), 'Astuce'));
    await settle();

    expect(app.pathname()).toBe(`/item/${item.id}`);
    expect(patches(app)).toEqual([]);
    expect(await app.queue.pending()).toEqual([]);
    expect(toastText()).toBeNull();
  });
});

describe('A filing made from the fiche can be undone', () => {
  const COLON = `${NO_BREAK_SPACE}:`;
  const hasUndo = () =>
    within(screen.getByTestId('toast')).queryByRole('button', { name: 'Annuler' }) !== null;

  test('Annuler brings back every category', async () => {
    const app = await showRanger(anItemIn(IA, [INFRA]));
    await check('IA', 'Infra', 'Cuisine');
    await close();
    expect(toastText()).toBe('Rangé dans Cuisine.');
    expect(fiche().getByText('Cuisine')).toBeVisible();

    await pressUndo();
    await settle();

    expect(fiche().getByText('IA')).toBeVisible();
    expect(fiche().getByText('Aussi dans Infra')).toBeVisible();
    expect(patches(app).at(-1)).toEqual(filed(IA, INFRA));
  });

  test('A filing that ends as it began says nothing', async () => {
    await showRanger(anItemIn(DEV));
    await check('Cuisine', 'Cuisine');
    await close();

    expect(toastText()).toBeNull();
    expect(fiche().getByText('Dev')).toBeVisible();
    expect(fiche().queryByText(/^Aussi dans/)).toBeNull();
  });

  test('an item left in À trier is said, and undone', async () => {
    const app = await showRanger(anItemIn(DEV));
    await check('Dev');
    await close();
    expect(toastText()).toBe('Dans À trier.');

    await pressUndo();
    await settle();

    expect(patches(app)).toEqual([filed(null), filed(DEV)]);
  });

  test('Annuler brings back the type', async () => {
    const app = await showFiche(anItemIn(DEV));
    await chooseTypeOf();
    await settle();
    await press(type(typeSheet(), 'Tuto'));
    await settle();
    expect(toastText()).toBe(`Type${COLON} Tuto.`);

    await pressUndo();
    await settle();

    expect(fiche().getByText(/ · Astuce · /)).toBeVisible();
    expect(patches(app).at(-1)).toEqual({ content_type: 'tip' });
  });

  test('Annuler brings back the categories and the type', async () => {
    const app = await showRanger(anItemIn(DEV));
    await check('Cuisine', 'Dev');
    await press(type(sheet(), 'Tuto'));
    await settle();
    await close();
    expect(toastText()).toBe(`Rangé dans Cuisine. Type${COLON} Tuto.`);

    await pressUndo();
    await settle();

    expect(fiche().getByText('Dev')).toBeVisible();
    expect(fiche().getByText(/ · Astuce · /)).toBeVisible();
    expect(patches(app).slice(-2)).toEqual([filed(DEV), { content_type: 'tip' }]);
  });

  test('A first type is said without Annuler', async () => {
    await showFiche(anItemIn(DEV, [], { content_type: null }));
    await chooseTypeOf();
    await settle();
    await press(type(typeSheet(), 'Note'));
    await settle();

    expect(toastText()).toBe(`Type${COLON} Note.`);
    expect(hasUndo()).toBe(false);
  });

  test('Annuler brings back the categories and leaves a first type', async () => {
    const app = await showRanger(anItemIn(DEV, [], { content_type: null }));
    await check('Cuisine');
    await press(type(sheet(), 'Note'));
    await settle();
    await close();
    expect(toastText()).toBe(`Rangé dans Dev. Type${COLON} Note.`);

    await pressUndo();
    await settle();

    expect(patches(app)).toEqual([filed(DEV, CUISINE), { content_type: 'note' }, filed(DEV)]);
    expect(toastText()).toBe(`Le type reste${COLON} Note.`);
  });

  test('without network, what Annuler brings back takes the place of what waited', async () => {
    const item = anItemIn(DEV);
    const app = await showRanger(item);
    app.writes.networkOff = true;
    await check('Cuisine');
    await close();

    await pressUndo();
    await settle();

    expect(fiche().getByText('Dev')).toBeVisible();
    app.writes.networkOff = false;
    await app.syncs({ items: [item] });
    await settle();
    expect(patches(app)).toEqual([filed(DEV)]);
  });

  test('A category deleted meanwhile is not brought back', async () => {
    const item = anItemIn(IA);
    const app = await showRanger(item);
    await check('Cuisine', 'IA');
    await close();
    const sentBefore = patches(app).length;
    await app.syncs({ deletedCategories: [IA] }, 'T3');

    await pressUndo();
    await settle();

    expect(patches(app)).toHaveLength(sentBefore);
    expect(toastText()).toBe("Une de ces catégories n'existe plus. L'élément reste où il est.");
    expect(fiche().getByText('Cuisine')).toBeVisible();
  });

  test('a deleted category and a first type are both said', async () => {
    const app = await showRanger(anItemIn(IA, [], { content_type: null }));
    await check('Cuisine', 'IA');
    await press(type(sheet(), 'Note'));
    await settle();
    await close();
    await app.syncs({ deletedCategories: [IA] }, 'T3');

    await pressUndo();
    await settle();

    expect(toastText()).toBe(
      `Une de ces catégories n'existe plus. L'élément reste où il est. Le type reste${COLON} Note.`,
    );
  });

  test('a category merged from elsewhere is not said with the type given', async () => {
    const item = anItemIn(IA);
    const app = await showRanger(item);
    const moved = { ...item, category_id: DEV };
    const { server, writes } = following(moved);
    server(app.server);
    writes(app.writes);
    await app.syncs({ items: [moved], deletedCategories: [IA] }, 'T3');
    await settle();

    await press(type(sheet(), 'Tuto'));
    await settle();
    await close();

    expect(patches(app)).toEqual([{ content_type: 'tutorial' }]);
    expect(toastText()).toBe(`Type${COLON} Tuto.`);
  });

  test('An item moved from elsewhere after the last gesture is not said', async () => {
    const item = anItemIn(IA);
    const app = await showRanger(item);
    await check('Cuisine');

    await app.syncs({ items: [{ ...item, category_id: MAISON }] }, 'T3');
    expect(shownFiling()).toEqual([['Maison'], []]);
    await close();

    expect(toastText()).toBeNull();
    expect(fiche().getByText('Maison')).toBeVisible();
    expect(patches(app)).toEqual([filed(IA, CUISINE)]);
  });

  test('then only the type given is said, and undone alone', async () => {
    const item = anItemIn(IA);
    const app = await showRanger(item);
    await check('Cuisine');
    await press(type(sheet(), 'Tuto'));
    await settle();

    const moved = { ...item, category_id: MAISON, content_type: 'tutorial' };
    await app.syncs({ items: [moved] }, 'T3');
    await close();
    expect(toastText()).toBe(`Type${COLON} Tuto.`);
    await pressUndo();
    await settle();

    expect(patches(app)).toEqual([
      filed(IA, CUISINE),
      { content_type: 'tutorial' },
      { content_type: 'tip' },
    ]);
  });

  test('a type changed from elsewhere after the last gesture is not said', async () => {
    const item = anItemIn(IA);
    const app = await showRanger(item);
    await press(type(sheet(), 'Tuto'));
    await settle();

    await app.syncs({ items: [{ ...item, content_type: 'note' }] }, 'T3');
    await close();

    expect(toastText()).toBeNull();
    expect(patches(app)).toEqual([{ content_type: 'tutorial' }]);
  });

  test('a change that could not be kept leaves the one before it, with its Annuler', async () => {
    const app = await showRanger(anItemIn(IA));
    await check('IA', 'Cuisine');
    const fail = failingWrite(app);

    await press(box('Dev'));
    expect(shownFiling()).toEqual([['Cuisine'], ['Dev']]);
    await fail();
    expect(shownFiling()).toEqual([['Cuisine'], []]);
    await close();
    expect(toastText()).toBe('Rangé dans Cuisine.');
    await pressUndo();
    await settle();

    expect(patches(app).at(-1)).toEqual(filed(IA));
  });

  test('an Annuler the iPhone cannot keep is said, and the item stays', async () => {
    const app = await showRanger(anItemIn(DEV));
    await check('Cuisine');
    await close();
    const sentBefore = patches(app);
    const fail = failingWrite(app);

    await pressUndo();
    await fail();

    expect(alertsShown()).toMatchObject([{ title: 'Enregistrement impossible' }]);
    expect(fiche().getByText('Aussi dans Cuisine')).toBeVisible();
    expect(patches(app)).toEqual(sentBefore);
  });

  test.each([
    ['a category it no longer has', 400, 'urn:hippo:problem:unknown-category', 1],
    ['anything else', 400, 'urn:hippo:problem:invalid-request', 1],
    // Dropped without a word (RG-102).
    ['an item it no longer has', 404, 'urn:hippo:problem:not-found', 0],
  ])(
    'A change the server refuses leaves the box as it was: %s',
    async (_, status, problem, said) => {
      const app = await showRanger(anItemIn(IA));
      app.writes.answer(writeAnswers.problem(status, problem));

      await check('Dev');

      expect(alertsShown()).toHaveLength(said);
      expect(shownFiling()).toEqual([['IA'], []]);
      await close();
      expect(toastText()).toBeNull();
      expect(fiche().getByText('IA')).toBeVisible();
      expect(fiche().queryByText(/^Aussi dans/)).toBeNull();
    },
  );

  test('a type the server refuses leaves the one the item has', async () => {
    const app = await showRanger(anItemIn(IA));
    app.writes.answer(writeAnswers.problem(400, 'urn:hippo:problem:unknown-content-type'));

    await press(type(sheet(), 'Tuto'));
    await settle();

    expect(type(sheet(), 'Astuce').props.accessibilityState).toMatchObject({ selected: true });
    await close();
    expect(toastText()).toBeNull();
  });
});

describe('The tree of Ranger holds whatever it is given', () => {
  /** Five levels, one long name at each. */
  const long = (level: number) =>
    `Niveau ${level} avec un nom qui dépasse largement la largeur d'un iPhone`;
  const FIVE = [1, 2, 3, 4, 5].map((level) =>
    aCategory(level, long(level), { parent_id: level === 1 ? null : level - 1 }),
  );

  test.each([1, 3.571])('five levels of long names, at the text size %s', async (scale) => {
    await showRanger(anItemIn(5, [4]), FIVE);
    await setFontScale(scale);

    const step = scale === 1 ? tokens.spacing.xl : tokens.spacing.sm;
    expect(
      sheet()
        .getAllByRole('checkbox')
        .map((shown) => styleOf(shown).paddingLeft),
    ).toEqual([0, 1, 2, 3, 4].map((depth) => tokens.spacing.lg + depth * step));
    for (const level of [1, 2, 3, 4, 5]) {
      const [name] = sheet().getAllByText(long(level));
      expect(name?.props.numberOfLines).toBeUndefined();
    }
    // « En principale » goes under the name when both do not fit on a line.
    const line = sheet().getAllByTestId('category')[3]!;
    expect(styleOf(line)).toMatchObject({ flexDirection: 'row', flexWrap: 'wrap' });
  });

  test('ten categories checked among a hundred', async () => {
    const hundred = Array.from({ length: 100 }, (_, index) =>
      aCategory(index + 1, `Rayon ${String(index + 1).padStart(3, '0')}`, {
        parent_id: index % 10 === 0 ? null : index - (index % 10) + 1,
      }),
    );
    // One in each root but the first, which holds the main one.
    const others = Array.from({ length: 9 }, (_, index) => (index + 1) * 10 + 2);
    const app = await showRanger(anItemIn(2, others), hundred);

    // Every root is unfolded, for the one of its categories that is checked.
    expect(labels()).toHaveLength(100);
    expect(sheet().getAllByRole('checkbox', { checked: true })).toHaveLength(10);
    await makeMain('Rayon 092');
    await settle();

    expect(patches(app)).toEqual([filed(92, 2, ...others.slice(0, -1))]);
  }, 60_000);

  test('without any category, only the types are shown', async () => {
    await showRanger(anItem({ title: 'Journal', is_private: true, fiche: genericExample() }), []);

    expect(sheet().queryAllByRole('checkbox')).toEqual([]);
    expect(sheet().getByText('Aucune catégorie.')).toBeVisible();
    expect(type(sheet(), 'Note')).toBeVisible();
  });
});
