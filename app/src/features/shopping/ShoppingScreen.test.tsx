// The shopping list (shopping-list-screen, design D7), on the app's real routes. The names and the
// amounts of its rows are in `rows.test.ts`, their aisles in `aisles.test.ts`.
import { fireEvent, isHiddenFromAccessibility, screen } from 'expo-router/testing-library';
import { AccessibilityInfo } from 'react-native';

import { recipeExample } from '@/features/fiche/__fixtures__/fiche';
import { setFontScale } from '@/features/library/__fixtures__/entries';
import {
  anItem,
  aShoppingLine,
  startingContentTypes,
  type Item,
  type ShoppingLine,
} from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { symbolsOf } from '@/ui/__fixtures__/state';
import { captureConsole } from '@/testing/captureConsole';
import { writeAnswers } from '@/testing/fakeWrites';
import {
  actionsOf,
  alertsShown,
  allTexts,
  chooseAction,
  inTop,
  menuChildStylesOf,
  menuTitlesOf,
  moveKeyboard,
  press,
  pressAlertButton,
  pressTab,
  renderApp,
  settle,
  styleOf,
  textOf,
  topBar,
  topBarItems,
  topTitle,
  within,
  type App,
  type AppOptions,
  type Host,
} from '@/testing/renderApp';

import tokens from '@/ui/theme/tokens.json';

import { onionsOfTwo, plain, recipeLines } from './__fixtures__/lines';

afterEach(async () => {
  jest.restoreAllMocks();
  await setFontScale();
  await tearDown();
});

const aRecipe = (overrides: Partial<Item> = {}) =>
  anItem({ fiche: recipeExample(), content_type: 'recipe', ...overrides });

/** The list opened from the library, without network unless `online`. */
async function openList(
  shopping: ShoppingLine[] | undefined,
  { online = false, ...options }: AppOptions & { online?: boolean } = {},
): Promise<App> {
  const app = await renderApp({
    content: { items: [anItem()], contentTypes: startingContentTypes() },
    shopping,
    writes: (writes) => {
      writes.networkOff = !online;
    },
    ...options,
  });
  await pressTab('library');
  await press(inTop('library').getByRole('button', { name: /^Liste de courses/ }));
  await settle();
  return app;
}

const list = () => within(screen.getByTestId('shopping-list'));
const row = (name: string | RegExp) =>
  list().getByRole('checkbox', { name: typeof name === 'string' ? new RegExp(`^${name}`) : name });
const button = (name: string) => inTop('library').getByRole('button', { name });
const field = () => screen.getByLabelText('Ajouter à la liste de courses');
const hidden = { includeHiddenElements: true };
const readIn = (view: Host) =>
  allTexts(view)
    .filter((text) => !isHiddenFromAccessibility(text))
    .map((text) => plain(textOf(text)));
/** What is written on the sea. */
const water = () => readIn(screen.getByTestId('sea-water'));
/** Every text of the list, in order, under its sea. */
const texts = () => readIn(screen.getByTestId('shopping-list')).slice(water().length);
/** Whether each line of a name is struck (`Unrolled`), as iOS tells its lines. */
async function strokesOf(line: Host, name: string, widths = [60]): Promise<boolean[]> {
  await fireEvent(within(line).getByText(name), 'textLayout', {
    nativeEvent: {
      lines: widths.map((width, index) => ({
        text: name,
        x: 0,
        y: 20 * index,
        width,
        height: 20,
        ascender: 16,
        descender: 4,
        capHeight: 12,
        xHeight: 9,
      })),
    },
  });
  return within(line)
    .getAllByTestId('name-stroke', hidden)
    .map((stroke) => {
      const [frame] = within(stroke).getAllByTestId('unrolled', hidden);
      return JSON.stringify(styleOf(frame!).transform) === '[{"translateX":"0%"}]';
    });
}
/** The number beside the title of an aisle. */
const countOf = (aisle: string) => {
  const heading = list().getByRole('header', { name: aisle }).parent!;
  // The first text: over it, others roll to it.
  return textOf(allTexts(within(heading).getByTestId('aisle-count', hidden))[0]!);
};
const type = async (text: string) => {
  await fireEvent.changeText(field(), text);
  await fireEvent(field(), 'submitEditing');
  await settle();
};
const announced = () =>
  jest.mocked(AccessibilityInfo.announceForAccessibility).mock.calls.map(([text]) => text);

describe('The list follows the aisles of a shop', () => {
  test('its rows are under the titles of their aisles, with their amount and their detail', async () => {
    await setFontScale(1);
    await openList([aShoppingLine('éponges'), ...onionsOfTwo(), aShoppingLine('ficelle')]);

    expect(topTitle('library')).toBe('Courses');
    expect(texts()).toEqual([
      ...['Fruits et légumes', 'Oignon', 'Curry 1 ½ · Tarte 2', '4'],
      ...['Maison', 'Éponges', 'Ajouté à la main'],
      ...['Autres', 'Ficelle', 'Ajouté à la main'],
    ]);
    expect(plain(String(row('Oignon').props.accessibilityLabel))).toBe(
      'Oignon, 4, Curry 1 ½ · Tarte 2',
    );
  });

  test('a long title is cut in the detail, and read whole', async () => {
    const title = 'Curry de pois chiches aux épinards';
    await openList(recipeLines(title, { written: 4 }, [['1', 'oignon']]));

    expect(texts()).toContain('Curry de pois chiches…');
    expect(row('Oignon').props.accessibilityLabel).toBe(`Oignon, 1, ${title}`);
  });

  test('at the accessibility sizes, the amount goes under the name', async () => {
    await setFontScale(2);
    await openList(onionsOfTwo());

    expect(allTexts(row('Oignon')).map((text) => plain(textOf(text)))).toEqual([
      'Oignon',
      '4',
      'Curry 1 ½ · Tarte 2',
    ]);
  });
});

describe('Each aisle has its look', () => {
  test('An aisle is told by its icon', async () => {
    await openList([aShoppingLine('oignon'), aShoppingLine('éponges')]);

    const plates = list().getAllByTestId('aisle-icon', hidden);
    const drawn = plates.map((plate) => [symbolsOf(plate)[0], styleOf(plate).backgroundColor]);
    expect(drawn).toEqual([
      ['leaf', '#4B6A3B'],
      ['house', '#34587C'],
    ]);
    expect(plates.every((plate) => isHiddenFromAccessibility(plate))).toBe(true);
    const read = list().getAllByRole('header').slice(1);
    expect(read.map(textOf)).toEqual(['Fruits et légumes', 'Maison']);
    expect([countOf('Fruits et légumes'), countOf('Maison')]).toEqual(['1', '1']);
    expect(texts()).not.toContain('1');
  });
});

describe('A row is ticked and goes to the basket', () => {
  test('an ingredient in the basket and asked again has a row in each', async () => {
    const [curry, tart] = onionsOfTwo() as [ShoppingLine, ShoppingLine];
    await openList([{ ...curry, ticked: true }, tart]);

    const rows = list().getAllByRole('checkbox', { name: /^Oignon/ });

    expect(rows.map((shown) => shown.props.accessibilityState.checked)).toEqual([false, true]);
    await press(rows[0]!);
    await settle();
    expect(list().getAllByRole('checkbox', { name: /^Oignon/ })).toHaveLength(1);
  });

  test('Ticking moves a row to the basket and back', async () => {
    const app = await openList(onionsOfTwo());
    jest.mocked(AccessibilityInfo.announceForAccessibility).mockClear();

    await press(row('Oignon'));
    await settle();

    expect(row('Oignon')).toBeChecked();
    expect(texts()).toContain('Dans le panier · 1');
    expect(texts()).not.toContain('Fruits et légumes');
    expect(await strokesOf(row('Oignon'), 'Oignon')).toEqual([true]);
    expect((await app.shopping.pending()).map(({ change }) => change.tick?.ids)).toEqual([
      [expect.any(String), expect.any(String)],
    ]);

    await press(row('Oignon'));
    await settle();

    expect(row('Oignon')).not.toBeChecked();
    expect(await strokesOf(row('Oignon'), 'Oignon')).toEqual([false]);
    expect(texts()).toContain('Fruits et légumes');
    expect(texts().join()).not.toContain('Dans le panier');
    expect(announced()).toEqual(['Oignon, dans le panier', 'Oignon, à acheter']);
  });

  test('a long name is struck on each of its lines, from its left', async () => {
    const name = 'Lait de coco entier sans sucre ajouté';
    await openList([aShoppingLine(name)]);
    expect(await strokesOf(row(name), name, [280, 90])).toEqual([false, false]);

    await press(row(name));

    expect(await strokesOf(row(name), name, [280, 90])).toEqual([true, true]);
    const strokes = within(row(name)).getAllByTestId('name-stroke', hidden);
    const [first, second] = strokes.map((stroke) => Number(styleOf(stroke).top));
    expect(second! - first!).toBe(20);
    for (const stroke of strokes) {
      expect(isHiddenFromAccessibility(stroke)).toBe(true);
    }
  });

  test('A row just ticked is struck where it is, while the count and VoiceOver say it, then goes', async () => {
    await openList(
      ['café', 'riz', 'pâtes'].map((name) => aShoppingLine(name, { ticked: name === 'café' })),
    );
    jest.mocked(AccessibilityInfo.announceForAccessibility).mockClear();
    const labels = () =>
      list()
        .getAllByRole('checkbox')
        .map(({ props }) => String(props.accessibilityLabel).split(',')[0]);
    expect(labels()).toEqual(['Riz', 'Pâtes', 'Café']);

    await press(row('Riz'));

    expect(labels()).toEqual(['Riz', 'Pâtes', 'Café']);
    expect(row('Riz')).toBeChecked();
    expect(await strokesOf(row('Riz'), 'Riz')).toEqual([true]);
    expect(countOf('Épicerie')).toBe('1');
    expect(texts()).toContain('Dans le panier · 2');
    expect(announced()).toEqual(['Riz, dans le panier']);

    await settle();
    expect(labels()).toEqual(['Pâtes', 'Café', 'Riz']);
  });

  test('Rows ticked one right after the other all go, and none moves in between', async () => {
    const app = await openList(['café', 'riz', 'pâtes'].map((name) => aShoppingLine(name)));

    for (const name of ['Café', 'Riz', 'Pâtes']) {
      await press(row(name));
      await settle(200);
      expect(texts()).toContain('Épicerie');
      expect(texts().join()).not.toContain('Dans le panier');
    }
    await settle();

    expect(texts()).not.toContain('Épicerie');
    expect(texts()).toContain('Dans le panier · 3');
    expect(await app.shopping.pending()).toHaveLength(3);
  });

  test('Two touches at once on a row tick it once', async () => {
    const app = await openList([aShoppingLine('café')]);
    const coffee = row('Café');

    await fireEvent.press(coffee);
    await fireEvent.press(coffee);
    await settle();

    expect(row('Café')).toBeChecked();
    expect(await app.shopping.pending()).toHaveLength(1);
  });

  test('A row touched again before it goes stays where it is, not ticked', async () => {
    const app = await openList([aShoppingLine('café')]);

    await press(row('Café'));
    await press(row('Café'));
    await settle();

    expect(row('Café')).not.toBeChecked();
    expect(texts()).toContain('Épicerie');
    expect((await app.shopping.pending()).map(({ change }) => change.tick?.ticked)).toEqual([
      true,
      false,
    ]);
  });

  test('What is in the basket is not bought twice', async () => {
    const [bought, asked] = [
      ...recipeLines('Curry', { written: 4 }, [['2', 'oignons']]),
      ...recipeLines('Tarte', { written: 4 }, [['1', 'oignon']]),
    ];
    await openList([{ ...bought!, ticked: true }, asked!]);

    const rows = list().getAllByRole('checkbox', { name: /^Oignon/ });
    expect(rows.map((each) => plain(String(each.props.accessibilityLabel)))).toEqual([
      'Oignon, 1, Tarte',
      'Oignons, 2, Curry',
    ]);
    expect(rows[0]).not.toBeChecked();
    expect(rows[1]).toBeChecked();
    expect(texts()).toContain('Dans le panier · 1');
  });

  test('The ticked rows are removed together', async () => {
    const [coffee, rice, milk] = ['café', 'riz', 'lait'].map((name) =>
      aShoppingLine(name, { ticked: name !== 'lait' }),
    );
    await openList([coffee, rice, milk] as ShoppingLine[]);
    expect(texts()).toContain('Dans le panier · 2');
    expect(styleOf(button('Retirer les cochés')).minHeight).toBe(44);

    await press(button('Retirer les cochés'));
    await settle();

    expect(
      list()
        .getAllByRole('checkbox')
        .map((line) => line.props.accessibilityLabel),
    ).toEqual(['Lait, Ajouté à la main']);
    expect(texts().join()).not.toContain('Dans le panier');
  });

  test('Emptying the list asks first', async () => {
    // What is in the basket goes too.
    await openList(
      ['café', 'riz', 'lait'].map((name) => aShoppingLine(name, { ticked: name === 'riz' })),
    );

    await press(button('Vider la liste'));
    expect(alertsShown().map(({ title }) => title)).toEqual(['Vider la liste ?']);
    await pressAlertButton('Annuler');
    await settle();
    expect(list().getAllByRole('checkbox')).toHaveLength(3);

    await press(button('Vider la liste'));
    await pressAlertButton('Vider');
    await settle();

    expect(list().queryAllByRole('checkbox')).toEqual([]);
    expect(list().getByText('Rien à acheter')).toBeVisible();
    expect(button('Vider la liste')).toBeDisabled();
  });
});

describe('A line is typed by hand', () => {
  test('Two lines are typed one after the other', async () => {
    const app = await openList([]);
    const input = field();

    await type('café');
    await type('  ');
    await type('  éponges  ');

    expect(
      list()
        .getAllByRole('checkbox')
        .map((line) => line.props.accessibilityLabel),
    ).toEqual(['Café, Ajouté à la main', 'Éponges, Ajouté à la main']);
    expect(await app.shopping.pending()).toHaveLength(2);
    expect(field().props.value).toBe('');
    // The same field, which iOS leaves focused when it is validated.
    expect(field()).toBe(input);
    expect(field().props.submitBehavior).toBe('submit');
  });

  test('what could not be kept is said and given back', async () => {
    let full = false;
    await openList([], {
      openQueue: async (db) => ({
        ...db,
        write: (task) => (full ? Promise.reject(new Error('disk full')) : db.write(task)),
      }),
    });
    full = true;

    await type('café');

    expect(alertsShown().map(({ title }) => title)).toEqual(["La liste n'a pas pu être modifiée"]);
    expect(field().props.value).toBe('café');
  });

  test('the keyboard leaves room to the last rows', async () => {
    await openList([aShoppingLine('café')]);
    const room = () =>
      Number(screen.getByTestId('shopping-list').props.contentContainerStyle.paddingBottom);
    const before = room();

    await moveKeyboard(336);

    expect(room() - before).toBe(336);
  });
});

describe('A row has its own gestures', () => {
  test('A row leads to its recipes', async () => {
    const curry = aRecipe({ title: 'Curry' });
    const deleted = anItem();
    const app = await openList(
      [
        ...recipeLines('Curry', { written: 4, itemId: curry.id }, [['1', 'oignon']]),
        ...recipeLines('Tarte', { written: 4, itemId: deleted.id }, [['2', 'oignons']]),
        aShoppingLine('café'),
      ],
      { content: { items: [curry] } },
    );

    expect(actionsOf(row('Oignon'))).toEqual(['Voir la recette', 'Retirer']);
    expect(actionsOf(row('Café'))).toEqual(['Retirer']);
    expect(menuTitlesOf('check-row')).toEqual(['Retirer']);

    await chooseAction(row('Oignon'), 'Voir la recette');
    expect(app.pathname()).toBe(`/item/${curry.id}`);
  });

  test('each recipe is named when a row has several', async () => {
    const [curry, tart] = ['Curry', 'Tarte'].map((title) => aRecipe({ title })) as [Item, Item];
    await openList(
      [
        ...recipeLines('Curry', { written: 4, itemId: curry.id }, [['1', 'oignon']]),
        ...recipeLines('Tarte', { written: 4, itemId: tart.id }, [['2', 'oignons']]),
      ],
      { content: { items: [curry, tart] } },
    );

    expect(actionsOf(row('Oignon')).map(plain)).toEqual([
      'Voir la recette : Curry',
      'Voir la recette : Tarte',
      'Retirer',
    ]);

    await chooseAction(row('Oignon'), 'Retirer');
    await settle();
    expect(list().getByText('Rien à acheter')).toBeVisible();
  });

  test('the style of a row is one plain object, which the native menu keeps', async () => {
    await openList([aShoppingLine('café')]);

    const styles = menuChildStylesOf('check-row');
    expect(styles.length).toBeGreaterThan(0);
    expect(styles.every((style) => typeof style === 'object' && !Array.isArray(style))).toBe(true);
  });
});

describe('The list says what it is worth', () => {
  test('A list up to date starts with its field', async () => {
    await openList([aShoppingLine('café')], { online: true });

    expect(screen.queryByTestId('shopping-worth')).toBeNull();
    const [first] = texts();
    expect(first).toBe('Épicerie');
    expect(water()).toEqual(['1 à prendre']);
  });

  test('Changes that wait are counted', async () => {
    const [coffee, rice] = [aShoppingLine('café'), aShoppingLine('riz')];
    const app = await openList([coffee, rice]);

    await press(row('Café'));
    await settle();
    expect(texts()).toContain('1 changement à envoyer');
    await press(row('Riz'));
    await settle();
    expect(texts()).toContain('2 changements à envoyer');

    app.writes.networkOff = false;
    app.writes.answer(
      writeAnswers.ok({
        lines: [
          { ...coffee, ticked: true },
          { ...rice, ticked: true },
        ],
      }),
    );
    app.engine.requestReplay();
    await settle();

    expect(texts().join()).not.toContain('à envoyer');
    expect(texts()).toContain('Dans le panier · 2');
  });

  test('A change sent at once is not said to wait', async () => {
    const coffee = aShoppingLine('café');
    await openList([coffee], {
      online: true,
      writes: (writes) => writes.answer(writeAnswers.ok({ lines: [{ ...coffee, ticked: true }] })),
    });

    await press(row('Café'));
    expect(screen.queryByTestId('shopping-worth')).toBeNull();
    await settle();

    expect(screen.queryByTestId('shopping-worth')).toBeNull();
    expect(texts()).toContain('Dans le panier · 1');
  });

  test('An empty list leads to the recipes', async () => {
    const app = await openList([], {
      content: { items: [aRecipe()], contentTypes: startingContentTypes() },
    });
    expect(list().getByText('Rien à acheter')).toBeVisible();
    expect(field()).toBeVisible();

    await press(button('Voir les recettes'));
    await settle();

    expect(app.pathname()).toBe('/list');
    expect(topTitle('library')).toBe('Recette');
  });

  test('without a recipe in the copy, an empty list offers none', async () => {
    await openList([]);

    expect(list().getByText('Rien à acheter')).toBeVisible();
    expect(list().queryByText('Voir les recettes')).toBeNull();
  });

  test('A list never received does not say that there is nothing to buy', async () => {
    await openList(undefined, {
      server: (server) => {
        server.fallback = () => answers.noAnswer();
      },
    });
    expect(list().getByText('Liste pas encore reçue')).toBeVisible();
    expect(list().queryByText('Rien à acheter')).toBeNull();

    await type('café');

    expect(row('Café')).toBeVisible();
    expect(list().queryByText('Rien à acheter')).toBeNull();
  });

  test('an unavailable copy says so, without a field, a sea nor its bar', async () => {
    const app = await renderApp({
      initialUrl: '/shopping',
      content: {},
      shopping: [],
      openDb: async () => null,
    });

    expect(app.pathname()).toBe('/shopping');
    expect(list().getByText("Ferme puis rouvre l'appli.")).toBeVisible();
    expect(screen.queryByLabelText('Ajouter à la liste de courses')).toBeNull();
    expect(screen.queryByTestId('shopping-sea', hidden)).toBeNull();
    expect(inTop('library').queryByTestId('scene-strip', hidden)).toBeNull();
    expect(topBar('library')).toMatchObject({
      title: 'Courses',
      titleColor: tokens.colors.light.text,
      translucent: false,
    });
    expect(topBarItems('library').map(({ menu }) => menu?.items?.[0]?.disabled)).toEqual([true]);
  });
});

test('The list logs nothing, even when every change fails', async () => {
  const printed = captureConsole();
  await openList([aShoppingLine('secret de famille')], {
    online: true,
    writes: (writes) => {
      writes.fallback = () => writeAnswers.problem(500);
    },
  });

  await press(row('Secret de famille'));
  await type('cadeau surprise');

  expect(printed()).not.toMatch(/secret|cadeau/i);
});
