// « Déplacer vers… » (classification-actions), on the app's real routes.
import { screen } from 'expo-router/testing-library';
import { AccessibilityInfo } from 'react-native';

import { setFontScale, setPhone, SHOWN } from '@/features/library/__fixtures__/entries';
import { aCategory, lastPage } from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { writeAnswers } from '@/testing/fakeWrites';
import {
  alertsShown,
  chooseAction,
  headerTitles,
  inLibraryList,
  press,
  renderApp,
  settle,
  within,
} from '@/testing/renderApp';

import { row, sent, showShelves } from './__fixtures__/shelves';

afterEach(async () => {
  jest.restoreAllMocks();
  await setFontScale();
  await tearDown();
});

const ROOT = 'Tout en haut, sans parent';
const places = () => within(screen.getByTestId('places')).getAllByRole('button');
/** What VoiceOver reads of each place offered, in order. */
const offered = () => places().map((place) => String(place.props.accessibilityLabel));
const checked = () =>
  places()
    .filter((place) => place.props.accessibilityState.selected)
    .map((place) => place.props.accessibilityLabel);
const choose = async (label: string) => {
  await press(within(screen.getByTestId('places')).getByRole('button', { name: label }));
  await settle();
};
const announcements = () => {
  const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
  return () => announce.mock.calls.map(([text]) => text);
};
/** The categories shown on the shelves, as VoiceOver reads them, in order. */
const shelved = () =>
  inLibraryList()
    .getAllByTestId('category')
    .map((shown) => String(shown.props.accessibilityLabel).replace(/, \d+ éléments?$/, ''));

const CUISINE = aCategory(2, 'Cuisine');
const MAISON = aCategory(4, 'Maison');

describe.each(SHOWN)('A category is moved from a sheet of every place, %s', (_, scale) => {
  beforeEach(() => setPhone(402, scale));

  test('A category is moved by one touch', async () => {
    const said = announcements();
    const app = await showShelves({
      content: {
        categories: [
          CUISINE,
          aCategory(3, 'Desserts', { parent_id: 2 }),
          MAISON,
          aCategory(5, 'Ménage', { parent_id: 4 }),
        ],
      },
    });
    await press(row('Maison'));
    expect(shelved()).not.toContain('Ménage, dans Maison');
    const moved = { ...CUISINE, parent_id: 4 };
    const held = app.writes.hold();
    app.writes.answer(held.answer);
    app.server.answer(answers.page(lastPage({ categories: [moved] }, 'T3')));
    const syncsBefore = app.server.requests.length;

    await chooseAction(row('Cuisine'), 'Déplacer vers…');
    expect(app.pathname()).toBe('/move/2');
    expect(headerTitles()).toContain('Déplacer « Cuisine »');
    expect(offered()).toEqual([ROOT, 'Maison', 'Ménage, dans Maison']);
    expect(checked()).toEqual([ROOT]);
    await choose('Maison');
    expect(screen.getByLabelText('Envoi au serveur…')).toBeVisible();
    // A second touch while the first one waits.
    await choose('Ménage, dans Maison');
    expect(app.server.requests).toHaveLength(syncsBefore);
    held.release(writeAnswers.ok(moved));
    await settle();

    expect(sent(app)).toEqual([['PATCH', '/api/categories/2', { parent_id: 4 }]]);
    expect(alertsShown()).toEqual([]);
    expect(app.pathname()).toBe('/library');
    expect(said()).toContain('Cuisine est dans Maison');
    expect(app.server.requests).toHaveLength(syncsBefore + 1);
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
    const app = await showShelves({
      content: {
        categories: [
          MAISON,
          aCategory(5, 'Jardin', { parent_id: 4 }),
          aCategory(7, 'Potager', { parent_id: 5 }),
          plantes,
        ],
      },
    });
    await press(row('Jardin'));
    await press(row('Maison'));
    expect(shelved()).toEqual(['Maison', 'Plantes']);
    app.writes.answer(writeAnswers.ok({ ...plantes, parent_id: 7 }));
    app.server.answer(answers.page(lastPage({ categories: [{ ...plantes, parent_id: 7 }] }, 'T3')));

    await chooseAction(row('Plantes'), 'Déplacer vers…');
    await choose('Potager, dans Maison › Jardin');
    await settle();

    expect(shelved()).toEqual([
      'Maison',
      'Jardin, dans Maison',
      'Potager, dans Maison › Jardin',
      'Plantes, dans Maison › Jardin › Potager',
    ]);
  });

  test('A category is moved to the root', async () => {
    const said = announcements();
    const cuisine = { ...CUISINE, parent_id: 4 };
    const app = await showShelves({ content: { categories: [MAISON, cuisine] } });
    app.writes.answer(writeAnswers.ok(CUISINE));

    await chooseAction(row('Cuisine'), 'Déplacer vers…');
    await choose(ROOT);

    expect(sent(app)).toEqual([['PATCH', '/api/categories/2', { parent_id: null }]]);
    expect(said()).toContain('Cuisine est tout en haut');
  });

  test('The current place sends nothing', async () => {
    const app = await showShelves({
      content: { categories: [MAISON, { ...CUISINE, parent_id: 4 }] },
    });

    await chooseAction(row('Cuisine'), 'Déplacer vers…');
    expect(checked()).toEqual(['Maison']);
    await choose('Maison');

    expect(app.pathname()).toBe('/library');
    expect(app.writes.requests).toHaveLength(0);
  });

  test('A name taken at the new place is said', async () => {
    const app = await showShelves({
      content: {
        categories: [aCategory(1, 'Dev'), aCategory(6, 'Outils', { parent_id: 1 }), MAISON],
      },
    });
    app.writes.answer(writeAnswers.problem(409, 'urn:hippo:problem:name-taken'));

    await chooseAction(row('Outils'), 'Déplacer vers…');
    await choose('Maison');

    expect(alertsShown().map(({ title }) => title)).toEqual([
      '« Outils » existe déjà sous Maison. Pour réunir les deux, fusionne-les.',
    ]);
    expect(app.pathname()).toBe('/move/6');
    expect(offered()).toEqual([ROOT, 'Dev', 'Maison']);
  });

  test('A category gone meanwhile closes the sheet', async () => {
    const app = await showShelves({ content: { categories: [CUISINE, MAISON] } });
    app.writes.answer(writeAnswers.problem(404));

    await chooseAction(row('Cuisine'), 'Déplacer vers…');
    await choose('Maison');

    expect(alertsShown().map(({ title }) => title)).toEqual(["Cette catégorie n'existe plus."]);
    expect(app.pathname()).toBe('/library');
  });

  test('without network, the move is refused and the sheet stays', async () => {
    const app = await showShelves({ content: { categories: [CUISINE, MAISON] } });
    app.writes.answer(writeAnswers.noAnswer());

    await chooseAction(row('Cuisine'), 'Déplacer vers…');
    await choose('Maison');

    expect(alertsShown()).toMatchObject([
      {
        title: 'Pas de réseau',
        message: 'Ce changement se fait sur le serveur. Réessaie une fois connecté.',
      },
    ]);
    expect(app.pathname()).toBe('/move/2');
  });
});

describe('The link of a move', () => {
  test('of a category absent from the copy says it', async () => {
    await renderApp({ content: { categories: [CUISINE] }, initialUrl: '/move/40' });

    expect(screen.getByText("Cette catégorie n'existe plus.")).toBeVisible();
    expect(screen.queryByTestId('places')).toBeNull();
  });

  test('without a valid id opens the shelves', async () => {
    const app = await renderApp({ content: {}, initialUrl: '/move/abc' });

    // As `/merge/category/abc` (merge.test.tsx): the path, not the native bar, is checked.
    expect(app.pathname()).toBe('/library');
  });
});
