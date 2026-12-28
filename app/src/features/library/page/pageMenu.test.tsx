// The menu ⋯ of the page of a category (library, category-card design D9): the gestures of its row on the
// shelves, on the app's real routes.
import { act, screen } from 'expo-router/testing-library';

import {
  announcements,
  button,
  cancel,
  openTab,
  path,
  pressAction,
  quoted,
  type as typeIn,
} from '@/features/classification/__fixtures__/categoryCard';
import { announceMerged } from '@/features/classification/mergeEvents';
import { row, sent } from '@/features/classification/__fixtures__/shelves';
import { aCategory, aContentType, anItem, aTag } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { writeAnswers } from '@/testing/fakeWrites';
import {
  actionsOf,
  alertsShown,
  inLibraryList,
  inTop,
  menuHeadingLabelled,
  openList,
  press,
  pressAlertButton,
  pressTab,
  renderApp,
  settle,
  styleOf,
  topBarItems,
  topMenu,
  topTitle,
  within,
  type App,
  type AppOptions,
} from '@/testing/renderApp';
import { categoryFill } from '@/ui/colour';

import { setFontScale, setPhone } from '../__fixtures__/entries';
import type { ListScope } from '../scope';

const [ORANGE, GREEN] = ['#BC5805', '#32851B'];
const CUISINE = aCategory(3, 'Cuisine', { color: ORANGE, display_color: ORANGE });
const MENAGE = aCategory(9, 'Ménage');
const MAISON = aCategory(5, 'Maison');
const VOYAGES = aCategory(7, 'Voyages');
const KUBERNETES = aCategory(8, 'Kubernetes', {
  status: 'proposed',
  proposal_reason: 'Trois éléments en parlent',
});
const MANAGE = 'Gérer la catégorie';
const SENDING = 'Envoi au serveur…';

const pageOf = ({ id, name, display_color }: ReturnType<typeof aCategory>): ListScope => ({
  kind: 'category',
  id,
  name,
  colour: display_color,
});
const manage = () =>
  topBarItems('library').find(({ accessibilityLabel }) => accessibilityLabel === MANAGE);
/** The greyed lines of the menu, by title. */
const greyed = () =>
  (manage()?.menu?.items ?? []).filter(({ disabled }) => disabled).map(({ title }) => title);
/** Chooses a line of the menu, as iOS tells it. */
async function choose(title: string): Promise<void> {
  await press(inTop('library').getByRole('button', { name: title }));
  await settle();
}

async function showLibrary(options: AppOptions): Promise<App> {
  const app = await renderApp(options);
  await pressTab('library');
  return app;
}
async function showPage(category: ReturnType<typeof aCategory>, ...others: (typeof MENAGE)[]) {
  const app = await showLibrary({ content: { categories: [category, ...others] } });
  await openList(pageOf(category));
  expect(topTitle('library')).toBe(category.name);
  return app;
}

beforeEach(() => setPhone(402));

afterEach(async () => {
  jest.restoreAllMocks();
  await setFontScale();
  await tearDown();
});

describe('The page of a category offers its gestures', () => {
  test('The menu of the page is the one of the row', async () => {
    await showLibrary({
      content: {
        categories: [CUISINE, MENAGE, KUBERNETES],
        items: [anItem({ category_id: 3 }), anItem({ category_id: 8 })],
      },
    });
    const onShelves = [CUISINE, MENAGE, KUBERNETES].map(({ name }) => actionsOf(row(name)));
    const heading = menuHeadingLabelled('Kubernetes');

    const onPages: unknown[] = [];
    const titles: unknown[] = [];
    for (const category of [CUISINE, MENAGE, KUBERNETES]) {
      await openList(pageOf(category));
      onPages.push(topMenu('library'));
      titles.push((manage()?.menu as { title?: string }).title);
      expect(topBarItems('library').map((item) => item.accessibilityLabel)).toEqual([
        'Capturer',
        'Filtrer',
        MANAGE,
      ]);
    }

    expect(onPages).toEqual(onShelves);
    expect(onShelves.map((actions) => actions.includes('Supprimer'))).toEqual([false, true, false]);
    expect(onShelves[2]).toContain('Accepter');
    expect(heading).toMatch(/^Proposée par l'IA/);
    expect(titles.map((title) => title ?? '')).toEqual(['', '', heading]);
  });

  test('The page follows what its menu changed', async () => {
    const app = await showPage(CUISINE);
    const fill = () =>
      styleOf(inTop('library').getByTestId('category-fill', { includeHiddenElements: true }))
        .backgroundColor;
    const green = { ...CUISINE, color: GREEN, display_color: GREEN };
    app.writes.answer(writeAnswers.ok(green));

    await choose('Modifier…');
    await openTab('Couleur et icône');
    await press(button('Vert'));
    await pressAction();
    expect(topTitle('library')).toBe('Cuisine');
    expect(screen.getByText('Enregistré.')).toBeVisible();
    expect(fill()).toBe(categoryFill(ORANGE).fill);

    await app.syncs({ categories: [green] });
    expect(fill()).toBe(categoryFill(GREEN).fill);
  });

  test('A subcategory is created from the page', async () => {
    const app = await showPage(VOYAGES);
    const lille = aCategory(12, 'Lille', { parent_id: 7 });
    app.writes.answer(writeAnswers.created(lille));

    await choose('Nouvelle sous-catégorie');
    expect(path()).toBe('Voyages ›');
    await typeIn('Nom', 'Lille');
    await pressAction();
    expect(screen.getByText(`${quoted('Lille')} est dans Voyages.`)).toBeVisible();

    await app.syncs({ categories: [lille] });
    expect(inLibraryList().getByRole('button', { name: /^Lille/ })).toBeVisible();
  });

  test('a proposal is accepted from there', async () => {
    const app = await showPage(KUBERNETES);
    const active = { ...KUBERNETES, status: 'active' as const };
    app.writes.answer(writeAnswers.ok(active));

    await choose('Accepter');
    await app.syncs({ categories: [active] });

    expect(sent(app)).toEqual([['PATCH', '/api/categories/8', { status: 'active' }]]);
    expect(topMenu('library')).not.toContain('Accepter');
    expect((manage()?.menu as { title?: string }).title ?? '').toBe('');
  });

  test('The page of a category that is no more closes', async () => {
    const app = await showPage(MENAGE);
    app.writes.answer(writeAnswers.noContent());
    await choose('Supprimer');
    expect(alertsShown().at(-1)?.title).toMatch(/^Supprimer «\sMénage\s»\s\?$/);
    expect(sent(app)).toEqual([]);
    await pressAlertButton('Supprimer');
    await settle();
    expect(sent(app)).toEqual([['DELETE', '/api/categories/9', null]]);
    expect(topTitle('library')).toBe('Bibliothèque');

    const photo = aCategory(4, 'Photo');
    await app.syncs({ categories: [photo, MAISON], deletedCategories: [9] });
    await openList(pageOf(photo));
    app.writes.answer(writeAnswers.ok(MAISON));
    await choose('Fusionner dans…');
    await press(
      within(screen.getByTestId('merge-targets')).getByRole('button', { name: /^Maison/ }),
    );
    await pressAlertButton('Fusionner');
    await settle();

    expect(app.pathname()).toBe('/library');
    expect(topTitle('library')).toBe('Bibliothèque');
  });

  test('a merge whose sheet is closed before the answer still closes the page', async () => {
    const app = await showPage(VOYAGES, MAISON);
    const held = app.writes.hold();
    app.writes.answer(held.answer);
    await choose('Fusionner dans…');
    await press(
      within(screen.getByTestId('merge-targets')).getByRole('button', { name: /^Maison/ }),
    );
    await pressAlertButton('Fusionner');
    await cancel();
    expect(topTitle('library')).toBe('Voyages');

    held.release(writeAnswers.ok(MAISON));
    await settle();

    expect(topTitle('library')).toBe('Bibliothèque');
  });

  test('a merge given up leaves the page', async () => {
    const app = await showPage(VOYAGES, MAISON);

    await choose('Fusionner dans…');
    await cancel();

    expect(topTitle('library')).toBe('Voyages');
    expect(sent(app)).toEqual([]);
  });

  test('nor does one merged from elsewhere close it', async () => {
    await showPage(VOYAGES, MAISON);
    await choose('Modifier…');
    await cancel();

    await act(async () => announceMerged({ kind: 'category', id: '7', targetName: 'Maison' }));

    expect(topTitle('library')).toBe('Voyages');
  });

  test.each([
    ['a merge', 'Fusionner dans…', () => cancel()],
    ['a deletion', 'Supprimer', () => pressAlertButton('Annuler')],
  ])('%s given up is forgotten: one merged elsewhere closes nothing', async (_, line, giveUp) => {
    await showPage(MENAGE, MAISON);
    await choose(line);
    await giveUp();
    await settle();

    await act(async () => announceMerged({ kind: 'category', id: '9', targetName: 'Maison' }));

    expect(topTitle('library')).toBe('Ménage');
  });

  test('A refused deletion leaves the page', async () => {
    const app = await showPage(MENAGE);
    app.writes.answer(writeAnswers.problem(409, 'urn:hippo:problem:category-not-empty'));

    await choose('Supprimer');
    await pressAlertButton('Supprimer');
    await settle();

    expect(alertsShown().at(-1)?.title).toBe('Hippo a refusé');
    expect(topTitle('library')).toBe('Ménage');
  });

  test('while a write waits, the page says it and its gestures are disabled', async () => {
    const app = await showPage(MENAGE);
    const held = app.writes.hold();
    app.writes.answer(held.answer);
    expect(greyed()).toEqual([]);

    const said = announcements();
    await choose('Supprimer');
    await pressAlertButton('Supprimer');
    await settle(50);
    // By the screen shown alone: the shelves are under it, and wait too.
    expect(said()).toEqual([SENDING]);
    expect(inLibraryList().getByText(SENDING)).toBeVisible();
    expect(greyed()).toEqual(topMenu('library'));

    held.release(writeAnswers.problem(500));
    await settle();
    expect(inLibraryList().queryByText(SENDING)).toBeNull();
    expect(greyed()).toEqual([]);
  });

  test('Without a category there is no menu', async () => {
    const app = await showLibrary({
      content: {
        categories: [CUISINE],
        contentTypes: [aContentType('recipe', 'Recette')],
        tags: [aTag(1, 'pain')],
        items: [anItem({ category_id: null, content_type: 'recipe', tag_ids: [1] })],
      },
    });
    const others: ListScope[] = [
      { kind: 'all' },
      { kind: 'type', id: 'recipe', name: 'Recette' },
      { kind: 'tag', id: 1, name: 'pain' },
    ];
    for (const scope of others) {
      await openList(scope);
      expect(topBarItems('library')).toHaveLength(2);
      expect(manage()).toBeUndefined();
    }

    await openList(pageOf(CUISINE));
    expect(manage()).toBeDefined();
    await app.syncs({ deletedCategories: [3] });

    expect(manage()).toBeUndefined();
    // Taken away by another iPhone, the page is not closed under the eye.
    expect(topTitle('library')).toBe('Cuisine');
  });
});
