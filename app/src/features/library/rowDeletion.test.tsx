// « Supprimer » of a row of the library (delete-from-list, RG-79, RG-137). On the app's real routes, a
// real copy and a real queue; every title is fictitious.
import { screen, within } from 'expo-router/testing-library';

import { focused, toastText } from '@/features/edition/__fixtures__/edition';
import { anItem } from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { queued, unanswered } from '@/features/today/__fixtures__/reading';
import { writeAnswers } from '@/testing/fakeWrites';
import {
  actionsOf,
  alertsShown,
  goBack,
  listedTitles,
  pressAlertButton,
  pressTab,
  renderApp,
  scrollCommands,
  settle,
  shownBands,
  typeSearch,
  type App,
  type AppOptions,
} from '@/testing/renderApp';

import {
  activate,
  choose,
  greyedIn,
  labelOf,
  ofTheWeek,
  rowOf,
  showList,
} from './__fixtures__/rows';

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

const NO_ANSWER = 'Suppression impossible : serveur injoignable. Réessaie avec le réseau.';

const sent = (app: App) => app.writes.requests.map(({ method, path }) => `${method} ${path}`);
const undo = () => within(screen.getByTestId('toast')).queryByRole('button', { name: 'Annuler' });

async function confirmed(): Promise<void> {
  await pressAlertButton('Supprimer');
  await settle();
}

describe('A row deletes its item after a confirmation', () => {
  test('A confirmed deletion takes the row out', async () => {
    const items = ofTheWeek(3);
    const app = await showList({ content: { items } });
    // What is seen comes from the deletion alone, not from the sync asked after it.
    app.server.fallback = () => answers.noAnswer();
    app.writes.answer(writeAnswers.noContent());
    focused();
    scrollCommands();

    await activate('Élément 2', 'Supprimer');
    expect(alertsShown()).toEqual([
      expect.objectContaining({
        title: 'Supprimer cet élément ?',
        message: 'La fiche, le contenu extrait et les images sont supprimés pour de bon.',
      }),
    ]);
    expect(app.writes.requests).toEqual([]);
    await confirmed();

    expect(sent(app)).toEqual([`DELETE /api/items/${items[1]!.id}`]);
    expect(shownBands()).toEqual([
      { title: 'Cette semaine', count: 2, items: ['Élément 1', 'Élément 3'] },
    ]);
    expect(focused()).toEqual([labelOf('Élément 3')]);
    expect(toastText()).toBe('Supprimé.');
    expect(undo()).toBeNull();
    expect(scrollCommands()).toEqual([]);
  });

  test('A question given up keeps the row', async () => {
    const app = await showList({ content: { items: ofTheWeek(1) } });

    await choose('Élément 1', 'Supprimer');
    await pressAlertButton('Annuler');
    await settle();

    expect(app.writes.requests).toEqual([]);
    expect(toastText()).toBeNull();
    expect(listedTitles()).toEqual(['Élément 1']);
  });

  test('A row whose deletion has no answer stays', async () => {
    const items = ofTheWeek(1);
    const app = await showList({ content: { items } });
    app.writes.answer(writeAnswers.noAnswer());

    await choose('Élément 1', 'Supprimer');
    await confirmed();
    expect(alertsShown().at(-1)?.title).toBe(NO_ANSWER);
    await app.syncs({});

    expect(toastText()).toBeNull();
    expect(listedTitles()).toEqual(['Élément 1']);
    expect(sent(app)).toEqual([`DELETE /api/items/${items[0]!.id}`]);
    expect(await queued(app)).toEqual([]);
  });

  test('An item already deleted leaves the list', async () => {
    const app = await showList({ content: { items: ofTheWeek(1) } });
    app.writes.answer(writeAnswers.problem(404));

    await choose('Élément 1', 'Supprimer');
    await confirmed();

    expect(listedTitles()).toEqual([]);
    expect(toastText()).toBe('Supprimé.');
    expect(alertsShown()).toHaveLength(1);
  });

  test('The writes of a row deleted are dropped', async () => {
    const app = await showList({ content: { items: ofTheWeek(1) } });
    app.writes.networkOff = true;
    await choose('Élément 1', 'Épingler');
    expect(undo()).not.toBeNull();
    expect(await queued(app)).toHaveLength(1);
    app.writes.networkOff = false;
    app.writes.answer(writeAnswers.noContent());

    await choose('Élément 1', 'Supprimer');
    await confirmed();

    expect(await queued(app)).toEqual([]);
    expect(app.writes.requests.map(({ method }) => method)).toEqual(['DELETE']);
    expect(toastText()).toBe('Supprimé.');
    expect(undo()).toBeNull();
  });

  test('Offline a row cannot be deleted', async () => {
    const app = await showList({ content: { items: ofTheWeek(1) }, ...unanswered });

    expect(greyedIn('Élément 1')).toEqual(['Supprimer']);
    expect(actionsOf(rowOf('Élément 1')).at(-1)).toBe('Supprimer, Disponible avec le réseau');

    // The network back, it is offered without the list being left.
    await app.syncs({});
    expect(greyedIn('Élément 1')).toEqual([]);
    expect(actionsOf(rowOf('Élément 1')).at(-1)).toBe('Supprimer');
  });

  test('A deletion asked while another waits is said', async () => {
    const items = ofTheWeek(2);
    const app = await showList({ content: { items } });
    const held = app.writes.hold();
    app.writes.answer(held.answer);
    await choose('Élément 1', 'Supprimer');
    await confirmed();

    await choose('Élément 2', 'Supprimer');

    expect(alertsShown().map(({ title }) => title)).toEqual([
      'Supprimer cet élément ?',
      'Une autre action est en cours. Réessaie dans un instant.',
    ]);
    held.release(writeAnswers.noContent());
    await settle();
    expect(sent(app)).toEqual([`DELETE /api/items/${items[0]!.id}`]);
    expect(listedTitles()).toEqual(['Élément 2']);
  });

  test('the focus follows the row that leaves, whatever came while it waited', async () => {
    const items = ofTheWeek(3);
    const app = await showList({ content: { items } });
    app.server.fallback = () => answers.noAnswer();
    const held = app.writes.hold();
    app.writes.answer(held.answer);
    focused();

    // Its item changed by a sync under the question, then another deletion refused.
    await activate('Élément 2', 'Supprimer');
    await app.syncs({ items: [{ ...items[1]!, is_private: true }] });
    await confirmed();
    await activate('Élément 1', 'Supprimer');
    expect(focused()).toEqual([]);
    held.release(writeAnswers.noContent());
    await settle();

    expect(listedTitles()).toEqual(['Élément 1', 'Élément 3']);
    expect(focused()).toEqual([labelOf('Élément 3')]);
  });

  test('the list left meanwhile, the item is deleted and it is said', async () => {
    const items = ofTheWeek(2);
    const app = await showList({ content: { items } });
    const held = app.writes.hold();
    app.writes.answer(held.answer);
    await choose('Élément 1', 'Supprimer');
    await confirmed();

    await goBack();
    held.release(writeAnswers.noContent());
    await settle();

    expect(app.pathname()).toBe('/library');
    expect(sent(app)).toEqual([`DELETE /api/items/${items[0]!.id}`]);
    expect(toastText()).toBe('Supprimé.');
    expect(alertsShown()).toHaveLength(1);
  });

  test('A row deleted from a search leaves its results', async () => {
    const options: AppOptions = {
      content: {
        items: [anItem({ title: 'Pain au levain' }), anItem({ title: 'Levain de seigle' })],
      },
    };
    const app = await renderApp(options);
    await pressTab('library');
    await typeSearch('levain');
    await settle();
    app.writes.answer(writeAnswers.noContent());

    await choose('Pain au levain', 'Supprimer');
    await confirmed();

    expect([app.pathname(), listedTitles()]).toEqual(['/library', ['Levain de seigle']]);
  });
});
