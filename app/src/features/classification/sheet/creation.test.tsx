// « Ranger » creates a category or a type where it is wanted (filing-sheet design D2, D5): online, at
// once, then the item goes there. What is created stays, whatever happens to the item.
import { act, fireEvent, screen } from 'expo-router/testing-library';
import { AccessibilityInfo, Keyboard } from 'react-native';

import { pressUndo, toastText } from '@/features/edition/__fixtures__/edition';
import { setFontScale } from '@/features/library/__fixtures__/entries';
import { NO_BREAK_SPACE } from '@/features/library/itemText';
import { aCategory, aContentType, anItem } from '@/features/offline/__fixtures__/builders';
import { answers, TEST_TOKEN } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { captureConsole } from '@/testing/captureConsole';
import { writeAnswers } from '@/testing/fakeWrites';
import { resetReducedMotion } from '@/testing/motion';
import {
  alertsShown,
  goBack,
  headerTitles,
  inLibraryList,
  moveKeyboard,
  press,
  setHeaderHeight,
  setSafeArea,
  scrollCommands,
  settle,
  styleOf,
  swipeSheetDown,
  within,
  type App,
} from '@/testing/renderApp';

import { busyCopy } from '../__fixtures__/followedItem';
import { WRITE_TIMEOUT_MS } from '../useClassificationWrites';
import {
  announcements,
  anItemIn,
  button,
  cancel,
  category,
  check,
  choosePlace,
  create,
  createLabel,
  creates,
  CUISINE,
  DEV,
  fiche,
  field,
  filed,
  giveType,
  IA,
  isShown,
  JAVA,
  kind,
  labels,
  list,
  MAISON,
  move,
  openKind,
  places,
  pressReturn,
  save,
  showFiche,
  shownFiling,
  showSheet,
  TECH,
  type,
  typeText,
} from './__fixtures__/filingSheet';

const TRAVAUX = 4;
/** What the server creates. */
const NEW = 40;
const BLUE = '#3F71D3';
const VIOLET = '#895FC9';
const TEAL = '#088187';

/** Cuisine; Maison holding Travaux; Tech holding Dev, which holds Java & Spring. */
const HOUSE = [
  aCategory(CUISINE, 'Cuisine'),
  aCategory(MAISON, 'Maison', { color: VIOLET, display_color: VIOLET, icon: 'house' }),
  aCategory(TRAVAUX, 'Travaux', { parent_id: MAISON }),
  aCategory(TECH, 'Tech', { color: BLUE, display_color: BLUE }),
  aCategory(DEV, 'Dev', { parent_id: TECH }),
  aCategory(JAVA, 'Java & Spring', { parent_id: DEV }),
];
const WHERE = 'Où la mettre ?';
const AI_READS = "L'IA lira ce nom pour ranger tes éléments.";
const NO_NETWORK =
  'Pas de réseau : tu peux ranger dans ce qui existe. Créer demande le serveur.'.replace(
    ' :',
    `${NO_BREAK_SPACE}:`,
  );
const SENDING = 'Envoi au serveur…';
const quoted = (name: string) => `«${NO_BREAK_SPACE}${name}${NO_BREAK_SPACE}»`;
const existsNow = (name: string) => `${quoted(name)} existe maintenant, sans élément.`;

const electricite = aCategory(NEW, 'Électricité', { parent_id: MAISON });
const typed = () => field().props.value;
/** Every request but the syncs: its method, its path and its body. */
const sent = (app: App) =>
  app.writes.requests.map(({ method, path, body }) => [method, path, body]);
const creations = (app: App) => app.writes.requests.filter(({ method }) => method === 'POST');
const filings = (app: App) =>
  app.writes.requests.filter(({ method }) => method === 'PATCH').map(({ body }) => body);

/** The sheet of an item in Travaux, where Électricité has just been created under Maison. */
async function createdElectricite(): Promise<App> {
  const app = await showSheet(anItemIn(TRAVAUX), { categories: HOUSE });
  app.writes.answer(writeAnswers.created(electricite));
  await typeText('Électricité');
  await create('Électricité');
  return app;
}

// The size of jest is an accessibility one, where the button is in the bar (`layout.test.tsx`).
beforeEach(async () => {
  resetReducedMotion();
  await setFontScale(1);
});

afterEach(async () => {
  jest.restoreAllMocks();
  await setFontScale();
  await tearDown();
});

describe('A category that does not exist is created where it is wanted', () => {
  test('A near name is shown before a creation', async () => {
    const app = await showSheet(anItemIn(MAISON), {
      categories: [...HOUSE, aCategory(30, 'Recette')],
    });

    await typeText('Recettes');

    const [near, last, ...more] = list().getAllByRole('button');
    expect(near!.props.accessibilityLabel).toBe('Recette, 0 élément');
    expect(last).toBe(creates('Recettes'));
    expect(more).toEqual([]);
    expect(screen.queryByText(WHERE)).toBeNull();

    await create('Recettes');
    // It asks where: nothing is created yet.
    expect(screen.getByText(WHERE)).toBeVisible();
    expect(isShown('Recette')).toBe(true);
    expect(sent(app)).toEqual([]);
  });

  test('A category is created under the one of the item', async () => {
    const app = await showSheet(anItemIn(TRAVAUX), { categories: HOUSE });
    app.writes.answer(writeAnswers.created(electricite));

    await typeText('Électricité');
    expect(list().getByText('Aucune catégorie de ce nom.')).toBeVisible();
    expect(list().getByText(WHERE)).toBeVisible();
    expect(list().getByText(AI_READS)).toBeVisible();
    expect(places()).toEqual([
      'Dans Maison*',
      'Premier niveau',
      'Dans Maison › Travaux',
      'Dans Cuisine',
      'Dans Tech',
      'Ailleurs…',
    ]);
    await create('Électricité');

    expect(sent(app)).toEqual([
      ['POST', '/api/categories', { name: 'Électricité', parent_id: MAISON }],
    ]);
    expect(typed()).toBe('');
    expect(shownFiling()).toEqual([['Électricité'], []]);
    expect(within(category('Électricité')).getByText('Principale')).toBeVisible();
    expect(labels()).toEqual([
      'Cuisine, 0 élément',
      'Maison, 1 élément',
      'Électricité, dans Maison, nouvelle, catégorie principale, 0 élément',
      'Travaux, dans Maison, 1 élément',
      'Tech, 0 élément',
    ]);
    expect(kind('Catégorie').props.accessibilityLabel).toBe('Catégorie, Électricité');

    await save('Ranger dans Électricité');
    expect(filings(app)).toEqual([filed(NEW)]);
    expect(toastText()).toBe('Rangé dans Électricité.');
  });

  test('the others of the item stay, as with a touch on a name', async () => {
    const app = await showSheet(anItemIn(TRAVAUX, [CUISINE]), { categories: HOUSE });
    app.writes.answer(writeAnswers.created(electricite));
    await typeText('Électricité');
    await create('Électricité');

    expect(shownFiling()).toEqual([['Électricité'], ['Cuisine']]);
  });

  test('A category of the first level gets a colour', async () => {
    const app = await showSheet(anItemIn(TRAVAUX), { categories: HOUSE });
    app.writes.answer(writeAnswers.created(aCategory(NEW, 'Astronomie', { color: TEAL })));

    await typeText('Astronomie');
    await choosePlace('Premier niveau');
    expect(places().filter((place) => place.endsWith('*'))).toEqual(['Premier niveau*']);
    await create('Astronomie');

    expect(sent(app)).toEqual([['POST', '/api/categories', { name: 'Astronomie', color: TEAL }]]);
    expect(shownFiling()).toEqual([['Astronomie'], []]);
  });

  test('an item without category starts at the first level', async () => {
    await showSheet(anItemIn(null), { categories: HOUSE });

    await typeText('Astronomie');

    expect(places()[0]).toBe('Premier niveau*');
  });

  test('without any category yet, the first one is created', async () => {
    const app = await showSheet(anItemIn(null), { categories: [] });
    app.writes.answer(writeAnswers.created(aCategory(NEW, 'Maison', { color: BLUE })));

    await typeText('Maison');
    // Nowhere else to put it.
    expect(places()).toEqual(['Premier niveau*']);
    await create('Maison');

    expect(sent(app)).toEqual([['POST', '/api/categories', { name: 'Maison', color: BLUE }]]);
    await save('Ranger dans Maison');
    expect(filings(app)).toEqual([filed(NEW)]);
  });

  test('A category is created at any level', async () => {
    const app = await showSheet(anItemIn(TRAVAUX), { categories: HOUSE });
    app.writes.answer(writeAnswers.created(aCategory(NEW, 'Tests', { parent_id: JAVA })));
    await typeText('Tests');

    await choosePlace('Ailleurs…');
    expect(headerTitles()).toContain('Emplacement');
    const picker = within(screen.getByTestId('place-picker'));
    expect(picker.getByText('Placer « Tests »')).toBeVisible();
    expect(picker.getAllByRole('button').map(({ props }) => props.accessibilityLabel)).toEqual([
      'Premier niveau',
      'Cuisine',
      'Maison',
      'Travaux, dans Maison',
      'Tech',
      'Dev, dans Tech',
      'Java & Spring, dans Tech › Dev',
    ]);
    expect(picker.getByRole('button', { selected: true })).toBe(
      picker.getByRole('button', { name: 'Maison' }),
    );
    await press(picker.getByRole('button', { name: 'Java & Spring, dans Tech › Dev' }));

    // Back in the sheet, as it was: the place chosen comes first.
    expect(headerTitles()).toContain('Ranger');
    expect(typed()).toBe('Tests');
    expect(places().slice(0, 2)).toEqual(['Dans Tech › Dev › Java & Spring*', 'Dans Maison']);
    await create('Tests');

    expect(sent(app)).toEqual([['POST', '/api/categories', { name: 'Tests', parent_id: JAVA }]]);
    // Its whole branch is unfolded.
    expect(labels()).toContain(
      'Tests, dans Tech › Dev › Java & Spring, nouvelle, catégorie principale, 0 élément',
    );
  });

  test('the place brought from every place stays first, whatever is touched after', async () => {
    await showSheet(anItemIn(TRAVAUX), { categories: HOUSE });
    const pickElsewhere = async (name: string) => {
      await choosePlace('Ailleurs…');
      await press(within(screen.getByTestId('place-picker')).getByRole('button', { name }));
    };
    await typeText('Tests');

    await pickElsewhere('Dev, dans Tech');
    const line = places();
    expect(line.slice(0, 2)).toEqual(['Dans Tech › Dev*', 'Dans Maison']);
    await choosePlace('Dans Cuisine');
    expect(places()).toEqual(
      line.map((place) => (place === 'Dans Cuisine' ? 'Dans Cuisine*' : place.replace('*', ''))),
    );

    // One the line already had.
    await pickElsewhere('Tech');
    expect(places()).toEqual([
      'Dans Tech*',
      'Dans Maison',
      'Premier niveau',
      'Dans Maison › Travaux',
      'Dans Cuisine',
      'Ailleurs…',
    ]);
  });

  test('the places are left without choosing', async () => {
    await showSheet(anItemIn(TRAVAUX), { categories: HOUSE });
    await move('Cuisine');
    await typeText('Tests');
    await choosePlace('Ailleurs…');

    await press(button('Ranger'));

    expect(typed()).toBe('Tests');
    expect(places()[0]).toBe('Dans Cuisine*');
    expect(kind('Catégorie').props.accessibilityLabel).toBe('Catégorie, Cuisine');
  });

  test('A name taken in one place can be created in another', async () => {
    const app = await showSheet(anItemIn(TRAVAUX), {
      categories: [...HOUSE, aCategory(30, 'Outils', { parent_id: MAISON })],
    });

    await typeText('outils');
    expect(labels()).toEqual(['Outils, dans Maison, 0 élément']);
    await create('outils');

    expect(places()).toEqual([
      'Premier niveau*',
      'Dans Maison › Travaux',
      'Dans Cuisine',
      'Dans Tech',
      'Ailleurs…',
    ]);
    await choosePlace('Ailleurs…');
    const picker = within(screen.getByTestId('place-picker'));
    expect(picker.queryByRole('button', { name: 'Maison' })).toBeNull();
    expect(picker.getByRole('button', { name: 'Premier niveau' })).toBeVisible();
    expect(sent(app)).toEqual([]);
  });

  test('a name taken at the first level is not offered there', async () => {
    await showSheet(anItemIn(TRAVAUX), { categories: HOUSE });

    await typeText('CUISINE');
    await create('CUISINE');

    expect(places()).not.toContain('Premier niveau');
    await choosePlace('Ailleurs…');
    expect(
      within(screen.getByTestId('place-picker')).queryByRole('button', { name: 'Premier niveau' }),
    ).toBeNull();
  });

  test('a place chosen is kept while the name is typed, until it is taken there', async () => {
    await showSheet(anItemIn(TRAVAUX), {
      categories: [...HOUSE, aCategory(30, 'Vélo rouge', { parent_id: CUISINE })],
    });
    await typeText('Vél');
    await create('Vél');
    await choosePlace('Dans Cuisine');

    await typeText('Vélo');
    expect(places()).toContain('Dans Cuisine*');
    await typeText('Vélo rouge');
    expect(places()).not.toContain('Dans Cuisine');
    expect(places()[0]).toBe('Dans Maison*');

    // Another name starts from the beginning.
    await typeText('');
    await typeText('Vél');
    expect(screen.queryByText(WHERE)).toBeNull();
    await create('Vél');
    expect(places()[0]).toBe('Dans Maison*');
  });

  test('A category created for a private item sends its name only', async () => {
    const item = anItem({
      title: 'Compte rendu',
      user_note: 'Rappeler le cabinet',
      is_private: true,
      status: 'extracted',
      category_id: CUISINE,
    });
    const app = await showSheet(item, { categories: HOUSE });
    app.writes.answer(writeAnswers.created(aCategory(NEW, 'Santé', { color: TEAL })));

    await typeText('Santé');
    expect(list().getByText(AI_READS)).toBeVisible();
    await choosePlace('Premier niveau');
    await create('Santé');
    await save('Ranger dans Santé');

    // The two writes of the user, to the server of Hippo, and nothing that asks for an analysis.
    expect(sent(app)).toEqual([
      ['POST', '/api/categories', { name: 'Santé', color: TEAL }],
      ['PATCH', `/api/items/${item.id}`, filed(NEW)],
    ]);
    expect(app.writes.jsonTexts).toEqual([
      JSON.stringify({ name: 'Santé', color: TEAL }),
      JSON.stringify(filed(NEW)),
    ]);
  });

  test('A name too long is refused before it is sent', async () => {
    const app = await showSheet(anItemIn(TRAVAUX), { categories: HOUSE });
    const announced = announcements();
    const name = 'x'.repeat(51);

    await typeText(name);

    expect(screen.getByText('50 caractères au plus.')).toBeVisible();
    expect(announced.mock.calls).toEqual([['50 caractères au plus.']]);
    expect(field().props.accessibilityHint).toBe('50 caractères au plus.');
    expect(creates(name)).toBeDisabled();
    await create(name);
    expect(sent(app)).toEqual([]);

    await typeText('x'.repeat(50));
    expect(screen.queryByText('50 caractères au plus.')).toBeNull();
    expect(creates('x'.repeat(50))).toBeEnabled();
  });

  test('A category just created stays in the draft until the copy holds it', async () => {
    const app = await createdElectricite();
    const shown = () => labels().filter((label) => label.startsWith('Électricité, '));
    const asMain = ['Électricité, dans Maison, nouvelle, catégorie principale, 0 élément'];
    expect(shown()).toEqual(asMain);

    // The copy is read again without it, as while a full sync replaces it.
    await app.syncs({ categories: [aCategory(CUISINE, 'Cuisine et table')] }, 'T3');
    expect(isShown('Cuisine et table')).toBe(true);
    expect(shown()).toEqual(asMain);

    await app.syncs({ categories: [electricite] }, 'T4');
    expect(shown()).toEqual(asMain);

    // Held once, its deletion elsewhere is followed.
    await app.syncs({ deletedCategories: [NEW] }, 'T5');
    expect(shown()).toEqual([]);
    expect(shownFiling()).toEqual([['Travaux'], []]);
  });

  test('two are created one under the other', async () => {
    const app = await createdElectricite();
    app.writes.answer(writeAnswers.created(aCategory(41, 'Prises', { parent_id: NEW })));

    await typeText('Prises');
    expect(places()).toContain('Dans Maison › Électricité');
    await choosePlace('Dans Maison › Électricité');
    await create('Prises');

    expect(sent(app).at(-1)).toEqual([
      'POST',
      '/api/categories',
      { name: 'Prises', parent_id: NEW },
    ]);
    await save('Ranger dans Prises');
    // The one above holds it: it is not without any item.
    expect(toastText()).toBe('Rangé dans Prises.');
  });

  test('The return key never creates', async () => {
    const app = await showSheet(anItemIn(TRAVAUX), { categories: HOUSE });

    await typeText('Électricité');
    await pressReturn();
    expect(typed()).toBe('Électricité');
    await openKind('Type');
    await typeText('Podcast');
    await pressReturn();

    expect(typed()).toBe('Podcast');
    expect(sent(app)).toEqual([]);
  });

  test('nothing is offered with nothing typed, nor for a tag', async () => {
    await showSheet(anItemIn(TRAVAUX), { categories: HOUSE });

    await typeText('   ');
    expect(screen.queryByText(WHERE)).toBeNull();
    expect(screen.queryByRole('button', { name: /^Créer / })).toBeNull();
    await openKind('Tags');
    await typeText('x'.repeat(51));

    expect(screen.queryByText(WHERE)).toBeNull();
    expect(screen.queryByText('50 caractères au plus.')).toBeNull();
  });
});

describe('The block is where the eye and VoiceOver are', () => {
  test('asked by its row, it is brought in sight and read', async () => {
    const focused = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent').mockImplementation();
    await showSheet(anItemIn(TRAVAUX), { categories: HOUSE });
    await setSafeArea({ bottom: 34, height: 800 });
    await setHeaderHeight(70);
    const scroll = () => screen.getByTestId('filing-sheet');
    await fireEvent(scroll(), 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 402, height: 800 } },
    });
    await moveKeyboard(336);
    await typeText('cui');
    focused.mockClear();
    scrollCommands();

    await create('cui');
    await fireEvent(scroll(), 'contentSizeChange', 402, 1_100);

    // The end of the list, whose last margin is as high as the keyboard, home indicator included.
    expect(scrollCommands()).toEqual([{ y: 300, animated: true }]);
    expect(focused.mock.calls.map(([, event]) => event)).toEqual(['focus']);

    // Once: the list does not go back there by itself.
    await fireEvent(scroll(), 'contentSizeChange', 402, 1_200);
    expect(scrollCommands()).toEqual([]);
  });

  test('With reduced motion the sheet does not move', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    await showSheet(anItemIn(TRAVAUX), { categories: HOUSE });
    await setHeaderHeight(70);
    const scroll = () => screen.getByTestId('filing-sheet');
    await fireEvent(scroll(), 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 402, height: 800 } },
    });
    await typeText('cui');
    scrollCommands();

    await create('cui');
    // All of it is in sight: the list stays at its top, under the bar.
    await fireEvent(scroll(), 'contentSizeChange', 402, 700);

    expect(scrollCommands()).toEqual([{ y: -70, animated: false }]);
  });

  test('back from every place, it is in sight and read again', async () => {
    const focused = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent').mockImplementation();
    await showSheet(anItemIn(TRAVAUX), { categories: HOUSE });
    await setSafeArea({ bottom: 34, height: 800 });
    await setHeaderHeight(70);
    await typeText('Électricité');
    await choosePlace('Ailleurs…');
    focused.mockClear();
    scrollCommands();

    await press(
      within(screen.getByTestId('place-picker')).getByRole('button', { name: 'Dev, dans Tech' }),
    );
    await settle();
    // The list is drawn again: iOS says its height, then the one of what is in it.
    const scroll = screen.getByTestId('filing-sheet');
    await fireEvent(scroll, 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 402, height: 800 } },
    });
    await fireEvent(scroll, 'contentSizeChange', 402, 900);

    expect(places()[0]).toBe('Dans Tech › Dev*');
    expect(focused.mock.calls.map(([, event]) => event)).toEqual(['focus']);
    // The keyboard is down: iOS adds the home indicator under the end of the list.
    expect(scrollCommands()).toEqual([{ y: 900 + 34 - 800, animated: true }]);
  });

  test('there at once, it takes no focus from the field', async () => {
    const focused = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent').mockImplementation();
    await showSheet(anItemIn(TRAVAUX), { categories: HOUSE });
    focused.mockClear();

    await typeText('Électricité');
    await settle();

    expect(screen.getByText(WHERE)).toBeVisible();
    expect(focused).not.toHaveBeenCalled();
  });

  test('what was just created is read in its place, and shown', async () => {
    const focused = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent').mockImplementation();
    const app = await showSheet(anItemIn(TRAVAUX), { categories: HOUSE });
    app.writes.answer(writeAnswers.created(electricite));
    await typeText('Électricité');
    focused.mockClear();
    scrollCommands();
    const announced = announcements();

    await create('Électricité');

    // « Électricité, dans Maison, nouvelle, catégorie principale »: the row says it, once.
    expect(focused.mock.calls.map(([, event]) => event)).toEqual(['focus']);
    expect(announced).not.toHaveBeenCalled();
    expect(scrollCommands()).toHaveLength(1);
  });

  test('its places scroll on one line, and are a column at the accessibility sizes', async () => {
    await showSheet(anItemIn(TRAVAUX), { categories: HOUSE });
    await typeText('Électricité');
    expect(screen.getByTestId('places').props).toMatchObject({
      horizontal: true,
      keyboardShouldPersistTaps: 'handled',
    });

    await setFontScale(3);

    expect(screen.getByTestId('places').props.horizontal).toBeUndefined();
    expect(styleOf(screen.getByTestId('places')).flexDirection).toBe('column');
    for (const place of within(screen.getByTestId('places')).getAllByRole('button')) {
      expect(Number(styleOf(place).minHeight)).toBeGreaterThanOrEqual(44);
    }
  });
});

describe('A type is chosen or created', () => {
  const podcast = aContentType('podcast', 'Podcast', { has_template: false });

  test('A type is created and given', async () => {
    const app = await showSheet(anItemIn(TRAVAUX), { categories: HOUSE });
    app.writes.answer(writeAnswers.created(podcast));
    const announced = announcements();
    await openKind('Type');

    await typeText('Podcast');
    expect(list().getByText('Aucun type de ce nom.')).toBeVisible();
    expect(
      list().getByText("Ses fiches seront génériques. L'IA lira ce nom pour le reconnaître."),
    ).toBeVisible();
    expect(screen.queryByText(WHERE)).toBeNull();
    await create('Podcast');

    expect(typed()).toBe('');
    expect(kind('Type').props.accessibilityLabel).toBe('Type, Podcast');
    expect(type('Podcast').props.accessibilityState.selected).toBe(true);
    expect(announced.mock.calls).toEqual([['Type Podcast créé']]);
    await save('Ranger dans Travaux');
    expect(sent(app)).toEqual([
      ['POST', '/api/content-types', { name: 'Podcast' }],
      ['PATCH', expect.stringMatching(/^\/api\/items\//), { content_type: 'podcast' }],
    ]);
    expect(toastText()).toBe(`Type${NO_BREAK_SPACE}: Podcast.`);
  });

  test('one near is shown first, one of this name is not created again', async () => {
    await showSheet(anItemIn(TRAVAUX), { categories: HOUSE });
    await openKind('Type');

    await typeText('Tutos');
    expect(type('Tuto')).toBeVisible();
    expect(creates('Tutos')).toBeEnabled();
    await typeText('TUTO');

    expect(type('Tuto')).toBeVisible();
    expect(creates('TUTO')).toBeNull();
  });

  test('a name too long is refused before it is sent', async () => {
    const app = await showSheet(anItemIn(TRAVAUX), { categories: HOUSE });
    await openKind('Type');

    await typeText('x'.repeat(41));

    expect(screen.getByText('40 caractères au plus.')).toBeVisible();
    expect(creates('x'.repeat(41))).toBeDisabled();
    expect(sent(app)).toEqual([]);
  });

  test('a name taken meanwhile is said under the field', async () => {
    const app = await showSheet(anItemIn(TRAVAUX), { categories: HOUSE });
    app.writes.answer(writeAnswers.problem(409, 'urn:hippo:problem:name-taken'));
    await openKind('Type');
    await typeText('Podcast');

    await create('Podcast');

    expect(screen.getByText('Un autre type porte déjà ce nom.')).toBeVisible();
    expect(alertsShown()).toEqual([]);
    expect(typed()).toBe('Podcast');
  });

  test('it stays until the copy holds it', async () => {
    const app = await showSheet(anItemIn(TRAVAUX), { categories: HOUSE });
    app.writes.answer(writeAnswers.created(podcast));
    await openKind('Type');
    await typeText('Podcast');
    await create('Podcast');

    await app.syncs({ categories: [aCategory(CUISINE, 'Cuisine et table')] }, 'T3');
    expect(kind('Type').props.accessibilityLabel).toBe('Type, Podcast');
    await app.syncs({ contentTypes: [podcast] }, 'T4');

    expect(
      within(screen.getByTestId('type-choices')).getAllByRole('button', { name: /^Podcast, / }),
    ).toHaveLength(1);
  });
});

describe('Creating needs the server, and the sheet says it', () => {
  test('Without network an item is filed, and a creation says why not', async () => {
    const item = anItemIn(IA);
    const app = await showFiche(item, {
      server: (server) => {
        server.fallback = () => answers.noAnswer();
      },
      writes: (writes) => {
        writes.networkOff = true;
      },
    });
    await press(fiche().getByRole('button', { name: 'Ranger, IA' }));
    await settle();

    await typeText('Jardinage');
    expect(list().getByText(NO_NETWORK)).toBeVisible();
    await create('Jardinage');
    expect(alertsShown()).toMatchObject([{ title: 'Pas de réseau' }]);
    expect(typed()).toBe('Jardinage');

    await typeText('');
    await move('Cuisine');
    await save('Ranger dans Cuisine');
    expect(fiche().getByText('Cuisine')).toBeVisible();
    expect((await app.queue.pending()).map(({ body }) => body)).toEqual([filed(CUISINE)]);

    // The network is back: the filing leaves, the creation never does.
    app.writes.networkOff = false;
    app.writes.fallback = () => writeAnswers.ok({ ...item, category_id: CUISINE });
    await app.syncs({ items: [{ ...item, category_id: CUISINE }] });
    await settle();
    expect(filings(app)).toEqual([filed(CUISINE)]);
    expect(creations(app)).toEqual([]);
  });

  test('without network, a type says it too', async () => {
    await showFiche(anItemIn(IA), {
      server: (server) => {
        server.fallback = () => answers.noAnswer();
      },
    });
    await press(fiche().getByRole('button', { name: 'Ranger, IA' }));
    await settle();
    await openKind('Type');

    await typeText('Podcast');

    expect(list().getByText(NO_NETWORK)).toBeVisible();
  });

  test('no answer within 15 seconds is no network, and is not sent again', async () => {
    const app = await showSheet(anItemIn(TRAVAUX), { categories: HOUSE });
    app.writes.answer(writeAnswers.never());
    await move('Cuisine');
    await typeText('Électricité');
    await choosePlace('Dans Tech');

    await create('Électricité');
    expect(alertsShown()).toEqual([]);
    await settle(WRITE_TIMEOUT_MS);

    expect(alertsShown()).toMatchObject([{ title: 'Pas de réseau' }]);
    // All is as it was, ready to try again.
    expect(typed()).toBe('Électricité');
    expect(places()).toContain('Dans Tech*');
    expect(button('Ranger dans Cuisine')).toBeEnabled();
    await app.syncs({}, 'T3');
    expect(creations(app)).toHaveLength(1);
  });

  describe('A place is never chosen for the user once one was tried', () => {
    const TESTS = aCategory(NEW, 'Tests', { parent_id: JAVA });
    const found = 'Tests, dans Tech › Dev › Java & Spring, 0 élément';
    const pickJava = async () => {
      await choosePlace('Ailleurs…');
      await press(
        within(screen.getByTestId('place-picker')).getByRole('button', {
          name: 'Java & Spring, dans Tech › Dev',
        }),
      );
    };
    const chosen = () => places().filter((place) => place.endsWith('*'));

    test('A creation whose answer is lost is not made again elsewhere', async () => {
      const app = await showSheet(anItemIn(TRAVAUX), { categories: HOUSE });
      app.writes.answer(writeAnswers.noAnswer());
      await typeText('Tests');
      await pickJava();
      await create('Tests');
      expect(alertsShown()).toMatchObject([{ title: 'Pas de réseau' }]);
      scrollCommands();

      // It was made after all.
      await app.syncs({ categories: [TESTS] }, 'T3');

      // Shown as found, from the top of the list, and not chosen by itself.
      expect(labels()).toEqual([found]);
      expect(scrollCommands()).toHaveLength(1);
      expect(screen.queryByText(WHERE)).toBeNull();
      expect(kind('Catégorie').props.accessibilityLabel).toBe('Catégorie, Travaux');

      // Asked again, no place is chosen until one is touched.
      await create('Tests');
      expect(places()).not.toContain('Dans Tech › Dev › Java & Spring');
      expect(chosen()).toEqual([]);
      expect(creates('Tests')).toBeDisabled();
      await create('Tests');
      expect(creations(app)).toHaveLength(1);
      await choosePlace('Dans Maison');
      expect(chosen()).toEqual(['Dans Maison*']);
      expect(creates('Tests')).toBeEnabled();

      await move('Tests');
      await save('Ranger dans Tests');
      expect(creations(app)).toHaveLength(1);
      expect(filings(app)).toEqual([filed(NEW)]);
    });

    test('one refused as taken neither, asked under what is found', async () => {
      const app = await showSheet(anItemIn(TRAVAUX), {
        categories: [...HOUSE, aCategory(30, 'Tests unitaires')],
      });
      app.writes.answer(writeAnswers.problem(409, 'urn:hippo:problem:name-taken'));
      await typeText('Tests');
      await create('Tests');
      expect(chosen()).toEqual(['Dans Maison*']);
      await create('Tests');

      await app.syncs({ categories: [aCategory(NEW, 'Tests', { parent_id: MAISON })] }, 'T3');

      expect(labels()[0]).toBe('Tests, dans Maison, 0 élément');
      expect(screen.getByText(`${quoted('Tests')} existe déjà sous Maison.`)).toBeVisible();
      await create('Tests');
      expect(chosen()).toEqual([]);
      expect(creates('Tests')).toBeDisabled();
      expect(creations(app)).toHaveLength(1);
    });

    test('nor when the name is typed again', async () => {
      const app = await showSheet(anItemIn(TRAVAUX), { categories: HOUSE });
      app.writes.answer(writeAnswers.noAnswer());
      await typeText('Tests');
      await choosePlace('Dans Maison');
      await create('Tests');
      await app.syncs({ categories: [aCategory(NEW, 'Tests', { parent_id: MAISON })] }, 'T3');

      await typeText('');
      await typeText('tests');
      await create('tests');
      expect(chosen()).toEqual([]);

      // Another name starts from the beginning.
      await typeText('Essais');
      expect(chosen()).toEqual(['Dans Maison*']);
    });

    test('the place tried stays the one chosen, whatever a sync brings of the item', async () => {
      const item = anItemIn(TRAVAUX);
      const app = await showSheet(item, { categories: HOUSE });
      app.writes.answer(writeAnswers.noAnswer());
      await typeText('Tests');
      await create('Tests');

      await app.syncs({ items: [{ ...item, category_id: CUISINE }] }, 'T3');

      expect(chosen()).toEqual(['Dans Maison*']);
    });
  });

  test('A name taken meanwhile is said, then found', async () => {
    const app = await showSheet(anItemIn(null), { categories: HOUSE });
    app.writes.answer(writeAnswers.problem(409, 'urn:hippo:problem:name-taken'));
    const announced = announcements();
    await typeText('Jardinage');

    await create('Jardinage');

    const said = `${quoted('Jardinage')} existe déjà à la racine.`;
    expect(screen.getByText(said)).toBeVisible();
    expect(announced).toHaveBeenLastCalledWith(said);
    expect(alertsShown()).toEqual([]);
    await app.syncs({ categories: [aCategory(NEW, 'Jardinage')] }, 'T3');
    expect(labels()).toEqual(['Jardinage, 0 élément']);

    // Said of that name only.
    await typeText('Jardinage bio');
    expect(screen.queryByText(said)).toBeNull();
  });

  test('a name taken in a place is not said of another one', async () => {
    const app = await showSheet(anItemIn(TRAVAUX), { categories: HOUSE });
    app.writes.answer(writeAnswers.problem(409, 'urn:hippo:problem:name-taken'));
    await typeText('Électricité');
    await create('Électricité');
    const said = `${quoted('Électricité')} existe déjà sous Maison.`;
    expect(screen.getByText(said)).toBeVisible();

    await choosePlace('Dans Tech');

    expect(screen.queryByText(said)).toBeNull();
  });

  test.each([
    ['a refusal', writeAnswers.problem(400, 'about:blank', 'Nom refusé.'), 'Hippo a refusé'],
    ['a server that does not know how', writeAnswers.problem(404), 'Hippo a refusé'],
    ['a wrong token', writeAnswers.problem(401), 'Accès refusé'],
  ])('%s keeps the draft and what is typed', async (_, answer, title) => {
    const app = await showSheet(anItemIn(TRAVAUX), { categories: HOUSE });
    app.writes.answer(answer);
    await move('Cuisine');
    await typeText('Électricité');

    await create('Électricité');

    expect(alertsShown()).toMatchObject([{ title }]);
    expect(typed()).toBe('Électricité');
    expect(button('Ranger dans Cuisine')).toBeEnabled();
    expect(kind('Catégorie').props.accessibilityLabel).toBe('Catégorie, Cuisine');
  });

  test('Nothing is written while a creation waits', async () => {
    const item = anItemIn(TRAVAUX);
    const app = await showSheet(item, { categories: HOUSE });
    app.writes.answer(writeAnswers.never());
    await move('Cuisine');
    await typeText('Électricité');

    const pressed = button(createLabel('Électricité'));
    await act(async () => {
      await fireEvent.press(pressed);
      await fireEvent.press(pressed);
    });
    await press(button('Ranger dans Cuisine'));
    await settle();
    expect(list().getByText(SENDING)).toBeVisible();
    expect(creates('Électricité')).toBeDisabled();
    expect(button('Ranger dans Cuisine')).toBeDisabled();
    await create('Électricité');
    await press(button('Ranger dans Cuisine'));
    expect(app.pathname()).toBe(`/filing/${item.id}`);
    expect(creations(app)).toHaveLength(1);

    await cancel();

    expect(app.pathname()).toBe(`/item/${item.id}`);
    expect(creations(app)).toHaveLength(1);
    expect(filings(app)).toEqual([]);
    expect(await app.queue.pending()).toEqual([]);
  });

  test('what is typed cannot be lost while it waits', async () => {
    const app = await showSheet(anItemIn(TRAVAUX), { categories: HOUSE });
    const held = app.writes.hold();
    app.writes.answer(held.answer);
    jest.spyOn(Keyboard, 'dismiss');
    await typeText('Électricité');
    await press(button(createLabel('Électricité')));
    expect(Keyboard.dismiss).toHaveBeenCalled();

    // Another kind would empty the field, whose text is needed if this fails.
    expect(field().props.editable).toBe(false);
    expect(kind('Type')).toBeDisabled();
    await openKind('Type');
    expect(typed()).toBe('Électricité');

    held.release(writeAnswers.problem(500));
    await settle();
    expect(typed()).toBe('Électricité');
    expect(field().props.editable).toBe(true);
    expect(kind('Type')).toBeEnabled();
  });

  test('nothing is created while a slow filing is written, which the server does not wait for', async () => {
    const app = await showSheet(anItemIn(TRAVAUX), { categories: HOUSE });
    await move('Cuisine');
    await typeText('Électricité');
    const free = busyCopy(app);
    await press(button('Ranger dans Cuisine'));
    await settle();

    expect(creates('Électricité')).toBeDisabled();
    for (const place of within(screen.getByTestId('places')).getAllByRole('button')) {
      expect(place).toBeDisabled();
    }
    expect(screen.queryByText(SENDING)).toBeNull();

    await free();
    expect(creations(app)).toEqual([]);
  });

  test('its place does not change while it is created there', async () => {
    const app = await showSheet(anItemIn(TRAVAUX), { categories: HOUSE });
    const held = app.writes.hold();
    app.writes.answer(held.answer);
    await typeText('Électricité');
    await press(button(createLabel('Électricité')));

    await choosePlace('Dans Tech');
    await choosePlace('Ailleurs…');

    expect(screen.queryByTestId('place-picker')).toBeNull();
    held.release(writeAnswers.problem(409, 'urn:hippo:problem:name-taken'));
    await settle();
    expect(places()).toContain('Dans Maison*');
    expect(screen.getByText(`${quoted('Électricité')} existe déjà sous Maison.`)).toBeVisible();
  });

  test('the second of a double touch files nothing where the list has come back', async () => {
    const app = await showSheet(anItemIn(TRAVAUX), { categories: HOUSE });
    app.writes.answer(writeAnswers.created(electricite));
    await typeText('Électricité');
    await press(button(createLabel('Électricité')));
    expect(shownFiling()).toEqual([['Électricité'], []]);

    await move('Cuisine');
    expect(shownFiling()).toEqual([['Électricité'], []]);

    await settle();
    await move('Cuisine');
    expect(shownFiling()).toEqual([['Cuisine'], []]);
  });

  test('what a sync brings while it waits is kept', async () => {
    const item = anItemIn(TRAVAUX);
    const app = await showSheet(item, { categories: HOUSE });
    const held = app.writes.hold();
    app.writes.answer(held.answer);
    await typeText('Électricité');
    await create('Électricité');

    // Put in Cuisine too, from another iPhone.
    await app.syncs({ items: [{ ...item, secondary_category_ids: [CUISINE] }] }, 'T3');
    held.release(writeAnswers.created(electricite));
    await settle();

    expect(shownFiling()).toEqual([['Électricité'], ['Cuisine']]);
  });

  test('a quick answer shows nothing of the wait', async () => {
    const app = await showSheet(anItemIn(TRAVAUX), { categories: HOUSE });
    const held = app.writes.hold();
    app.writes.answer(held.answer);
    await typeText('Électricité');

    await press(button(createLabel('Électricité')));

    expect(screen.queryByText(SENDING)).toBeNull();
    held.release(writeAnswers.created(electricite));
    await settle();
    expect(shownFiling()).toEqual([['Électricité'], []]);
  });

  test('another management write under way is waited for', async () => {
    const app = await showSheet(anItemIn(TRAVAUX), { categories: HOUSE });
    const held = app.writes.hold();
    app.writes.answer(held.answer);
    await typeText('Électricité');
    await create('Électricité');
    await cancel();

    // Opened again while the first creation still waits: one at a time for the whole app.
    await press(fiche().getByRole('button', { name: /^Ranger, / }));
    await settle();
    await typeText('Jardinage');
    expect(list().getByText(SENDING)).toBeVisible();
    expect(creates('Jardinage')).toBeDisabled();
    // Filing does not wait for it.
    expect(button('Ranger dans Travaux')).toBeEnabled();

    held.release(writeAnswers.created(electricite));
    await settle();
    expect(creates('Jardinage')).toBeEnabled();
    expect(creations(app)).toHaveLength(1);
  });
});

describe('A creation is not undone when the filing is not made', () => {
  test('A category created then left stays and is said', async () => {
    const app = await createdElectricite();

    await cancel();

    expect(toastText()).toBe(existsNow('Électricité'));
    expect(
      within(screen.getByTestId('toast')).queryByRole('button', { name: 'Annuler' }),
    ).toBeNull();
    expect(fiche().getByText('Maison › Travaux')).toBeVisible();
    expect(filings(app)).toEqual([]);

    await app.syncs({ categories: [electricite] }, 'T3');
    await goBack();
    await goBack();
    await press(inLibraryList().getByRole('button', { name: /^Maison, / }));
    expect(inLibraryList().getByRole('button', { name: /^Électricité, / })).toBeVisible();
  });

  test('the sheet pulled down says it too', async () => {
    await createdElectricite();

    await swipeSheetDown();
    await settle();

    expect(toastText()).toBe(existsNow('Électricité'));
  });

  test('pulled down while the button writes, it is said once written, in one message', async () => {
    const app = await createdElectricite();
    const free = busyCopy(app);
    await press(button('Ranger dans Électricité'));

    await swipeSheetDown();
    await settle();
    expect(toastText()).toBeNull();

    await free();
    expect(toastText()).toBe('Rangé dans Électricité.');
  });

  test('an item filed elsewhere after all: both are said', async () => {
    const app = await createdElectricite();
    await move('Cuisine');
    await save('Ranger dans Cuisine');

    expect(toastText()).toBe(`Rangé dans Cuisine. ${existsNow('Électricité')}`);
    await pressUndo();
    await settle();
    expect(filings(app)).toEqual([filed(CUISINE), filed(TRAVAUX)]);
    // It was said already.
    expect(toastText()).toBeNull();
  });

  test('a filing undone says what stays', async () => {
    const app = await createdElectricite();
    await save('Ranger dans Électricité');
    expect(toastText()).toBe('Rangé dans Électricité.');

    await pressUndo();
    await settle();

    expect(filings(app)).toEqual([filed(NEW), filed(TRAVAUX)]);
    expect(toastText()).toBe(existsNow('Électricité'));
  });

  test('one kept as another category of the item is not without any item', async () => {
    await createdElectricite();
    await check('Cuisine');
    await move('Cuisine');
    expect(shownFiling()).toEqual([['Cuisine'], ['Électricité']]);

    await save('Ranger dans Cuisine');

    expect(toastText()).toBe('Rangé dans Cuisine.');
  });

  test('a type created then left is said too', async () => {
    const app = await showSheet(anItemIn(TRAVAUX), { categories: HOUSE });
    app.writes.answer(writeAnswers.created(aContentType('podcast', 'Podcast')));
    await openKind('Type');
    await typeText('Podcast');
    await create('Podcast');
    await giveType('Tuto');

    await save('Ranger dans Travaux');

    expect(toastText()).toBe(`Type${NO_BREAK_SPACE}: Tuto. ${existsNow('Podcast')}`);
  });

  test('A filing not kept after a creation does not create again', async () => {
    const app = await createdElectricite();
    jest.spyOn(app.engine, 'writeItem').mockRejectedValueOnce(new Error('disk I/O error'));

    await save('Ranger dans Électricité');
    expect(alertsShown()).toMatchObject([{ title: 'Enregistrement impossible' }]);
    expect(shownFiling()).toEqual([['Électricité'], []]);
    await save('Ranger dans Électricité');

    expect(creations(app)).toHaveLength(1);
    expect(filings(app)).toEqual([filed(NEW)]);
    expect(toastText()).toBe('Rangé dans Électricité.');
  });

  test('The network lost after a creation leaves the filing waiting', async () => {
    const app = await createdElectricite();
    app.writes.networkOff = true;

    await save('Ranger dans Électricité');
    expect(toastText()).toBe('Rangé dans Électricité.');
    expect(filings(app)).toEqual([]);
    expect((await app.queue.pending()).map(({ body }) => body)).toEqual([filed(NEW)]);

    app.writes.networkOff = false;
    await app.syncs({ categories: [electricite] }, 'T3');
    await settle();
    expect(filings(app)).toEqual([filed(NEW)]);
    expect(creations(app)).toHaveLength(1);
    expect(fiche().getByText('Maison › Électricité')).toBeVisible();
  });

  test('one answered once the sheet is closed is said', async () => {
    const app = await showSheet(anItemIn(TRAVAUX), { categories: HOUSE });
    const held = app.writes.hold();
    app.writes.answer(held.answer);
    await typeText('Électricité');
    await create('Électricité');
    await cancel();
    expect(toastText()).toBeNull();

    held.release(writeAnswers.created(electricite));
    await settle();

    expect(toastText()).toBe(existsNow('Électricité'));
    expect(filings(app)).toEqual([]);
  });

  test('one refused once the sheet is closed is said by an alert', async () => {
    const app = await showSheet(anItemIn(TRAVAUX), { categories: HOUSE });
    const held = app.writes.hold();
    app.writes.answer(held.answer);
    await typeText('Électricité');
    await create('Électricité');
    await cancel();

    held.release(writeAnswers.problem(409, 'urn:hippo:problem:name-taken'));
    await settle();

    expect(alertsShown()).toMatchObject([
      { title: `${quoted('Électricité')} existe déjà sous Maison.` },
    ]);
    expect(toastText()).toBeNull();
  });
});

describe('Creating in « Ranger » logs nothing', () => {
  test('Managing logs no name', async () => {
    const printed = captureConsole();
    const app = await showSheet(anItemIn(TRAVAUX), { categories: HOUSE });
    app.writes.answer(
      writeAnswers.problem(500),
      writeAnswers.noAnswer(),
      writeAnswers.created(electricite),
    );
    await typeText('Électricité');
    for (let attempt = 0; attempt < 3; attempt += 1) {
      await create('Électricité');
    }
    await save('Ranger dans Électricité');

    expect(creations(app)).toHaveLength(3);
    for (const secret of ['Électricité', 'Travaux', 'Virtual threads', TEST_TOKEN]) {
      expect(printed()).not.toContain(secret);
    }
  });
});
