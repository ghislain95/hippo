// « Où la mettre » in the card of a category, and a category moved by its button
// (classification-actions), on the app's real routes.
import { router } from 'expo-router';
import { act, fireEvent, screen } from 'expo-router/testing-library';
import { Keyboard } from 'react-native';

import { setFontScale, setPhone, SHOWN } from '@/features/library/__fixtures__/entries';
import { aCategory, lastPage, type Category } from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { writeAnswers } from '@/testing/fakeWrites';
import {
  alertsShown,
  chooseAction,
  inLibraryList,
  press,
  pressAlertButton,
  scrollCommands,
  settle,
  styleOf,
  swipeSheetDown,
  within,
} from '@/testing/renderApp';
import { CategoryIcon } from '@/ui/CategoryIcon';
import tokens from '@/ui/theme/tokens.json';

import {
  action,
  actionLabel,
  button,
  cancel,
  choose,
  chosen,
  createLabel,
  field,
  openNew,
  openTab,
  path,
  place,
  pressAction,
  quoted,
  rows,
  self,
  takenHere,
  type,
} from '../__fixtures__/categoryCard';
import { row, sent, showShelves } from '../__fixtures__/shelves';

// The icon of each row, counted: a row drawn again draws its own.
jest.mock('@/ui/CategoryIcon', () => {
  const actual = jest.requireActual<typeof import('@/ui/CategoryIcon')>('@/ui/CategoryIcon');
  return { CategoryIcon: jest.fn(actual.CategoryIcon) };
});

beforeEach(() => setPhone(402));

afterEach(async () => {
  jest.restoreAllMocks();
  await setFontScale();
  await tearDown();
});

const FOLLOWS = 'Ses sous-catégories la suivent.';
const NAME_TAKEN = 'urn:hippo:problem:name-taken';
const TECH = aCategory(9, 'Tech');
const DEV = aCategory(1, 'Dev', { parent_id: 9 });
const JAVA = aCategory(3, 'Java & Spring', { parent_id: 1 });
const MAISON = aCategory(4, 'Maison');
const MENAGE = aCategory(5, 'Ménage', { parent_id: 4 });
const CUISINE = aCategory(2, 'Cuisine');

const showing = (...categories: Category[]) => showShelves({ content: { categories } });
const openMove = async (name: string) => {
  await chooseAction(row(name), 'Déplacer vers…');
  await settle();
};
const openEdit = async (name: string) => {
  await chooseAction(row(name), 'Modifier…');
  await settle();
};
const indentOf = (host: ReturnType<typeof self>) => Number(styleOf(host).paddingLeft);

const HEIGHT = 700;
const ROW = 50;
/** iOS lays out the list of the card and the rows drawn, those of `from` on being where they come. */
async function layOutRows(from = 0): Promise<void> {
  const list = screen.getByTestId('category-card');
  const layout = (y: number, height: number) => ({
    nativeEvent: { layout: { x: 0, y, width: 402, height } },
  });
  const cells = screen.getAllByTestId(/^card-(place|self)$/).map((shown) => {
    let cell = shown;
    while (cell.parent !== null && typeof cell.props.onLayout !== 'function') {
      cell = cell.parent;
    }
    return cell;
  });
  await act(async () => {
    list.props.onLayout(layout(0, HEIGHT));
    cells.forEach((cell, index) => {
      cell.props.onLayout(layout(0, ROW));
      cell.parent?.props.onLayout?.(layout((from + index) * ROW, ROW));
    });
    list.props.onContentSizeChange(402, (from + cells.length) * ROW);
  });
  await settle(100);
}

describe('The card shows the category in its place in the tree', () => {
  test('The category goes under the place touched, at any level', async () => {
    const app = await showing(TECH, DEV, JAVA, MAISON);
    await openNew();
    await type('Nom', 'Tests');
    const first = [
      'Premier niveau',
      'Tests, nouvelle, au premier niveau',
      'Maison',
      'Tech',
      'Dev, dans Tech',
      'Java & Spring, dans Tech › Dev',
    ];
    expect(rows()).toEqual(first);
    expect(within(self()).getByText('Nouvelle')).toBeVisible();

    await choose('Java & Spring, dans Tech › Dev');
    expect(rows().slice(-2)).toEqual([
      'Java & Spring, dans Tech › Dev',
      'Tests, nouvelle, dans Tech › Dev › Java & Spring',
    ]);
    expect(indentOf(self())).toBe(
      indentOf(place('Java & Spring, dans Tech › Dev')) + tokens.spacing.xl,
    );
    expect(path()).toBe('Tech › Dev › Java & Spring ›');
    expect(chosen()).toEqual(['Java & Spring, dans Tech › Dev']);

    await choose('Premier niveau');
    expect(rows()).toEqual(first);
    expect(sent(app)).toEqual([]);
  });

  test('a category without a name yet is told apart all the same', async () => {
    await showing(MAISON);
    await openNew();

    expect(rows()[1]).toBe('Ta catégorie, nouvelle, au premier niveau');
    expect(within(self()).getByText('Ta catégorie')).toBeVisible();
  });

  test('The tree opens where the category is', async () => {
    const eighty = Array.from({ length: 80 }, (_, index) =>
      aCategory(index + 1, `Rayon ${String(index + 1).padStart(2, '0')}`),
    );
    await showing(...eighty, aCategory(100, 'Lille', { parent_id: 70 }));
    await openMove('Lille');
    expect(rows().some((label) => label.startsWith('Lille'))).toBe(false);
    scrollCommands();

    // Its row is far under those drawn: near it first.
    await layOutRows();
    const [near] = scrollCommands() as { y: number; animated: boolean }[];
    expect(near).toEqual({ y: 71 * ROW, animated: false });

    await fireEvent.scroll(screen.getByTestId('category-card'), {
      nativeEvent: {
        contentOffset: { x: 0, y: near!.y },
        contentSize: { width: 402, height: 81 * ROW },
        layoutMeasurement: { width: 402, height: HEIGHT },
      },
    });
    await settle();
    expect(rows()).toContain('Lille, ici, dans Rayon 70');

    // Then on it, once it is laid out, and no more.
    await layOutRows();
    const exact = scrollCommands() as { animated: boolean }[];
    expect(exact.length).toBeGreaterThan(0);
    expect(exact.every(({ animated }) => !animated)).toBe(true);
    await layOutRows();
    expect(scrollCommands()).toEqual([]);
  });

  test('A place is found by its name', async () => {
    await showing(MAISON, MENAGE);
    await openNew();
    await type('Nom', 'Tests');
    const dismissed = jest.spyOn(Keyboard, 'dismiss');

    await type('Chercher dans tes catégories', 'menage');
    expect(rows()).toEqual([
      'Premier niveau',
      'Tests, nouvelle, au premier niveau',
      'Ménage, dans Maison',
    ]);
    expect(chosen()).toEqual(['Premier niveau']);
    expect(within(place('Ménage, dans Maison')).getByText('Maison')).toBeVisible();

    await choose('Ménage, dans Maison');
    expect(field('Chercher dans tes catégories').props.value).toBe('');
    expect(dismissed).toHaveBeenCalled();
    expect(rows()).toEqual([
      'Premier niveau',
      'Maison',
      'Ménage, dans Maison',
      'Tests, nouvelle, dans Maison › Ménage',
    ]);
  });

  test('the list goes to the place found once the header is back over it', async () => {
    await showing(MAISON, MENAGE);
    await openNew();
    await layOutRows();
    const search = field('Chercher dans tes catégories');
    await fireEvent(search, 'focus');
    await type('Chercher dans tes catégories', 'menage');
    await choose('Ménage, dans Maison');
    await layOutRows();
    scrollCommands();

    await fireEvent(search, 'blur');
    await layOutRows();

    expect(scrollCommands()).toMatchObject([{ animated: false }]);
  });

  test('a place found and touched stays, whatever iOS gives back to the field', async () => {
    await showing(MAISON, MENAGE);
    await openNew();
    const search = field('Chercher dans tes catégories');
    await fireEvent(search, 'focus');
    await type('Chercher dans tes catégories', 'mena');
    await choose('Ménage, dans Maison');

    // The keyboard closes: iOS tells once more the word it was correcting.
    await fireEvent.changeText(search, 'mena');
    await fireEvent(search, 'blur');
    await settle(50);

    expect(field('Chercher dans tes catégories').props.value).toBe('');
    expect(rows()).toHaveLength(4);
    expect(screen.queryByText('Aucune catégorie de ce nom.')).toBeNull();

    // Typed in again, it answers.
    await fireEvent(search, 'focus');
    await type('Chercher dans tes catégories', 'mais');
    expect(field('Chercher dans tes catégories').props.value).toBe('mais');
  });

  test('the place chosen is found too', async () => {
    await showing(MAISON, MENAGE);
    await openNew();
    await choose('Ménage, dans Maison');

    await type('Chercher dans tes catégories', 'mena');

    expect(rows()).toEqual(['Ménage, dans Maison', 'Ta catégorie, nouvelle, dans Maison › Ménage']);
    expect(screen.queryByText('Aucune catégorie de ce nom.')).toBeNull();
  });

  test('the first level is found too, though it is the place chosen', async () => {
    await showing(MAISON, MENAGE);
    await openNew();

    await type('Chercher dans tes catégories', 'premier');

    expect(chosen()).toEqual(['Premier niveau']);
    expect(screen.queryByText('Aucune catégorie de ce nom.')).toBeNull();
  });

  test('once the header is back, the list looks for the category in what is left of it', async () => {
    await showing(MAISON, MENAGE);
    await openNew();
    const list = () => screen.getByTestId('category-card');
    const layOut = (height: number) =>
      fireEvent(list(), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 402, height } } });
    await layOutRows();
    await fireEvent(field('Chercher dans tes catégories'), 'focus');
    await layOut(700);
    await type('Chercher dans tes catégories', 'mena');
    await choose('Ménage, dans Maison');
    await layOutRows();
    await fireEvent(field('Chercher dans tes catégories'), 'blur');
    scrollCommands();

    // iOS then gives the header its room, and changes nothing in the rows.
    await layOut(400);
    expect(scrollCommands()).toMatchObject([{ animated: false }]);

    // Once only.
    await layOut(380);
    expect(scrollCommands()).toEqual([]);
  });

  test('a place that nothing has is said', async () => {
    await showing(MAISON);
    await openNew();

    await type('Chercher dans tes catégories', 'zzz');

    expect(rows()).toEqual(['Premier niveau', 'Ta catégorie, nouvelle, au premier niveau']);
    expect(screen.getByText('Aucune catégorie de ce nom.')).toBeVisible();
  });

  test('A place gone while the card is open is not replaced', async () => {
    const app = await showing(TECH, DEV);
    await openNew();
    await type('Nom', 'Tests');
    await choose('Dev, dans Tech');

    await app.syncs({ deletedCategories: [1] });
    expect(actionLabel()).toBe('Choisis où la mettre');
    expect(rows()).toEqual(['Premier niveau', 'Tech']);
    expect(chosen()).toEqual([]);
    await openTab('Couleur et icône');
    await pressAction();
    // Pressed, it shows the tree.
    expect(rows()).toEqual(['Premier niveau', 'Tech']);
    expect(sent(app)).toEqual([]);
    expect(field('Nom').props.value).toBe('Tests');

    await choose('Premier niveau');
    expect(actionLabel()).toBe(createLabel('Tests'));
  });

  test('a card opened without a place does not jump at the first touch', async () => {
    await showShelves({ content: { categories: [MAISON, MENAGE] } });
    await act(async () => router.push('/category/new?parent=99'));
    await settle();
    expect(actionLabel()).toBe('Donne-lui un nom');
    await layOutRows();
    scrollCommands();

    await choose('Ménage, dans Maison');
    await layOutRows();

    // Its opening is over: no scroll without a movement comes.
    const jumps = (scrollCommands() as { animated: boolean }[]).filter(({ animated }) => !animated);
    expect(jumps).toEqual([]);
  });

  test('A long tree is drawn by what is in sight', async () => {
    await showing(
      ...Array.from({ length: 300 }, (_, index) => aCategory(index + 1, `Rayon ${index + 1}`)),
    );
    await openNew();
    expect(rows().length).toBeLessThan(100);
    expect(rows().length).toBeGreaterThan(10);
    const drawn = jest.mocked(CategoryIcon);
    drawn.mockClear();

    await type('Nom', 'T');

    expect(rows()[1]).toBe('T, nouvelle, au premier niveau');
    expect(drawn).not.toHaveBeenCalled();
  });
});

/** The categories shown on the shelves, as VoiceOver reads them, in order. */
const shelved = () =>
  inLibraryList()
    .getAllByTestId('category')
    .map((shown) => String(shown.props.accessibilityLabel).replace(/, \d+ éléments?$/, ''));

describe.each(SHOWN)('A category is moved by the button of its card, %s', (shown, scale) => {
  /** At the accessibility sizes, the button is in the bar. */
  const save = async () => {
    await press(button('Enregistrer'));
    await settle();
  };
  beforeEach(() => setPhone(402, scale));

  test('A category is moved once Enregistrer is pressed', async () => {
    const app = await showing(CUISINE, aCategory(3, 'Desserts', { parent_id: 2 }), MAISON, MENAGE);
    await press(row('Maison'));
    expect(shelved()).not.toContain('Ménage, dans Maison');
    const moved = { ...CUISINE, parent_id: 4 };
    app.writes.answer(writeAnswers.ok(moved));
    app.server.answer(answers.page(lastPage({ categories: [moved] }, 'T3')));

    await openMove('Cuisine');
    expect(app.pathname()).toBe('/category/2');
    expect(rows()).toEqual([
      'Premier niveau',
      `Cuisine, ici, au premier niveau, ${FOLLOWS}`,
      'Maison',
      'Ménage, dans Maison',
    ]);
    await choose('Maison');
    expect(sent(app)).toEqual([]);
    await save();

    expect(sent(app)).toEqual([['PATCH', '/api/categories/2', { parent_id: 4 }]]);
    expect(alertsShown()).toEqual([]);
    expect(app.pathname()).toBe('/library');
    expect(screen.getByText(`${quoted('Cuisine')} est dans Maison.`)).toBeVisible();
    await settle();
    expect(shelved()).toEqual([
      'Maison',
      'Cuisine, dans Maison',
      'Desserts, dans Maison › Cuisine',
      'Ménage, dans Maison',
    ]);
  });

  test('the category it went into is unfolded with those above it', async () => {
    const plantes = aCategory(6, 'Plantes');
    const app = await showing(
      MAISON,
      aCategory(5, 'Jardin', { parent_id: 4 }),
      aCategory(7, 'Potager', { parent_id: 5 }),
      plantes,
    );
    await press(row('Jardin'));
    await press(row('Maison'));
    expect(shelved()).toEqual(['Maison', 'Plantes']);
    app.writes.answer(writeAnswers.ok({ ...plantes, parent_id: 7 }));
    app.server.answer(answers.page(lastPage({ categories: [{ ...plantes, parent_id: 7 }] }, 'T3')));

    await openMove('Plantes');
    await choose('Potager, dans Maison › Jardin');
    await save();
    await settle();

    expect(shelved()).toEqual([
      'Maison',
      'Jardin, dans Maison',
      'Potager, dans Maison › Jardin',
      'Plantes, dans Maison › Jardin › Potager',
    ]);
  });

  test('A category is moved to the first level', async () => {
    const app = await showing(MAISON, { ...CUISINE, parent_id: 4 });
    app.writes.answer(writeAnswers.ok(CUISINE));

    await openMove('Cuisine');
    await choose('Premier niveau');
    await save();

    expect(sent(app)).toEqual([['PATCH', '/api/categories/2', { parent_id: null }]]);
    expect(screen.getByText(`${quoted('Cuisine')} est au premier niveau.`)).toBeVisible();
  });

  test('The current place sends nothing', async () => {
    const app = await showing(MAISON, { ...CUISINE, parent_id: 4 }, TECH);

    await openMove('Cuisine');
    const states = [button('Enregistrer').props.accessibilityState.disabled];
    expect(chosen()).toEqual(['Maison']);
    for (const name of ['Tech', 'Maison']) {
      await choose(name);
      states.push(button('Enregistrer').props.accessibilityState.disabled);
    }
    await cancel();

    expect(states).toEqual([true, false, true]);
    expect(alertsShown()).toEqual([]);
    expect(app.pathname()).toBe('/library');
    expect(app.writes.requests).toHaveLength(0);
  });

  test('A move given up is asked about', async () => {
    const app = await showing(CUISINE, MAISON);
    await openMove('Cuisine');
    await choose('Maison');

    await swipeSheetDown();
    expect(alertsShown().at(-1)?.title).toBe('Abandonner tes changements ?');
    await pressAlertButton('Abandonner');
    await settle();

    expect(app.pathname()).toBe('/library');
    expect(app.writes.requests).toHaveLength(0);
    expect(shelved()).toEqual(['Cuisine', 'Maison']);
  });

  test('A name taken at the new place is said', async () => {
    const app = await showing(
      aCategory(1, 'Dev'),
      aCategory(6, 'Outils', { parent_id: 1 }),
      MAISON,
    );
    app.writes.answer(writeAnswers.problem(409, NAME_TAKEN));

    await openMove('Outils');
    await choose('Maison');
    await save();

    expect(
      screen.getByText(
        `${quoted('Outils')} existe déjà sous Maison. Pour réunir les deux, fusionne-les.`,
      ),
    ).toBeVisible();
    if (shown === 'in tiles') {
      expect(actionLabel()).toBe(takenHere('Outils'));
    }
    expect(app.pathname()).toBe('/category/6');

    // It may be free elsewhere.
    await choose('Premier niveau');
    expect(button('Enregistrer')).not.toBeDisabled();
  });

  test('A category gone meanwhile closes the card', async () => {
    const app = await showing(CUISINE, MAISON);
    app.writes.answer(writeAnswers.problem(404));

    await openMove('Cuisine');
    await choose('Maison');
    await save();

    expect(alertsShown().map(({ title }) => title)).toEqual(["Cette catégorie n'existe plus."]);
    expect(app.pathname()).toBe('/library');
  });

  test('without network, the move is refused and the card stays', async () => {
    const app = await showing(CUISINE, MAISON);
    app.writes.answer(writeAnswers.noAnswer());

    await openMove('Cuisine');
    await choose('Maison');
    await save();

    expect(alertsShown()).toMatchObject([
      {
        title: 'Pas de réseau',
        message: 'Ce changement se fait sur le serveur. Réessaie une fois connecté.',
      },
    ]);
    expect(app.pathname()).toBe('/category/2');
    expect(chosen()).toEqual(['Maison']);
  });
});

describe('A category can be placed under any category that is not below it', () => {
  test('A move sends the new parent', async () => {
    const app = await showing(aCategory(7, 'Kubernetes'), aCategory(3, 'Infra & DevOps'));
    app.writes.answer(writeAnswers.ok(aCategory(7, 'Kubernetes', { parent_id: 3 })));

    await openEdit('Kubernetes');
    await openTab('Où la mettre');
    expect(screen.queryByText(FOLLOWS)).toBeNull();
    await choose('Infra & DevOps');
    await pressAction();

    expect(sent(app)).toEqual([['PATCH', '/api/categories/7', { parent_id: 3 }]]);
  });

  test('The emplacement leaves out the category and what is below it', async () => {
    await showing(TECH, DEV, JAVA, MAISON, { ...MENAGE, status: 'proposed' });

    await openMove('Dev');

    expect(rows()).toEqual([
      'Premier niveau',
      'Maison',
      'Ménage, dans Maison, proposée',
      'Tech',
      `Dev, ici, dans Tech, ${FOLLOWS}`,
    ]);
    expect(within(self()).getByText('Ici')).toBeVisible();
    // Set in as on the shelves.
    const { lg, xl } = tokens.spacing;
    expect(screen.getAllByTestId('card-place').map(indentOf)).toEqual([lg, lg, lg + xl, lg]);
    expect(indentOf(self())).toBe(lg + xl);
  });

  test('A category with subcategories is moved', async () => {
    const app = await showing(aCategory(1, 'Dev'), { ...JAVA, parent_id: 1 }, TECH);
    app.writes.answer(writeAnswers.ok(aCategory(1, 'Dev', { parent_id: 9 })));

    await openEdit('Dev');
    await openTab('Où la mettre');
    expect(screen.getByText(FOLLOWS)).toBeVisible();
    await choose('Tech');
    expect(path()).toBe('Tech ›');
    await pressAction();

    expect(sent(app)).toEqual([['PATCH', '/api/categories/1', { parent_id: 9 }]]);
  });

  test('A loop the copy did not see is refused by the server', async () => {
    const detail =
      'Une catégorie ne peut être placée ni sous elle-même ni sous une de ses sous-catégories.';
    const app = await showing(aCategory(1, 'Dev'), aCategory(4, 'Java'));
    app.writes.answer(writeAnswers.problem(400, 'urn:hippo:problem:category-loop', detail));

    await openMove('Java');
    await choose('Dev');
    await pressAction();

    expect(sent(app)).toEqual([['PATCH', '/api/categories/4', { parent_id: 1 }]]);
    expect(alertsShown().at(-1)).toMatchObject({ title: 'Hippo a refusé', message: detail });
    expect(app.pathname()).toBe('/category/4');
    expect(chosen()).toEqual(['Dev']);
  });

  test('The emplacement tells apart two categories of the same name', async () => {
    await showing(
      TECH,
      DEV,
      aCategory(2, 'Outils', { parent_id: 1 }),
      MAISON,
      aCategory(6, 'Outils', { parent_id: 4 }),
      aCategory(7, 'Bricolage'),
    );

    await openMove('Bricolage');

    expect(rows()).toEqual([
      'Premier niveau',
      'Bricolage, ici, au premier niveau',
      'Maison',
      'Outils, dans Maison',
      'Tech',
      'Dev, dans Tech',
      'Outils, dans Tech › Dev',
    ]);
    const tools = [place('Outils, dans Maison'), place('Outils, dans Tech › Dev')];
    for (const shown of tools) {
      expect(
        within(shown)
          .getAllByText(/./)
          .map((text) => text.props.children),
      ).toEqual(['Outils']);
    }
  });

  test('names are shown on one line in the emplacement', async () => {
    await showing(
      aCategory(3, 'Infra\ncloud'),
      aCategory(7, 'Kubernetes', { parent_id: 3 }),
      aCategory(9, 'Ménage'),
    );

    await openMove('Kubernetes');

    expect(path()).toBe('Infra cloud ›');
    expect(rows()).toEqual([
      'Premier niveau',
      'Infra cloud',
      'Kubernetes, ici, dans Infra cloud',
      'Ménage',
    ]);
  });

  test('touching the place the copy gives follows the copy again', async () => {
    const app = await showing(MAISON, { ...CUISINE, parent_id: 4 }, TECH);
    app.writes.answer(writeAnswers.ok({ ...CUISINE, parent_id: 9, name: 'Recettes' }));
    await openMove('Cuisine');
    await choose('Tech');
    await choose('Maison');

    // Moved from another iPhone: a rename here does not bring it back.
    await app.syncs({ categories: [{ ...CUISINE, parent_id: 9 }] });
    expect(path()).toBe('Tech ›');
    await type('Nom', 'Recettes');
    await pressAction();

    expect(sent(app)).toEqual([['PATCH', '/api/categories/2', { name: 'Recettes' }]]);
  });

  test('the place follows the copy until one is touched', async () => {
    const app = await showing(MAISON, { ...CUISINE, parent_id: 4 }, TECH);
    await openMove('Cuisine');

    await app.syncs({ categories: [{ ...CUISINE, parent_id: 9 }] });

    expect(path()).toBe('Tech ›');
    expect(chosen()).toEqual(['Tech']);
    expect(action()).toBeDisabled();
  });
});
