// The menu ⋯ of the page of a category and of the list of a type or a tag (library, signs-and-gestures
// design D8): the gestures of their rows on the shelves, on the app's real routes.
import { act, fireEvent, screen } from 'expo-router/testing-library';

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
import { row, sent, showShelves, tagRow } from '@/features/classification/__fixtures__/shelves';
import { aCategory, aContentType, anItem, aTag } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { writeAnswers } from '@/testing/fakeWrites';
import {
  actionsOf,
  alertsShown,
  answerPrompt,
  inLibraryList,
  inTop,
  listedTitles,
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
import * as largeTitle from '@/ui/largeTitle';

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
const TUTO = aContentType('tutorial', 'Tuto');
const PODCAST = aContentType('podcast', 'Podcast', { has_template: false });
const VIDEO = aContentType('video_guide', 'Guide vidéo', {
  has_template: false,
  status: 'proposed',
  proposal_reason: 'Deux vidéos expliquent pas à pas',
});
const K8S = aTag(1, 'k8s');
const KUBE = aTag(2, 'kubernetes');
const MANAGE = 'Gérer la catégorie';
const MANAGE_TYPE = 'Gérer le type';
const MANAGE_TAG = 'Gérer le tag';
const SENDING = 'Envoi au serveur…';

const pageOf = ({ id, name, display_color }: ReturnType<typeof aCategory>): ListScope => ({
  kind: 'category',
  id,
  name,
  colour: display_color,
});
const listOfType = ({ key, name }: typeof TUTO): ListScope => ({ kind: 'type', id: key, name });
const listOfTag = ({ id, name }: typeof K8S): ListScope => ({ kind: 'tag', id, name });
const barLabels = () => topBarItems('library').map((item) => item.accessibilityLabel);
const manage = (label = MANAGE) =>
  topBarItems('library').find(({ accessibilityLabel }) => accessibilityLabel === label);
const headingOf = (label?: string) =>
  (manage(label)?.menu as { title?: string } | undefined)?.title ?? '';
/** The greyed lines of the menu, by title. */
const greyed = (label?: string) =>
  (manage(label)?.menu?.items ?? []).filter(({ disabled }) => disabled).map(({ title }) => title);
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

describe('The list of a category, a type or a tag offers its gestures', () => {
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

  test('The menus of a type and of a tag are those of their rows', async () => {
    await showShelves({
      content: {
        contentTypes: [TUTO, PODCAST, VIDEO],
        tags: [K8S, KUBE],
        items: [
          anItem({ content_type: 'tutorial', tag_ids: [1] }),
          anItem({ content_type: 'video_guide', tag_ids: [2] }),
        ],
      },
    });
    const types = [TUTO, PODCAST, VIDEO];
    const onShelves = [...types.map(({ name }) => row(name)), tagRow('k8s')].map(actionsOf);
    const heading = menuHeadingLabelled('Guide vidéo');

    const onLists: unknown[] = [];
    const titles: unknown[] = [];
    for (const [scope, label] of [
      ...types.map((type) => [listOfType(type), MANAGE_TYPE] as const),
      [listOfTag(K8S), MANAGE_TAG] as const,
    ]) {
      await openList(scope);
      expect(barLabels()).toEqual(['Capturer', 'Filtrer', label]);
      onLists.push(topMenu('library'));
      titles.push(headingOf(label));
    }

    expect(onLists).toEqual(onShelves);
    expect(onShelves.map((actions) => actions.includes('Supprimer'))).toEqual([
      false,
      true,
      false,
      false,
    ]);
    expect(onShelves[2]).toContain('Accepter');
    expect(onShelves[3]).toEqual(['Renommer…', 'Fusionner dans…']);
    expect(heading).toBe(`Proposé par l'IA : ${quoted('Deux vidéos expliquent pas à pas')}`);
    expect(titles).toEqual(['', '', heading, '']);
  });

  test('The list of a type or a tag takes its new name', async () => {
    const app = await showLibrary({
      content: {
        contentTypes: [TUTO],
        tags: [K8S],
        items: [anItem({ title: 'Installer Helm', content_type: 'tutorial', tag_ids: [1] })],
      },
    });

    await openList(listOfType(TUTO));
    const steps = { ...TUTO, name: 'Pas à pas' };
    app.writes.answer(writeAnswers.ok(steps));
    await choose('Modifier…');
    await fireEvent.changeText(screen.getByLabelText('Nom'), 'Pas à pas');
    await press(button('Enregistrer'));
    await settle();
    await app.syncs({ contentTypes: [steps] });
    expect(topTitle('library')).toBe('Pas à pas');
    expect(listedTitles()).toEqual(['Installer Helm']);

    await openList(listOfTag(K8S));
    const kube = { ...K8S, name: 'kube' };
    app.writes.answer(writeAnswers.ok(kube));
    await choose('Renommer…');
    await answerPrompt('kube', 'Renommer');
    await settle();
    await app.syncs({ tags: [kube] });
    expect(topTitle('library')).toBe('kube');
    expect(listedTitles()).toEqual(['Installer Helm']);

    expect(sent(app)).toEqual([
      ['PATCH', '/api/content-types/tutorial', { name: 'Pas à pas' }],
      ['PATCH', '/api/tags/1', { name: 'kube' }],
    ]);
  });

  test('The list of a type or a tag that is no more closes', async () => {
    const app = await showLibrary({
      content: {
        contentTypes: [TUTO, PODCAST, VIDEO],
        tags: [K8S, KUBE],
        items: [anItem({ content_type: 'video_guide', tag_ids: [1] }), anItem({ tag_ids: [2] })],
      },
    });
    const onShelves = () => [app.pathname(), topTitle('library')];

    await openList(listOfType(PODCAST));
    app.writes.answer(writeAnswers.noContent());
    await choose('Supprimer');
    await pressAlertButton('Supprimer');
    await settle();
    expect(onShelves()).toEqual(['/library', 'Bibliothèque']);

    for (const [scope, into, answer] of [
      [listOfType(VIDEO), 'Tuto', TUTO],
      [listOfTag(K8S), 'kubernetes', KUBE],
    ] as const) {
      await openList(scope);
      app.writes.answer(writeAnswers.ok(answer));
      await choose('Fusionner dans…');
      await press(
        within(screen.getByTestId('merge-targets')).getByRole('button', {
          name: new RegExp(`^${into}`),
        }),
      );
      await pressAlertButton('Fusionner');
      await settle();
      expect(onShelves()).toEqual(['/library', 'Bibliothèque']);
    }
    expect(sent(app).map(([method, path]) => [method, path])).toEqual([
      ['DELETE', '/api/content-types/podcast'],
      ['POST', '/api/content-types/video_guide/merge'],
      ['POST', '/api/tags/1/merge'],
    ]);
  });

  test('A merge made elsewhere leaves the list', async () => {
    const app = await showLibrary({
      content: { tags: [K8S, KUBE], items: [anItem({ tag_ids: [1] })] },
    });
    await openList(listOfTag(K8S));
    expect(manage(MANAGE_TAG)).toBeDefined();

    await app.syncs({ deletedTags: [1] });

    expect(app.pathname()).toBe('/list');
    expect(topTitle('library')).toBe('k8s');
    expect(barLabels()).toEqual(['Capturer', 'Filtrer']);
  });

  test('a list renamed, then merged elsewhere, keeps the last name it had', async () => {
    const app = await showLibrary({
      content: { contentTypes: [VIDEO, TUTO], items: [anItem({ content_type: 'video_guide' })] },
    });
    await openList(listOfType(VIDEO));
    await app.syncs({ contentTypes: [{ ...VIDEO, name: 'Vidéo pratique' }] });
    expect(topTitle('library')).toBe('Vidéo pratique');

    await app.syncs({ deletedContentTypes: ['video_guide'] });

    expect(topTitle('library')).toBe('Vidéo pratique');
    expect(manage(MANAGE_TYPE)).toBeUndefined();
  });

  test('a merge of the same number, but another kind, closes nothing', async () => {
    await showLibrary({
      content: { tags: [K8S, KUBE], items: [anItem({ tag_ids: [1] })] },
    });
    await openList(listOfTag(K8S));
    await choose('Fusionner dans…');

    await act(async () => announceMerged({ kind: 'category', id: '1', targetName: 'Maison' }));
    await cancel();

    expect(topTitle('library')).toBe('k8s');
  });

  test('while a write waits, the list of a tag says it and its gestures are disabled', async () => {
    const app = await showLibrary({
      content: { tags: [K8S, KUBE], items: [anItem({ tag_ids: [1] })] },
    });
    await openList(listOfTag(K8S));
    const held = app.writes.hold();
    app.writes.answer(held.answer);

    await choose('Renommer…');
    await answerPrompt('kube', 'Renommer');
    await settle(50);

    expect(inLibraryList().getByText(SENDING)).toBeVisible();
    expect(greyed(MANAGE_TAG)).toEqual(topMenu('library'));
    held.release(writeAnswers.problem(500));
    await settle();
    expect(inLibraryList().queryByText(SENDING)).toBeNull();
    expect(greyed(MANAGE_TAG)).toEqual([]);
  });

  test('its native bar is written again only when what it says changes', async () => {
    const app = await showLibrary({
      content: { contentTypes: [TUTO, VIDEO], items: [anItem({ content_type: 'tutorial' })] },
    });
    await openList(listOfType(TUTO));
    // Asked by each drawing of `ListBar`, which gives iOS its items.
    const written = jest.spyOn(largeTitle, 'useBarTitles');

    // Its number is on its row and its list, never in the bar.
    await app.syncs({
      contentTypes: [{ ...TUTO, item_count: 2 }],
      items: [anItem({ content_type: 'tutorial' })],
    });
    expect(listedTitles()).toHaveLength(2);
    expect(written).not.toHaveBeenCalled();

    await app.syncs({ contentTypes: [{ ...TUTO, has_template: false }] });
    expect(written).toHaveBeenCalled();
    expect(topMenu('library')).toContain('Fusionner dans…');
  });

  test('A list that names nothing to manage has no menu', async () => {
    const app = await showLibrary({
      content: { categories: [CUISINE], items: [anItem({ category_id: 3 })] },
    });
    for (const kind of ['all', 'toRead', 'inProgress'] as const) {
      await openList({ kind });
      expect(barLabels()).toEqual(['Capturer', 'Filtrer']);
    }

    await openList(pageOf(CUISINE));
    expect(manage()).toBeDefined();
    await app.syncs({ deletedCategories: [3] });

    expect(barLabels()).toEqual(['Capturer', 'Filtrer']);
    // Taken away by another iPhone, the page is not closed under the eye.
    expect(topTitle('library')).toBe('Cuisine');
  });
});
