// What « Ranger » writes, and when (filing-sheet design D2): a draft, one button, each kind that
// changed written alone through the queue, then a message that says it and can undo it.
import { act, fireEvent, screen } from 'expo-router/testing-library';

import { pressUndo, toastBottom, toastText } from '@/features/edition/__fixtures__/edition';
import { setFontScale } from '@/features/library/__fixtures__/entries';
import { NO_BREAK_SPACE } from '@/features/library/itemText';
import { aTag } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { createItemWrites } from '@/features/offline/itemWrites';
import { writeAnswers } from '@/testing/fakeWrites';
import {
  actionsOf,
  alertsShown,
  chooseAction,
  followLink,
  goBack,
  press,
  pressTab,
  setSafeArea,
  settle,
  swipeSheetDown,
  within,
} from '@/testing/renderApp';
import tokens from '@/ui/theme/tokens.json';

import { busyCopy, patches } from '../__fixtures__/followedItem';
import {
  announcements,
  anItemIn,
  button,
  cancel,
  category,
  check,
  chips,
  CUISINE,
  DEV,
  fiche,
  filed,
  giveType,
  IA,
  INFRA,
  kindValues,
  MAISON,
  move,
  openKind,
  plusOf,
  openSheet,
  pressReturn,
  save,
  showFiche,
  shownFiling,
  showSheet,
  takeOut,
  type,
  typeText,
} from './__fixtures__/filingSheet';

const COLON = `${NO_BREAK_SPACE}:`;

// The size of jest is an accessibility one, where the button is in the bar (`layout.test.tsx`).
beforeEach(() => setFontScale(1));

afterEach(async () => {
  jest.restoreAllMocks();
  await setFontScale();
  await tearDown();
});

describe('One button writes what changed, and nothing before', () => {
  test('The button names all that the item goes to', async () => {
    await showSheet(anItemIn(IA));

    await check('Infra');
    expect(button('Ranger dans IA et Infra')).toBeVisible();
    await check('Dev');
    expect(button('Ranger dans IA et 2 autres')).toBeVisible();
  });

  test('Only what changed is written', async () => {
    const item = anItemIn(DEV);
    const app = await showSheet(item);

    await move('Cuisine');
    await giveType('Tuto');
    await settle();
    expect(app.writes.requests).toEqual([]);
    expect(await app.queue.pending()).toEqual([]);
    await save('Ranger dans Cuisine');

    expect(app.pathname()).toBe(`/item/${item.id}`);
    expect(patches(app)).toEqual([filed(CUISINE), { content_type: 'tutorial' }]);
    expect(fiche().getByText('Cuisine')).toBeVisible();
    expect(fiche().getByText(/ · Tuto · /)).toBeVisible();
  });

  test('Annuler and an unchanged draft write nothing', async () => {
    const item = anItemIn(DEV);
    const app = await showSheet(item);
    await move('Cuisine');
    await cancel();
    expect(app.pathname()).toBe(`/item/${item.id}`);

    await openSheet();
    expect(shownFiling()).toEqual([['Dev'], []]);
    await save('Ranger dans Dev');

    expect(app.pathname()).toBe(`/item/${item.id}`);
    expect(patches(app)).toEqual([]);
    expect(await app.queue.pending()).toEqual([]);
    expect(toastText()).toBeNull();
  });

  test('pulling the sheet down writes nothing either', async () => {
    const app = await showSheet(anItemIn(DEV));
    await move('Cuisine');

    await swipeSheetDown();
    await settle();

    expect(patches(app)).toEqual([]);
    expect(toastText()).toBeNull();
    expect(fiche().getByText('Dev')).toBeVisible();
  });

  test('a draft back to what the item is writes nothing', async () => {
    const app = await showSheet(anItemIn(IA, [INFRA]));
    await move('Infra');
    await move('IA');
    await check('Infra', 'Cuisine', 'Infra', 'Cuisine');
    await giveType('Tuto');
    await giveType('Astuce');

    await save('Ranger dans IA et Infra');

    expect(patches(app)).toEqual([]);
    expect(toastText()).toBeNull();
  });

  test('What could not be kept leaves the sheet open with its draft', async () => {
    const item = anItemIn(DEV);
    const app = await showSheet(item);
    await move('Cuisine');
    await giveType('Tuto');
    // The categories only: the type is kept.
    jest.spyOn(app.engine, 'writeItem').mockRejectedValueOnce(new Error('disk I/O error'));

    await save('Ranger dans Cuisine');

    expect(alertsShown()).toMatchObject([{ title: 'Enregistrement impossible' }]);
    expect(app.pathname()).toBe(`/filing/${item.id}`);
    expect(kindValues().slice(0, 2)).toEqual(['Catégorie, Cuisine', 'Type, Tuto']);
    expect(patches(app)).toEqual([{ content_type: 'tutorial' }]);

    // Again: only what is missing is written, and all of it is said.
    await save('Ranger dans Cuisine');

    expect(app.pathname()).toBe(`/item/${item.id}`);
    expect(alertsShown()).toHaveLength(1);
    expect(patches(app)).toEqual([{ content_type: 'tutorial' }, filed(CUISINE)]);
    expect(toastText()).toBe(`Rangé dans Cuisine. Type${COLON} Tuto.`);
  });

  test('the type alone not kept, only it is written again', async () => {
    const app = await showSheet(anItemIn(DEV));
    await move('Cuisine');
    await giveType('Tuto');
    const write = app.engine.writeItem.bind(app.engine);
    jest
      .spyOn(app.engine, 'writeItem')
      .mockImplementationOnce(write)
      .mockRejectedValueOnce(new Error('disk I/O error'));

    await save('Ranger dans Cuisine');
    expect(alertsShown()).toMatchObject([{ title: 'Enregistrement impossible' }]);
    expect(patches(app)).toEqual([filed(CUISINE)]);
    await save('Ranger dans Cuisine');

    expect(patches(app)).toEqual([filed(CUISINE), { content_type: 'tutorial' }]);
  });

  test('every kind that changed is kept at once, before the copy shows any', async () => {
    const item = anItemIn(IA);
    const app = await showSheet(item, { tags: [aTag(2, 'rust')] });
    app.writes.networkOff = true;
    await check('Cuisine');
    await giveType('Tuto');
    await openKind('Tags');
    await typeText('rust');
    await pressReturn();
    const free = busyCopy(app);

    await press(button('Ranger dans IA et Cuisine'));

    expect((await app.queue.pending()).map(({ body }) => body)).toEqual([
      filed(IA, CUISINE),
      { content_type: 'tutorial' },
      { tags: ['rust'] },
    ]);
    await free();
    expect(app.pathname()).toBe(`/item/${item.id}`);
  });

  test('the button pressed again while the copy is slow writes nothing more', async () => {
    const item = anItemIn(DEV);
    const app = await showSheet(item);
    await move('Cuisine');
    const free = busyCopy(app);
    const written = jest.spyOn(app.engine, 'writeItem');

    const pressed = button('Ranger dans Cuisine');
    await act(async () => {
      await fireEvent.press(pressed);
      await fireEvent.press(pressed);
    });
    await free();

    expect(written).toHaveBeenCalledTimes(1);
    expect(patches(app)).toEqual([filed(CUISINE)]);
    expect(app.pathname()).toBe(`/item/${item.id}`);
  });
});

describe('While the button writes, the draft is what it writes', () => {
  const tags = [aTag(1, 'java'), aTag(2, 'rust')];

  test('Nothing is chosen while the button writes', async () => {
    const item = anItemIn(DEV, [], { tag_ids: [1] });
    const app = await showSheet(item, { tags });
    await move('Cuisine');
    const free = busyCopy(app);
    const announced = announcements();
    await press(button('Ranger dans Cuisine'));

    // At once, before anything shows it.
    await move('Maison');
    await check('Infra');
    await takeOut('Cuisine');
    await chooseAction(category('Infra'), 'Ajouter');
    await giveType('Tuto');
    await openKind('Tags');
    await press(button('Retirer java'));
    await press(screen.getByRole('button', { name: /^rust, / }));
    await typeText('sql');
    await pressReturn();
    await press(button('Créer « sql »'));

    expect(kindValues()).toEqual(['Catégorie, Cuisine', 'Type, Astuce', 'Tags, java']);
    expect(announced).not.toHaveBeenCalled();
    await free();
    expect(patches(app)).toEqual([filed(CUISINE)]);
    expect(app.pathname()).toBe(`/item/${item.id}`);
    expect(toastText()).toBe('Rangé dans Cuisine.');
  });

  test('nor taken out by its cross, inactive once it lasts', async () => {
    const app = await showSheet(anItemIn(DEV, [INFRA]), { tags });
    await move('Cuisine');
    const free = busyCopy(app);
    await press(button('Ranger dans Cuisine et Infra'));

    await takeOut('Infra');
    expect(chips()).toEqual(['Cuisine principale', 'Infra']);
    await settle();
    expect(button('Retirer Infra')).toBeDisabled();
    expect(plusOf(category('Infra'))).toBeDisabled();
    await free();
    expect(patches(app)).toEqual([filed(CUISINE, INFRA)]);
  });

  test('when it lasts, the choices and the button are shown inactive', async () => {
    const app = await showSheet(anItemIn(DEV, [], { tag_ids: [1] }), { tags });
    await move('Cuisine');
    const free = busyCopy(app);
    await press(button('Ranger dans Cuisine'));
    // The usual write is over by then: nothing flickers.
    expect(button('Ranger dans Cuisine')).toBeEnabled();
    expect(category('Maison')).toBeEnabled();
    await settle();

    expect(button('Ranger dans Cuisine')).toBeDisabled();
    expect(category('Maison')).toBeDisabled();
    expect(actionsOf(category('Maison'))).toEqual([]);
    await openKind('Type');
    expect(type('Tuto')).toBeDisabled();
    await openKind('Tags');
    expect(button('Retirer java')).toBeDisabled();
    expect(screen.getByRole('button', { name: /^rust, / })).toBeDisabled();
    await typeText('sql');
    expect(button('Créer « sql »')).toBeDisabled();
    // What writes nothing still answers.
    expect(button('Annuler')).toBeEnabled();
    await free();
  });

  test('at the accessibility sizes, the button of the bar too', async () => {
    await setFontScale(3);
    const app = await showSheet(anItemIn(DEV));
    await move('Cuisine');
    const free = busyCopy(app);
    await press(button('Ranger'));
    await settle();

    expect(button('Ranger')).toBeDisabled();
    await free();
  });

  test('they answer again when the iPhone could not keep it', async () => {
    const app = await showSheet(anItemIn(DEV));
    await move('Cuisine');
    jest
      .spyOn(app.engine, 'writeItem')
      .mockImplementationOnce(
        () =>
          new Promise((_, reject) => setTimeout(() => reject(new Error('disk I/O error')), 1_000)),
      );
    await press(button('Ranger dans Cuisine'));
    await settle();
    expect(category('Maison')).toBeDisabled();

    await settle(1_000);

    expect(alertsShown()).toMatchObject([{ title: 'Enregistrement impossible' }]);
    await move('Maison');
    await save('Ranger dans Maison');
    expect(patches(app)).toEqual([filed(MAISON)]);
  });
});

describe('The sheet starts from the last filing', () => {
  test('Ranger opened again at once starts from the last filing', async () => {
    const app = await showSheet(anItemIn(IA));
    // Nothing is written in the copy any more, as during a full sync.
    const free = busyCopy(app);
    await move('Cuisine');
    await press(button('Ranger dans Cuisine'));
    // It closes once the copy has it: pulled down before.
    await swipeSheetDown();
    expect(fiche().getByText('IA')).toBeVisible();

    await openSheet();
    expect(shownFiling()).toEqual([['Cuisine'], []]);
    await check('Dev');
    await press(button('Ranger dans Cuisine et Dev'));
    await free();

    // The second one took the place of the first, which was still waiting.
    expect(patches(app)).toEqual([filed(CUISINE, DEV)]);
    expect(fiche().getByText('Cuisine')).toBeVisible();
    expect(fiche().getByText('Aussi dans Dev')).toBeVisible();
  });

  test('its type and its tags too', async () => {
    const tags = [aTag(1, 'java'), aTag(2, 'go')];
    const item = anItemIn(IA, [], { tag_ids: [1] });
    const app = await showFiche(item, { tags });
    app.writes.networkOff = true;
    const free = busyCopy(app);
    const writes = createItemWrites(app.engine);
    void writes.setContentType(item.id, 'tutorial');
    void writes.setTags(item.id, ['go', 'nouveau']);

    await openSheet();

    expect(kindValues()).toEqual(['Catégorie, IA', 'Type, Tuto', 'Tags, go, nouveau']);
    await free();
  });
});

describe('The draft follows what leaves the copy', () => {
  test('until something is touched, the sheet follows the item', async () => {
    const item = anItemIn(IA);
    const app = await showSheet(item);

    // Filed elsewhere meanwhile.
    await app.syncs({ items: [{ ...item, category_id: MAISON }] }, 'T3');
    expect(shownFiling()).toEqual([['Maison'], []]);
    await save('Ranger dans Maison');

    expect(toastText()).toBeNull();
    expect(patches(app)).toEqual([]);
  });

  test('a sync does not reset the draft', async () => {
    const item = anItemIn(IA);
    const app = await showSheet(item);
    await move('Cuisine');

    await app.syncs({ items: [{ ...item, category_id: MAISON, content_type: 'note' }] }, 'T3');

    expect(kindValues().slice(0, 2)).toEqual(['Catégorie, Cuisine', 'Type, Astuce']);
    await save('Ranger dans Cuisine');
    // The type given elsewhere stays: nothing changed it here.
    expect(patches(app)).toEqual([filed(CUISINE)]);
    expect(toastText()).toBe('Rangé dans Cuisine.');
  });

  test('nor does it write back the tags changed elsewhere', async () => {
    const item = anItemIn(IA, [], { tag_ids: [1] });
    const app = await showSheet(item, { tags: [aTag(1, 'java'), aTag(2, 'rust')] });
    await move('Cuisine');

    await app.syncs({ items: [{ ...item, tag_ids: [2] }] }, 'T3');

    expect(kindValues()[2]).toBe('Tags, java');
    await save('Ranger dans Cuisine');
    expect(patches(app)).toEqual([filed(CUISINE)]);
    expect(toastText()).toBe('Rangé dans Cuisine.');
  });

  test('A category of the draft deleted meanwhile leaves the others', async () => {
    const app = await showSheet(anItemIn(IA));
    await move('Cuisine');
    await check('Infra', 'Dev');

    await app.syncs({ deletedCategories: [CUISINE] }, 'T3');
    await save('Ranger dans Infra et Dev');

    expect(patches(app)).toEqual([filed(INFRA, DEV)]);
  });

  test('one after the other too, whatever its place', async () => {
    const app = await showSheet(anItemIn(IA));
    await move('Cuisine');
    await check('Infra', 'Dev');

    await app.syncs({ deletedCategories: [INFRA] }, 'T3');
    expect(kindValues()[0]).toBe('Catégories, Cuisine, Dev');
    // Its main one now: the first of the others takes its place.
    await app.syncs({ deletedCategories: [CUISINE] }, 'T4');
    expect(kindValues()[0]).toBe('Catégorie, Dev');
    await save('Ranger dans Dev');

    expect(patches(app)).toEqual([filed(DEV)]);
  });

  test('A draft left without any category goes back to those of the item', async () => {
    const app = await showSheet(anItemIn(IA));
    await move('Cuisine');

    await app.syncs({ deletedCategories: [CUISINE] }, 'T3');
    await save('Ranger dans IA');

    expect(patches(app)).toEqual([]);
    expect(toastText()).toBeNull();
  });

  test('a draft emptied by hand stays in À trier when a category goes', async () => {
    const app = await showSheet(anItemIn(IA));
    await takeOut('IA');

    await app.syncs({ deletedCategories: [CUISINE] }, 'T3');
    await save('Mettre dans À trier');

    expect(patches(app)).toEqual([filed(null)]);
  });

  test('A category merged meanwhile gives its place in the draft', async () => {
    const item = anItemIn(IA);
    const moved = { ...item, category_id: INFRA };
    const app = await showSheet(item);
    await check('Cuisine');

    await app.syncs({ items: [moved], deletedCategories: [IA] }, 'T3');
    await save('Ranger dans Infra et Cuisine');

    expect(patches(app)).toEqual([filed(INFRA, CUISINE)]);
  });

  test('a category merged meanwhile, untouched here, is neither written nor said', async () => {
    const item = anItemIn(IA);
    const moved = { ...item, category_id: INFRA };
    const app = await showSheet(item);
    await giveType('Tuto');

    await app.syncs({ items: [moved], deletedCategories: [IA] }, 'T3');
    await save('Ranger dans Infra');

    expect(patches(app)).toEqual([{ content_type: 'tutorial' }]);
    expect(toastText()).toBe(`Type${COLON} Tuto.`);
  });
});

describe('A filing is said and can be undone', () => {
  const hasUndo = () =>
    within(screen.getByTestId('toast')).queryByRole('button', { name: 'Annuler' }) !== null;
  /** Adds an existing tag, by the return key. */
  const addTag = async (name: string) => {
    await openKind('Tags');
    await typeText(name);
    await pressReturn();
  };

  test('Annuler brings back the categories, the type and the tags', async () => {
    const tags = [aTag(1, 'java'), aTag(2, 'rust')];
    const app = await showSheet(anItemIn(IA, [INFRA], { tag_ids: [1] }), { tags });
    await move('Cuisine');
    await check('Infra');
    await giveType('Tuto');
    await openKind('Tags');
    await press(screen.getByRole('button', { name: 'Retirer java' }));
    await addTag('rust');
    await save('Ranger dans Cuisine');
    expect(toastText()).toBe(`Rangé dans Cuisine. Type${COLON} Tuto. Tags modifiés.`);
    expect(fiche().getByText('rust')).toBeVisible();

    await pressUndo();
    await settle();

    expect(patches(app).slice(-3)).toEqual([
      filed(IA, INFRA),
      { content_type: 'tip' },
      { tags: ['java'] },
    ]);
    expect(fiche().getByText('IA')).toBeVisible();
    expect(fiche().getByText('Aussi dans Infra')).toBeVisible();
    expect(fiche().getByText(/ · Astuce · /)).toBeVisible();
    expect(fiche().getByText('java')).toBeVisible();
    expect(fiche().queryByText('rust')).toBeNull();
  });

  test('What was kept before the rest is given up is said', async () => {
    const app = await showSheet(anItemIn(DEV));
    await move('Cuisine');
    await giveType('Tuto');
    jest.spyOn(app.engine, 'writeItem').mockRejectedValueOnce(new Error('disk I/O error'));
    await save('Ranger dans Cuisine');

    await cancel();

    expect(toastText()).toBe(`Type${COLON} Tuto.`);
    await pressUndo();
    await settle();
    expect(patches(app)).toEqual([{ content_type: 'tutorial' }, { content_type: 'tip' }]);
  });

  test('A sheet pulled down while it writes files the item', async () => {
    const app = await showSheet(anItemIn(IA));
    const free = busyCopy(app);
    await move('Cuisine');
    await press(button('Ranger dans Cuisine'));

    await swipeSheetDown();
    // Said once it is known to be kept.
    expect(toastText()).toBeNull();
    await free();

    expect(patches(app)).toEqual([filed(CUISINE)]);
    expect(fiche().getByText('Cuisine')).toBeVisible();
    expect(toastText()).toBe('Rangé dans Cuisine.');
    await pressUndo();
    await settle();
    expect(patches(app)).toEqual([filed(CUISINE), filed(IA)]);
  });

  test('a double touch on the button does not undo the filing', async () => {
    const app = await showSheet(anItemIn(IA));
    await move('Cuisine');
    await press(button('Ranger dans Cuisine'));
    expect(toastText()).toBe('Rangé dans Cuisine.');

    // Where the button was, a moment later.
    await pressUndo();
    await settle();

    expect(patches(app)).toEqual([filed(CUISINE)]);
    expect(toastText()).toBe('Rangé dans Cuisine.');
    await pressUndo();
    await settle();
    expect(patches(app)).toEqual([filed(CUISINE), filed(IA)]);
  });

  test('tags alone are said, and undone', async () => {
    const app = await showSheet(anItemIn(IA), { tags: [aTag(2, 'rust')] });
    await addTag('rust');
    await save('Ranger dans IA');
    expect(toastText()).toBe('Tags modifiés.');

    await pressUndo();
    await settle();

    expect(patches(app)).toEqual([{ tags: ['rust'] }, { tags: [] }]);
  });

  test('an item put in À trier is said, and undone', async () => {
    const app = await showSheet(anItemIn(DEV));
    await takeOut('Dev');
    await save('Mettre dans À trier');
    expect(toastText()).toBe('Dans À trier.');

    await pressUndo();
    await settle();

    expect(patches(app)).toEqual([filed(null), filed(DEV)]);
  });

  test('A first type is said without Annuler', async () => {
    await showSheet(anItemIn(DEV, [], { content_type: null }));
    await giveType('Note');
    await save('Ranger dans Dev');

    expect(toastText()).toBe(`Type${COLON} Note.`);
    expect(hasUndo()).toBe(false);
  });

  test('Annuler brings back the categories and leaves a first type', async () => {
    const app = await showSheet(anItemIn(DEV, [], { content_type: null }));
    await move('Cuisine');
    await giveType('Note');
    await save('Ranger dans Cuisine');
    expect(toastText()).toBe(`Rangé dans Cuisine. Type${COLON} Note.`);

    await pressUndo();
    await settle();

    expect(patches(app)).toEqual([filed(CUISINE), { content_type: 'note' }, filed(DEV)]);
    expect(toastText()).toBe(`Le type reste${COLON} Note.`);
  });

  test('A category deleted meanwhile is not brought back', async () => {
    const app = await showSheet(anItemIn(IA));
    await move('Cuisine');
    await save('Ranger dans Cuisine');
    await app.syncs({ deletedCategories: [IA] }, 'T3');

    await pressUndo();
    await settle();

    expect(patches(app)).toEqual([filed(CUISINE)]);
    expect(toastText()).toBe("Une de ces catégories n'existe plus. L'élément reste où il est.");
    expect(fiche().getByText('Cuisine')).toBeVisible();
  });

  test('a deleted category and a first type are both said', async () => {
    const app = await showSheet(anItemIn(IA, [], { content_type: null }));
    await move('Cuisine');
    await giveType('Note');
    await save('Ranger dans Cuisine');
    await app.syncs({ deletedCategories: [IA] }, 'T3');

    await pressUndo();
    await settle();

    expect(toastText()).toBe(
      `Une de ces catégories n'existe plus. L'élément reste où il est. Le type reste${COLON} Note.`,
    );
  });

  test('without network, what Annuler brings back takes the place of what waited', async () => {
    const item = anItemIn(DEV);
    const app = await showSheet(item);
    app.writes.networkOff = true;
    await move('Cuisine');
    await save('Ranger dans Cuisine');

    await pressUndo();
    await settle();

    expect(fiche().getByText('Dev')).toBeVisible();
    app.writes.networkOff = false;
    await app.syncs({ items: [item] });
    await settle();
    expect(patches(app)).toEqual([filed(DEV)]);
  });

  test('an Annuler the iPhone cannot keep is said, and the item stays', async () => {
    const app = await showSheet(anItemIn(DEV));
    await move('Cuisine');
    await save('Ranger dans Cuisine');
    const sentBefore = patches(app);
    jest.spyOn(app.engine, 'writeItem').mockRejectedValueOnce(new Error('disk I/O error'));

    await pressUndo();
    await settle();

    expect(alertsShown()).toMatchObject([{ title: 'Enregistrement impossible' }]);
    expect(fiche().getByText('Cuisine')).toBeVisible();
    expect(patches(app)).toEqual(sentBefore);
  });

  test('« Aussi dans » opens the sheet too', async () => {
    const app = await showFiche(anItemIn(IA, [INFRA]));
    expect(fiche().getByText('Aussi dans Infra')).toBeVisible();
    await press(fiche().getByRole('button', { name: 'Ranger, IA, aussi dans Infra' }));
    await settle();

    await check('Dev');
    await save('Ranger dans IA et 2 autres');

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
    expect(button('Reprendre à 40 %')).toBeVisible();
    await openSheet();
    await check('Dev');
    const { sm } = tokens.spacing;
    /** Where there are tabs, over them. */
    const usual = 34 + tokens.sizes.tabBar + sm;
    /** On the fiche, which has none: over its bar, then over the offer and its gap. */
    const onFiche = 34 + 52 + sm + 44 + sm;
    await press(button('Ranger dans IA et Dev'));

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
});

// As the other messages of a write of an item (« Lu. », « Épinglé. »): the refusal is said apart, by
// the alert of the queue (RG-102).
describe('A filing the server refuses leaves the item as it was, its message shown', () => {
  test.each([
    ['a category it no longer has', 400, 'urn:hippo:problem:unknown-category', 1],
    ['anything else', 400, 'urn:hippo:problem:invalid-request', 1],
    // Dropped without a word (RG-102).
    ['an item it no longer has', 404, 'urn:hippo:problem:not-found', 0],
  ])('%s', async (_, status, problem, said) => {
    const app = await showSheet(anItemIn(IA));
    app.writes.answer(writeAnswers.problem(status, problem));

    await move('Dev');
    await save('Ranger dans Dev');

    expect(alertsShown()).toHaveLength(said);
    expect(toastText()).toBe('Rangé dans Dev.');
    expect(fiche().getByText('IA')).toBeVisible();
    expect(patches(app)).toEqual([filed(DEV)]);
  });

  test('a type it no longer has', async () => {
    const app = await showSheet(anItemIn(IA));
    app.writes.answer(writeAnswers.problem(400, 'urn:hippo:problem:unknown-content-type'));

    await giveType('Tuto');
    await save('Ranger dans IA');

    expect(alertsShown()).toHaveLength(1);
    expect(toastText()).toBe(`Type${COLON} Tuto.`);
    expect(fiche().getByText(/ · Astuce · /)).toBeVisible();
  });
});
