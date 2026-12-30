// « Ranger » creates a category by its card, over the sheet, and a type where it is wanted
// (filing-sheet, category-card design D1, D8): online, at once, then the item goes there. What is created
// stays, whatever happens to the item.
import { router } from 'expo-router';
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
  inLibraryList,
  press,
  scrollCommands,
  settle,
  swipeSheetDown,
  within,
  type App,
} from '@/testing/renderApp';

import * as card from '../__fixtures__/categoryCard';
import { announceCreated } from '../createdEvents';
import { busyCopy } from '../__fixtures__/followedItem';
import { WRITE_TIMEOUT_MS } from '../useClassificationWrites';
import {
  announcements,
  anItemIn,
  arrowOf,
  button,
  cancel,
  category,
  check,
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
  newCategory,
  openKind,
  openSheet,
  pressReturn,
  save,
  showFiche,
  shownFiling,
  showSheet,
  TECH,
  type,
  typeText,
  unfold,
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
const NAME_TAKEN = 'urn:hippo:problem:name-taken';
const AI_READS = "L'IA lit le nom et la description pour ranger.";
const NO_NETWORK =
  'Pas de réseau : tu peux ranger dans ce qui existe. Créer demande le serveur.'.replace(
    ' :',
    `${NO_BREAK_SPACE}:`,
  );
const CARD_OFFLINE = 'Pas de réseau. Créer et modifier demandent le serveur.';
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
const isCardShown = () => screen.queryByTestId('category-card') !== null;

/** Types a name that nothing has, and opens its card. */
async function openCard(name: string): Promise<void> {
  await typeText(name);
  await create(name);
}
/** The sheet of an item in Travaux, where Électricité has just been created under Maison. */
async function createdElectricite(): Promise<App> {
  const app = await showSheet(anItemIn(TRAVAUX), { categories: HOUSE });
  app.writes.answer(writeAnswers.created(electricite));
  await openCard('Électricité');
  await card.pressAction();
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
  test('a near name is shown before what creates another', async () => {
    const app = await showSheet(anItemIn(MAISON), {
      categories: [...HOUSE, aCategory(30, 'Recette')],
    });

    await typeText('Recettes');

    const [near, last, ...more] = list().getAllByRole('button');
    expect(near!.props.accessibilityLabel).toBe('Recette, 0 élément');
    expect(last).toBe(creates('Recettes'));
    expect(more).toEqual([]);
    expect(sent(app)).toEqual([]);
  });

  test('A category is created under the one of the item', async () => {
    const app = await showSheet(anItemIn(TRAVAUX), { categories: HOUSE });
    app.writes.answer(writeAnswers.created(electricite));

    await typeText('Électricité');
    expect(list().getByText('Aucune catégorie de ce nom.')).toBeVisible();
    await create('Électricité');
    expect(card.field('Nom').props.value).toBe('Électricité');
    expect(card.path()).toBe('Maison ›');
    expect(card.shownTab()).toEqual(['Où la mettre']);
    expect(sent(app)).toEqual([]);
    await card.pressAction();

    expect(sent(app)).toEqual([
      ['POST', '/api/categories', { name: 'Électricité', parent_id: MAISON }],
    ]);
    expect(isCardShown()).toBe(false);
    expect(typed()).toBe('');
    expect(shownFiling()).toEqual([['Électricité'], []]);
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
    // One message: the card said nothing of its own.
    expect(toastText()).toBe('Rangé dans Électricité.');
  });

  test('the others of the item stay, as with a touch on a name', async () => {
    const app = await showSheet(anItemIn(TRAVAUX, [CUISINE]), { categories: HOUSE });
    app.writes.answer(writeAnswers.created(electricite));
    await openCard('Électricité');
    await card.pressAction();

    expect(shownFiling()).toEqual([['Électricité'], ['Cuisine']]);
  });

  test('Nouvelle opens the card and the sheet keeps its draft', async () => {
    const item = anItemIn(TECH);
    const app = await showSheet(item, { categories: HOUSE });
    await move('Cuisine');
    await unfold('Maison');

    await newCategory();
    expect(card.field('Nom').props.value).toBe('');
    // Cuisine is the main category of the draft now.
    expect(card.path()).toBe('Cuisine ›');
    expect(card.actionLabel()).toBe('Donne-lui un nom');
    await card.cancel();

    expect(alertsShown()).toEqual([]);
    expect(app.pathname()).toBe(`/filing/${item.id}`);
    expect(shownFiling()).toEqual([['Cuisine'], []]);
    expect(isShown('Travaux')).toBe(true);
    expect(arrowOf(category('Maison'))).toBeVisible();
    expect(sent(app)).toEqual([]);
  });

  test('« Nouvelle » is for the categories alone', async () => {
    await showSheet(anItemIn(TRAVAUX), { categories: HOUSE });
    expect(button('Nouvelle catégorie')).toBeVisible();
    expect(within(button('Nouvelle catégorie')).getByText('Nouvelle')).toBeVisible();

    for (const other of ['Type', 'Tags']) {
      await openKind(other);
      expect(screen.queryByRole('button', { name: 'Nouvelle catégorie' })).toBeNull();
    }
  });

  test('A category of the first level gets a colour', async () => {
    const app = await showSheet(anItemIn(null), {
      categories: [
        aCategory(MAISON, 'Maison', { color: VIOLET, display_color: VIOLET }),
        aCategory(TECH, 'Tech', { color: BLUE, display_color: BLUE }),
      ],
    });
    app.writes.answer(writeAnswers.created(aCategory(NEW, 'Astronomie', { color: TEAL })));

    await typeText('Astronomie');
    await newCategory();
    expect(card.chosen()).toEqual(['Premier niveau']);
    expect(card.actionLabel()).toBe(createLabel('Astronomie'));
    await card.pressAction();

    expect(sent(app)).toEqual([['POST', '/api/categories', { name: 'Astronomie', color: TEAL }]]);
    expect(shownFiling()).toEqual([['Astronomie'], []]);
  });

  test('without any category yet, the first one is created', async () => {
    const app = await showSheet(anItemIn(null), { categories: [] });
    app.writes.answer(writeAnswers.created(aCategory(NEW, 'Maison', { color: BLUE })));

    await openCard('Maison');
    await card.pressAction();

    expect(sent(app)).toEqual([['POST', '/api/categories', { name: 'Maison', color: BLUE }]]);
    await save('Ranger dans Maison');
    expect(filings(app)).toEqual([filed(NEW)]);
  });

  test('A category is created at any level', async () => {
    const app = await showSheet(anItemIn(CUISINE), { categories: HOUSE });
    app.writes.answer(writeAnswers.created(aCategory(NEW, 'Tests', { parent_id: JAVA })));

    await typeText('Tests');
    await newCategory();
    expect(card.path()).toBe('Cuisine ›');
    await card.choose('Java & Spring, dans Tech › Dev');
    await card.pressAction();

    expect(sent(app)).toEqual([['POST', '/api/categories', { name: 'Tests', parent_id: JAVA }]]);
    // Its whole branch is unfolded.
    for (const above of ['Tech', 'Dev', 'Java & Spring']) {
      expect(category(above).props.accessibilityState.expanded).toBe(true);
    }
    expect(labels()).toContain(
      'Tests, dans Tech › Dev › Java & Spring, nouvelle, catégorie principale, 0 élément',
    );
  });

  test('A name taken in one place can be created in another', async () => {
    const app = await showSheet(anItemIn(TRAVAUX), {
      categories: [...HOUSE, aCategory(30, 'Outils', { parent_id: MAISON })],
    });

    await typeText('outils');
    expect(labels()).toEqual(['Outils, dans Maison, 0 élément']);
    await create('outils');

    expect(card.actionLabel()).toBe(card.takenHere('outils'));
    await card.choose('Tech');
    expect(card.actionLabel()).toBe(createLabel('outils'));
    expect(sent(app)).toEqual([]);
  });

  test('A category created for a private item sends its name only', async () => {
    const item = anItem({
      title: 'Compte rendu',
      user_note: 'Rappeler le cabinet',
      is_private: true,
      status: 'extracted',
      category_id: null,
    });
    const app = await showSheet(item, { categories: HOUSE });
    app.writes.answer(writeAnswers.created(aCategory(NEW, 'Santé', { color: TEAL })));

    await openCard('Santé');
    expect(screen.getByText(AI_READS)).toBeVisible();
    await card.pressAction();
    await save('Ranger dans Santé');

    // The two writes of the user, to the server of Hippo, and nothing that asks for an analysis.
    expect(sent(app)).toEqual([
      ['POST', '/api/categories', { name: 'Santé', color: TEAL }],
      ['PATCH', `/api/items/${item.id}`, filed(NEW)],
    ]);
    // Their whole bodies, as they leave: nothing of the item, not even its id.
    expect(app.writes.jsonTexts).toEqual([
      JSON.stringify({ name: 'Santé', color: TEAL }),
      JSON.stringify(filed(NEW)),
    ]);
  });

  test('A name too long is refused before it is sent', async () => {
    const app = await showSheet(anItemIn(TRAVAUX), { categories: HOUSE });

    await typeText('x'.repeat(51));
    // Of a type or a tag it would be said there: a category has its card.
    expect(screen.queryByText('50 caractères au plus.')).toBeNull();
    await newCategory();

    expect(screen.getByText('50 caractères au plus.')).toBeVisible();
    expect(card.action()).toBeDisabled();
    await card.pressAction();
    expect(sent(app)).toEqual([]);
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

  test('created with nothing typed, VoiceOver is told where the item goes', async () => {
    const app = await showSheet(anItemIn(TRAVAUX), { categories: HOUSE });
    app.writes.answer(writeAnswers.created(electricite));
    await newCategory();
    await card.type('Nom', 'Électricité');
    const announced = announcements();

    await card.pressAction();

    expect(announced.mock.calls).toEqual([[SENDING], ['Électricité, catégorie principale']]);
  });

  test('one created on the shelves is there before any sync brings it', async () => {
    const app = await showSheet(anItemIn(TRAVAUX), {
      categories: HOUSE,
      server: (server) => {
        server.fallback = () => answers.noAnswer();
      },
    });
    await cancel();
    await act(async () => router.push('/category/new'));
    await settle();
    app.writes.answer(writeAnswers.created(aCategory(NEW, 'Jardin')));
    await card.type('Nom', 'Jardin');
    await card.pressAction();

    await openSheet();
    expect(labels()).toContain('Jardin, 0 élément');
    await move('Jardin');
    await save('Ranger dans Jardin');

    expect(filings(app)).toEqual([filed(NEW)]);
  });

  test('two are created one under the other, before any sync brings the first', async () => {
    const app = await showSheet(anItemIn(null), {
      categories: HOUSE,
      server: (server) => {
        server.fallback = () => answers.noAnswer();
      },
    });
    app.writes.answer(
      writeAnswers.created(aCategory(NEW, 'Astronomie', { color: TEAL })),
      writeAnswers.created(aCategory(41, 'Planètes', { parent_id: NEW })),
    );
    await openCard('Astronomie');
    await card.pressAction();

    await openCard('Planètes');
    // The top of the branch of the draft: the one just created.
    expect(card.path()).toBe('Astronomie ›');
    await card.pressAction();

    expect(sent(app).at(-1)).toEqual([
      'POST',
      '/api/categories',
      { name: 'Planètes', parent_id: NEW },
    ]);
    await save('Ranger dans Planètes');
    // The one above holds it: it is not without any item.
    expect(toastText()).toBe('Rangé dans Planètes.');
  });

  test('The return key opens nothing and never creates', async () => {
    const app = await showSheet(anItemIn(TRAVAUX), { categories: HOUSE });

    await typeText('Électricité');
    await pressReturn();
    expect(isCardShown()).toBe(false);
    expect(typed()).toBe('Électricité');
    await openKind('Type');
    await typeText('Podcast');
    await pressReturn();

    expect(typed()).toBe('Podcast');
    expect(sent(app)).toEqual([]);
  });

  test('no name is offered with nothing typed, nor for a tag', async () => {
    await showSheet(anItemIn(TRAVAUX), { categories: HOUSE });

    await typeText('   ');
    expect(screen.queryByRole('button', { name: /^Créer / })).toBeNull();
    await openKind('Tags');
    await typeText('x'.repeat(51));

    expect(screen.queryByText('50 caractères au plus.')).toBeNull();
  });

  test('« Nouvelle » and « Créer « … » » touched at once open one card', async () => {
    const item = anItemIn(TRAVAUX);
    const app = await showSheet(item, { categories: HOUSE });
    await typeText('Électricité');
    const [row, plus] = [button(createLabel('Électricité')), button('Nouvelle catégorie')];
    await act(async () => {
      await fireEvent.press(row);
      await fireEvent.press(plus);
    });
    await settle();

    await card.cancel();

    expect(app.pathname()).toBe(`/filing/${item.id}`);
  });

  test.each(['Électricité', ''])(
    'what was just created is said, read in its place, and shown: « %s » typed',
    async (typed) => {
      const focused = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent').mockImplementation();
      const app = await showSheet(anItemIn(TRAVAUX), { categories: HOUSE });
      app.writes.answer(writeAnswers.created(electricite));
      await (typed === '' ? newCategory() : openCard(typed));
      await card.type('Nom', 'Électricité');
      focused.mockClear();
      scrollCommands();
      const announced = announcements();

      await card.pressAction();

      // The card said its wait; the row, which has the focus, says it once more, with where it is.
      expect(focused.mock.calls.map(([, event]) => event)).toEqual(['focus']);
      expect(announced.mock.calls).toEqual([[SENDING], ['Électricité, catégorie principale']]);
      expect(scrollCommands()).toHaveLength(1);
    },
  );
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
    await newCategory();
    expect(screen.getByText(CARD_OFFLINE)).toBeVisible();
    await card.pressAction();
    expect(alertsShown()).toMatchObject([{ title: 'Pas de réseau' }]);
    expect(card.field('Nom').props.value).toBe('Jardinage');
    await card.cancel();
    // It was given what is typed in the sheet: nothing is lost, nothing is asked.
    expect(alertsShown()).toHaveLength(1);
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

  test('without network, a type says it in the sheet', async () => {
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
    await openCard('Électricité');
    await card.choose('Tech');

    await card.pressAction();
    expect(alertsShown()).toEqual([]);
    await settle(WRITE_TIMEOUT_MS);

    expect(alertsShown()).toMatchObject([{ title: 'Pas de réseau' }]);
    // All is as it was, ready to try again.
    expect(card.path()).toBe('Tech ›');
    expect(card.actionLabel()).toBe(createLabel('Électricité'));
    await app.syncs({}, 'T3');
    expect(creations(app)).toHaveLength(1);
  });

  test('A creation whose answer is lost is not made again elsewhere', async () => {
    const app = await showSheet(anItemIn(TRAVAUX), { categories: HOUSE });
    app.writes.answer(writeAnswers.noAnswer());
    await openCard('Tests');
    await card.choose('Java & Spring, dans Tech › Dev');
    await card.pressAction();
    expect(alertsShown()).toMatchObject([{ title: 'Pas de réseau' }]);

    // It was made after all.
    await app.syncs({ categories: [aCategory(NEW, 'Tests', { parent_id: JAVA })] }, 'T3');

    expect(card.chosen()).toEqual(['Java & Spring, dans Tech › Dev']);
    expect(card.actionLabel()).toBe(card.takenHere('Tests'));
    await card.pressAction();
    expect(creations(app)).toHaveLength(1);
  });

  test('A name taken meanwhile is said, then found', async () => {
    const app = await showSheet(anItemIn(null), { categories: HOUSE });
    app.writes.answer(writeAnswers.problem(409, NAME_TAKEN));
    await openCard('Jardinage');

    await card.pressAction();

    expect(screen.getByText(`${quoted('Jardinage')} existe déjà à la racine.`)).toBeVisible();
    expect(card.actionLabel()).toBe(card.takenHere('Jardinage'));
    expect(alertsShown()).toEqual([]);
    await app.syncs({ categories: [aCategory(NEW, 'Jardinage')] }, 'T3');
    await card.cancel();

    expect(labels()).toEqual(['Jardinage, 0 élément']);
    expect(kind('Catégorie').props.accessibilityLabel).toBe('Catégorie, À trier');
  });

  test.each([
    ['a refusal', writeAnswers.problem(400, 'about:blank', 'Nom refusé.'), 'Hippo a refusé'],
    ['a server that does not know how', writeAnswers.problem(404), 'Hippo a refusé'],
    ['a wrong token', writeAnswers.problem(401), 'Accès refusé'],
  ])('%s keeps the card, the draft and what is typed', async (_, answer, title) => {
    const app = await showSheet(anItemIn(TRAVAUX), { categories: HOUSE });
    app.writes.answer(answer);
    await move('Cuisine');
    await openCard('Électricité');

    await card.pressAction();

    expect(alertsShown()).toMatchObject([{ title }]);
    expect(card.field('Nom').props.value).toBe('Électricité');
    await card.cancel();
    expect(typed()).toBe('Électricité');
    expect(button('Ranger dans Cuisine')).toBeEnabled();
  });

  test('Nothing is written while a creation waits', async () => {
    const item = anItemIn(IA);
    const app = await showSheet(item, { categories: [...HOUSE, aCategory(IA, 'IA')] });
    const held = app.writes.hold();
    app.writes.answer(held.answer);
    await openCard('Électricité');

    await card.pressAction();
    expect(card.actionLabel()).toBe(SENDING);
    await card.pressAction();
    await card.cancel();
    held.release(writeAnswers.created(aCategory(NEW, 'Électricité', { parent_id: IA })));
    await settle();

    expect(creations(app)).toHaveLength(1);
    expect(filings(app)).toEqual([]);
    expect(await app.queue.pending()).toEqual([]);
    expect(app.pathname()).toBe(`/filing/${item.id}`);
    // As it was, what is typed included, the category being there.
    expect(typed()).toBe('Électricité');
    expect(labels()).toEqual(['Électricité, dans IA, nouvelle, 0 élément']);
    expect(kind('Catégorie').props.accessibilityLabel).toBe('Catégorie, IA');
    await cancel();
    expect(toastText()).toBe(existsNow('Électricité'));
  });

  test('of a type, what is typed cannot be lost while it waits', async () => {
    const app = await showSheet(anItemIn(TRAVAUX), { categories: HOUSE });
    const held = app.writes.hold();
    app.writes.answer(held.answer);
    jest.spyOn(Keyboard, 'dismiss');
    await openKind('Type');
    await typeText('Podcast');
    const pressed = button(createLabel('Podcast'));
    await act(async () => {
      await fireEvent.press(pressed);
      await fireEvent.press(pressed);
    });
    expect(Keyboard.dismiss).toHaveBeenCalled();

    // Another kind would empty the field, whose text is needed if this fails.
    expect(field().props.editable).toBe(false);
    expect(kind('Catégorie')).toBeDisabled();
    await settle();
    // It unfolds.
    await settle();
    expect(list().getByText(SENDING)).toBeVisible();
    expect(creates('Podcast')).toBeDisabled();
    expect(button('Ranger dans Travaux')).toBeDisabled();

    held.release(writeAnswers.problem(500));
    await settle();
    expect(creations(app)).toHaveLength(1);
    expect(typed()).toBe('Podcast');
    expect(field().props.editable).toBe(true);
    expect(kind('Catégorie')).toBeEnabled();
  });

  test('a type a sheet closed on still answers: it is said', async () => {
    const app = await showSheet(anItemIn(TRAVAUX), { categories: HOUSE });
    const held = app.writes.hold();
    app.writes.answer(held.answer);
    await openKind('Type');
    await openCard('Podcast');
    await cancel();

    held.release(writeAnswers.created(aContentType('podcast', 'Podcast')));
    await settle();

    expect(toastText()).toBe(existsNow('Podcast'));
    expect(filings(app)).toEqual([]);
  });

  test('a quick answer shows nothing of the wait', async () => {
    const app = await showSheet(anItemIn(TRAVAUX), { categories: HOUSE });
    const held = app.writes.hold();
    app.writes.answer(held.answer);
    await openKind('Type');
    await typeText('Podcast');

    await press(button(createLabel('Podcast')));

    expect(screen.queryByText(SENDING)).toBeNull();
    held.release(writeAnswers.created(aContentType('podcast', 'Podcast')));
    await settle();
    expect(kind('Type').props.accessibilityLabel).toBe('Type, Podcast');
  });

  test('no card opens while a slow filing is written', async () => {
    const app = await showSheet(anItemIn(TRAVAUX), { categories: HOUSE });
    await move('Cuisine');
    await typeText('Électricité');
    const free = busyCopy(app);
    await press(button('Ranger dans Cuisine'));
    // Before it is shown inactive too.
    await press(button('Nouvelle catégorie'));
    expect(isCardShown()).toBe(false);
    await settle();

    expect(creates('Électricité')).toBeDisabled();
    expect(button('Nouvelle catégorie')).toBeDisabled();
    expect(screen.queryByText(SENDING)).toBeNull();

    await free();
    expect(creations(app)).toEqual([]);
  });

  test('the second of a double touch files nothing where the list has come back', async () => {
    const app = await showSheet(anItemIn(TRAVAUX), { categories: HOUSE });
    app.writes.answer(writeAnswers.created(electricite));
    await openCard('Électricité');
    await press(card.action());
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
    await openCard('Électricité');
    await card.pressAction();

    // Put in Cuisine too, from another iPhone.
    await app.syncs({ items: [{ ...item, secondary_category_ids: [CUISINE] }] }, 'T3');
    held.release(writeAnswers.created(electricite));
    await settle();

    expect(shownFiling()).toEqual([['Électricité'], ['Cuisine']]);
  });

  test('one created for another item is not for this sheet', async () => {
    await showSheet(anItemIn(TRAVAUX), { categories: HOUSE });
    let heard = true;

    await act(async () => {
      heard = announceCreated({ category: electricite, above: [], itemId: 'another', shown: true });
    });

    expect(heard).toBe(false);
    expect(shownFiling()).toEqual([['Travaux'], []]);
    expect(isShown('Électricité')).toBe(false);
  });

  test('another management write under way is waited for', async () => {
    const app = await showSheet(anItemIn(TRAVAUX), { categories: HOUSE });
    const held = app.writes.hold();
    app.writes.answer(held.answer);
    await openCard('Électricité');
    await card.pressAction();
    await card.cancel();
    await cancel();

    // Opened again while the first creation still waits: one at a time for the whole app.
    await press(fiche().getByRole('button', { name: /^Ranger, / }));
    await settle();
    await openCard('Jardinage');
    expect(card.actionLabel()).toBe(SENDING);
    expect(card.action()).toBeDisabled();
    await card.cancel();
    // Filing does not wait for it.
    expect(button('Ranger dans Travaux')).toBeEnabled();

    held.release(writeAnswers.created(electricite));
    await settle();
    // Not chosen by a sheet that did not ask for it: in its tree only.
    expect(kind('Catégorie').props.accessibilityLabel).toBe('Catégorie, Travaux');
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

    await save('Ranger dans Cuisine et Électricité');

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

  test('one answered once the card and the sheet are closed is said', async () => {
    const app = await showSheet(anItemIn(TRAVAUX), { categories: HOUSE });
    const held = app.writes.hold();
    app.writes.answer(held.answer);
    await openCard('Électricité');
    await card.pressAction();
    await card.cancel();
    await cancel();
    expect(toastText()).toBeNull();

    held.release(writeAnswers.created(electricite));
    await settle();

    expect(toastText()).toBe(existsNow('Électricité'));
    expect(filings(app)).toEqual([]);
  });

  test('one refused once the card is closed is said by an alert', async () => {
    const app = await showSheet(anItemIn(TRAVAUX), { categories: HOUSE });
    const held = app.writes.hold();
    app.writes.answer(held.answer);
    await openCard('Électricité');
    await card.pressAction();
    await card.cancel();

    held.release(writeAnswers.problem(409, NAME_TAKEN));
    await settle();

    expect(alertsShown()).toMatchObject([
      { title: `${quoted('Électricité')} existe déjà sous Maison.` },
    ]);
    expect(typed()).toBe('Électricité');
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
    await openCard('Électricité');
    for (let attempt = 0; attempt < 3; attempt += 1) {
      await card.pressAction();
    }
    await save('Ranger dans Électricité');

    expect(creations(app)).toHaveLength(3);
    for (const secret of ['Électricité', 'Travaux', 'Virtual threads', TEST_TOKEN]) {
      expect(printed()).not.toContain(secret);
    }
  });
});
