// A recipe put in the shopping list from its fiche, and brought up to date (shopping-list-screen,
// recipe-portions, design D6), on the app's real routes and without network: what is shown is the
// list held with the changes of the queue.
import { act, screen } from 'expo-router/testing-library';

import {
  anAnalysedItem,
  changePassages,
  openFiche,
  recipeExample,
} from '@/features/fiche/__fixtures__/fiche';
import {
  aPassage,
  aShoppingLine,
  startingContentTypes,
  type Item,
  type ShoppingLine,
} from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import {
  alertsShown,
  goBack,
  inTop,
  press,
  renderApp,
  settle,
  styleOf,
  textOf,
  within,
  type App,
} from '@/testing/renderApp';
import { themeFor } from '@/ui/theme/theme';

import { plain, recipeLines } from './__fixtures__/lines';
import { shoppingRows } from './rows';

type Recipe = ReturnType<typeof recipeExample>;

const TITLE = 'Une recette';
const ADD = 'Ajouter à la liste de courses';
const recipe = (fiche: Partial<Recipe> = {}, overrides: Partial<Item> = {}) =>
  anAnalysedItem({ ...recipeExample(), ...fiche }, { title: TITLE, ...overrides });
const ingredient = (quantity: string | null, name: string, group: string | null = null) => ({
  name,
  quantity,
  group,
  note: null,
});

/** The four ingredients of the example as the list holds them. */
const exampleLines = (item: Item, portions: number, ticked: readonly string[] = []) =>
  recipeLines(
    TITLE,
    { written: 2, portions, itemId: item.id },
    recipeExample().ingredients.map(({ quantity, name }) => [quantity ?? null, name] as const),
  ).map((line) => ({ ...line, ticked: ticked.includes(line.name) }));

async function open(item: Item, shopping: ShoppingLine[] = [], others: Item[] = []): Promise<App> {
  const app = await openFiche([item, ...others], {
    shopping,
    writes: (writes) => {
      writes.networkOff = true;
    },
  });
  await settle();
  return app;
}

const fiche = () => within(screen.getByTestId('fiche-template'));
const inFiche = (name: string) =>
  fiche().getByRole('button', { name: new RegExp(`^${name.replace(/ /g, '\\s')}$`) });
const sheet = () => within(screen.getByTestId('recipe-sheet'));
/** The button at the bottom of the sheet, or one of its bar. */
const button = (name: RegExp) => screen.getByRole('button', { name });
const SAVE = /^(Ajouter|Mettre à jour,)\s\d+\singrédients?$/;
const openSheet = (name = ADD) => press(inFiche(name)).then(() => settle());
const save = () => press(button(SAVE)).then(() => settle());
/** The rows of the sheet: whether each is checked, then what it reads. */
const offered = () =>
  sheet()
    .getAllByRole('checkbox')
    .map((row) => [
      row.props.accessibilityState.checked,
      plain(String(row.props.accessibilityLabel)),
    ]);
const more = (place: { getByRole: typeof screen.getByRole }) =>
  press(place.getByRole('button', { name: 'Plus de portions' }));
/** The rows of the list, a ticked one marked. */
const listed = async (app: App) =>
  shoppingRows((await app.engine.shoppingList()).lines).map(({ name, amount, ticked }) =>
    plain(`${ticked ? '✓ ' : ''}${name} ${amount}`.trim()),
  );

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

describe('A recipe is added to the list from its fiche', () => {
  test('A recipe is added whole', async () => {
    const app = await open(recipe());
    await more(fiche());

    await openSheet();
    expect(app.pathname()).toMatch(/^\/shopping\//);
    expect(offered()).toEqual([
      [true, 'Spaghetti, 300 g'],
      [true, 'Citron non traité, 1 ½'],
      [true, 'Parmesan râpé, 60 g'],
      [true, 'Poivre'],
    ]);
    expect(plain(textOf(button(SAVE)))).toBe('Ajouter 4 ingrédients');
    await save();

    expect(screen.queryByTestId('recipe-sheet')).toBeNull();
    expect(inFiche('Dans la liste, pour 3')).toBeVisible();
    await press(inFiche('Voir la liste'));
    await settle();
    expect(app.pathname()).toBe('/shopping');
    const rows = inTop('library')
      .getAllByRole('checkbox')
      .map((row) => plain(String(row.props.accessibilityLabel)));
    expect(rows).toEqual([
      `Citron non traité, 2, ${TITLE} 1 ½`,
      `Parmesan râpé, 60 g, ${TITLE}`,
      `Spaghetti, 300 g, ${TITLE}`,
      `Poivre, ${TITLE}`,
    ]);
  });

  test('What is ticked in the fiche arrives unchecked', async () => {
    await open(recipe());
    await press(fiche().getByRole('checkbox', { name: /poivre/ }));

    await openSheet();

    expect(offered().filter(([checked]) => !checked)).toEqual([[false, 'Poivre']]);
    expect(plain(textOf(button(SAVE)))).toBe('Ajouter 3 ingrédients');
  });

  test('Nothing checked adds nothing', async () => {
    const app = await open(recipe());
    await openSheet();

    await press(button(/^Aucun$/));

    expect(button(SAVE)).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Aucun' })).toBeNull();
    await press(button(/^Tous$/));
    expect(button(SAVE)).toBeEnabled();
    await press(button(/^Annuler$/));
    expect(screen.queryByTestId('recipe-sheet')).toBeNull();
    expect(await listed(app)).toEqual([]);
  });

  test('the portions are set in the sheet too, and the fiche takes them', async () => {
    const app = await open(recipe());
    await openSheet();
    await more(sheet());
    await more(sheet());
    expect(offered()[0]).toEqual([true, 'Spaghetti, 400 g']);

    await save();

    expect(inFiche('Dans la liste, pour 4')).toBeVisible();
    expect(fiche().getByText('400 g')).toBeVisible();
    expect(await listed(app)).toContain('Spaghetti 400 g');
  });

  test('without a number of portions, the button says how many times', async () => {
    await open(recipe({ servings: null }));
    await openSheet();
    await save();
    expect(inFiche('Dans la liste')).toBeVisible();

    await more(fiche());

    expect(inFiche('Mettre la liste à jour, × 2')).toBeVisible();
    expect(fiche().getByText('Dans la liste.')).toBeVisible();
  });

  test('A quantity that is not read says that it is not recalculated', async () => {
    await open(recipe({ ingredients: [ingredient('une douzaine', 'œufs')] }));
    await openSheet();
    expect(offered()).toEqual([[true, 'Œufs, une douzaine']]);

    await more(sheet());

    expect(offered()).toEqual([[true, "Œufs, une douzaine, Quantité d'origine, non recalculée"]]);
  });

  test('two presses save once', async () => {
    const app = await open(recipe());
    await openSheet();

    // The queue is busy: the second press comes before the first change is kept.
    let free: () => void = () => undefined;
    const busy = app.queueDb.write(() => new Promise<void>((resolve) => (free = resolve)));
    await press(button(SAVE));
    await press(button(SAVE));
    await act(async () => {
      free();
      await busy;
    });
    await settle();

    expect(await app.shopping.pending()).toHaveLength(1);
    expect(alertsShown()).toEqual([]);
  });

  test('a recipe without ingredient has no button', async () => {
    await open(recipe({ ingredients: [] }));

    expect(fiche().queryByText(ADD)).toBeNull();
  });

  test('the sheet of an item that is gone says so', async () => {
    await open(recipe());
    const { router } = jest.requireActual<typeof import('expo-router')>('expo-router');

    await act(async () => router.navigate('/shopping/01JB8Z6Q4M1X2Y3Z4A99999999'));
    await settle();

    expect(screen.getByText("Cet élément n'est plus dans ta bibliothèque.")).toBeVisible();
  });
});

describe('The list takes the ingredients of the user', () => {
  const SPAGHETTI = { path: 'ingredients/0', text: 'spaghetti', quantity: '200 g' };
  const PEPPER = { path: 'ingredients/3', text: 'poivre' };

  test('The version of the user goes to the list', async () => {
    const written = recipe();
    const passages = [
      aPassage(written, SPAGHETTI, 'linguine', { quantity: '250 g' }),
      aPassage(written, SPAGHETTI, 'basilic', { change: 'added' }),
      aPassage(written, PEPPER, null, { change: 'removed' }),
    ];
    const app = await open({ ...written, passages });

    await openSheet();
    expect(offered().map(([, name]) => name)).toEqual([
      'Linguine, 250 g',
      'Basilic',
      'Citron non traité, 1',
      'Parmesan râpé, 40 g',
    ]);
    await save();

    expect((await listed(app)).sort()).toEqual([
      'Basilic',
      'Citron non traité 1',
      'Linguine 250 g',
      'Parmesan râpé 40 g',
    ]);
  });

  test('what is ticked under an ingredient the user added arrives unchecked', async () => {
    const written = recipe();
    const basil = aPassage(written, SPAGHETTI, 'basilic', { change: 'added' });
    const app = await open(written);
    await press(fiche().getByRole('checkbox', { name: /parmesan/ }));
    await changePassages(app, written, basil);

    await openSheet();

    expect(offered().filter(([checked]) => !checked)).toEqual([[false, 'Parmesan râpé, 40 g']]);
  });

  test('A list already made does not change by itself', async () => {
    const written = recipe();
    const app = await open(written, exampleLines(written, 2));

    const more250 = aPassage(written, SPAGHETTI, 'spaghetti', { quantity: '250 g' });
    await changePassages(app, written, more250);

    expect(fiche().getByText('250 g')).toBeVisible();
    expect(await listed(app)).toContain('Spaghetti 200 g');
    await openSheet('Dans la liste, pour 2');
    await save();
    expect(await listed(app)).toContain('Spaghetti 250 g');
  });
});

describe('A recipe already in the list is brought up to date', () => {
  test('Changing the portions updates the list without doubles', async () => {
    const item = recipe();
    const app = await open(item, exampleLines(item, 2, ['spaghetti']));
    expect(inFiche('Dans la liste, pour 2')).toBeVisible();
    await more(fiche());
    expect(fiche().getByText(/^Dans la liste pour 2\spersonnes\.$/)).toBeVisible();

    await openSheet('Mettre la liste à jour, pour 3');
    expect(plain(textOf(button(SAVE)))).toBe('Mettre à jour, 4 ingrédients');
    await save();

    expect(await listed(app)).toEqual([
      'Spaghetti 300 g',
      'Citron non traité 2',
      'Parmesan râpé 60 g',
      'Poivre',
    ]);
    expect(inFiche('Dans la liste, pour 3')).toBeVisible();
  });

  test('A smaller amount keeps its tick', async () => {
    const item = recipe();
    const app = await open(item, exampleLines(item, 3, ['spaghetti']));
    await press(fiche().getByRole('button', { name: /^Revenir à/ }));

    await openSheet('Mettre la liste à jour, pour 2');
    await save();

    expect(await listed(app)).toContain('✓ Spaghetti 200 g');
  });

  test('The same ingredient twice in a recipe keeps its two lines', async () => {
    const item = recipe({
      ingredients: [
        ingredient('100 g', 'beurre', 'Pâte'),
        ingredient('30 g', 'beurre', 'Garniture'),
      ],
    });
    const lines = recipeLines(TITLE, { written: 2, itemId: item.id }, [
      ['100 g', 'beurre'],
      ['30 g', 'beurre'],
    ]);
    const app = await open(item, lines);

    await openSheet('Dans la liste, pour 2');
    expect(offered()).toEqual([
      [true, 'Beurre, 100 g'],
      [true, 'Beurre, 30 g'],
    ]);
    await press(sheet().getAllByRole('checkbox')[1]!);
    await save();

    expect((await app.engine.shoppingList()).lines.map(({ id }) => id)).toEqual([lines[0]?.id]);
    expect(await listed(app)).toEqual(['Beurre 100 g']);
  });

  test('A reanalysis removes nothing in silence', async () => {
    const item = recipe({ ingredients: [ingredient('25 cl', 'crème')] });
    const app = await open(
      item,
      recipeLines(TITLE, { written: 2, itemId: item.id }, [['20 cl', 'crème liquide']]),
    );

    await openSheet('Dans la liste, pour 2');
    expect(offered()).toEqual([
      [false, 'Crème, 25 cl'],
      [true, 'Crème liquide, 20 cl, Plus dans la recette'],
    ]);
    await save();

    expect(await listed(app)).toEqual(['Crème liquide 20 cl']);
  });

  test('What was bought and removed stays unchecked', async () => {
    const item = recipe({
      ingredients: [ingredient('200 g', 'farine'), ingredient('1 c. à soupe', 'farine')],
    });
    await open(
      item,
      recipeLines(TITLE, { written: 2, itemId: item.id }, [['1 c. à soupe', 'farine']]),
    );

    await openSheet('Dans la liste, pour 2');

    expect(offered()).toEqual([
      [false, 'Farine, 200 g'],
      [true, 'Farine, 1 c. à soupe'],
    ]);
  });

  test('A line no longer in the recipe keeps its amount', async () => {
    const item = recipe({ servings: '2 personnes' });
    const cream = recipeLines(TITLE, { written: 4, itemId: item.id }, [['20 cl', 'crème liquide']]);
    const app = await open(item, cream);

    await openSheet('Dans la liste, pour 4');
    expect(offered().at(-1)).toEqual([true, 'Crème liquide, 20 cl, Plus dans la recette']);
    await save();
    expect(await listed(app)).toEqual(['Crème liquide 20 cl']);

    await openSheet('Dans la liste, pour 4');
    await press(sheet().getByRole('button', { name: 'Moins de portions' }));
    await press(sheet().getByRole('button', { name: 'Moins de portions' }));
    await save();
    expect(await listed(app)).toEqual(['Crème liquide 10 cl']);
  });

  test('A recipe bought whole can be added again', async () => {
    const item = recipe();
    const bought = exampleLines(
      item,
      2,
      recipeExample().ingredients.map(({ name }) => name),
    );
    const app = await open(item, bought);

    await openSheet();
    expect(plain(textOf(button(SAVE)))).toBe('Ajouter 4 ingrédients');
    await save();

    expect(await listed(app)).toEqual([
      'Spaghetti 200 g',
      'Citron non traité 1',
      'Parmesan râpé 40 g',
      'Poivre',
    ]);
  });

  test('A recipe is removed from its sheet', async () => {
    const item = recipe();
    const app = await open(item, [
      ...exampleLines(item, 3),
      ...recipeLines('Curry', { written: 4 }, [['1', 'oignon']]),
    ]);

    await openSheet('Dans la liste, pour 3');
    const remove = sheet().getByRole('button', { name: 'Retirer cette recette de la liste' });
    expect(styleOf(within(remove).getByText(/Retirer/)).color).toBe(
      themeFor('light').colors.danger,
    );
    await press(remove);
    await settle();

    expect(await listed(app)).toEqual(['Oignon 1']);
    expect(inFiche(ADD)).toBeVisible();
    // The fiche stays at the portions it showed.
    expect(fiche().getByText('300 g')).toBeVisible();
  });
});

describe('The portions last while the fiche is open', () => {
  test('A recipe of the list opens on its portions', async () => {
    const item = recipe();
    await open(item, exampleLines(item, 3));

    expect(fiche().getByText(/^3\spersonnes$/)).toBeVisible();
    expect(fiche().getByText('300 g')).toBeVisible();
    expect(inFiche('Dans la liste, pour 3')).toBeVisible();
  });

  test('a fiche opened first waits for the list to settle its portions', async () => {
    const item = recipe();
    await renderApp({
      content: { items: [item], contentTypes: startingContentTypes() },
      shopping: exampleLines(item, 3),
      initialUrl: `/item/${item.id}`,
    });
    await settle();

    expect(fiche().getByText(/^3\spersonnes$/)).toBeVisible();
    expect(fiche().getByText('300 g')).toBeVisible();
  });

  test('once all of it is bought, its open fiche stays at the portions of the list', async () => {
    const item = recipe();
    const lines = exampleLines(item, 3);
    const app = await open(item, lines);

    await act(async () =>
      app.engine.changeShoppingList([
        { kind: 'tick', ids: lines.map(({ id }) => id), ticked: true },
      ]),
    );
    await settle();

    expect(inFiche(ADD)).toBeVisible();
    expect(fiche().getByText('300 g')).toBeVisible();
  });

  test('An open fiche keeps its portions', async () => {
    const item = recipe();
    const app = await open(item);
    app.server.shopping.kept = exampleLines(item, 6);

    await app.syncs({});

    expect(fiche().getByText('200 g')).toBeVisible();
    expect(inFiche('Mettre la liste à jour, pour 2')).toBeVisible();
    expect(fiche().getByText(/^Dans la liste pour 6\spersonnes\.$/)).toBeVisible();
  });

  test('the portions chosen in the fiche stay when the list changes on the other iPhone', async () => {
    const item = recipe();
    const app = await open(item, exampleLines(item, 3));
    await more(fiche());
    app.server.shopping.kept = [aShoppingLine('café'), ...exampleLines(item, 6)];

    await app.syncs({});

    expect(inFiche('Mettre la liste à jour, pour 4')).toBeVisible();
    expect(fiche().getByText(/^Dans la liste pour 6\spersonnes\.$/)).toBeVisible();
    await goBack();
  });
});

describe('The list is in metric first', () => {
  test('The sheet of a recipe is in metric first', async () => {
    await open(recipe({ ingredients: [ingredient('2 tasses', 'farine')] }));
    await openSheet(ADD);

    const row = screen.getByRole('checkbox', { name: 'Farine, environ 240 g, 2 tasses' });
    expect(plain(textOf(row))).toBe('Farine≈ 240 g2 tasses');
  });
});
