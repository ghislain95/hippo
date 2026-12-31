// The long press and the VoiceOver actions of a row of the library (signs-and-gestures design D5, RG-137).
// On the app's real routes, a real copy and a real queue; every title is fictitious.
import { within } from 'expo-router/testing-library';

import { pressUndo, toastText } from '@/features/edition/__fixtures__/edition';
import { cancel } from '@/features/classification/__fixtures__/categoryCard';
import { following } from '@/features/classification/__fixtures__/followedItem';
import { anAnalysedItem, techArticleFiche } from '@/features/fiche/__fixtures__/fiche';
import { aCategory, anItem, type Item } from '@/features/offline/__fixtures__/builders';
import { faultyDb } from '@/features/offline/__fixtures__/faultyDb';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { queued, unanswered } from '@/features/today/__fixtures__/reading';
import { writeAnswers } from '@/testing/fakeWrites';
import { readingServer } from '@/testing/readingServer';
import {
  actionsOf,
  alertsShown,
  goBack,
  headerTitles,
  listedTitles,
  menuChildStylesOf,
  press,
  pressTab,
  renderApp,
  settle,
  shownBands,
  shownTab,
  topTitle,
  typeSearch,
} from '@/testing/renderApp';

import {
  activate,
  choose,
  greyedIn,
  labelOf,
  menuOf,
  ofTheWeek,
  rowOf,
  showList,
  shows,
} from './__fixtures__/rows';

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

const LEFT = { read_status: 'in_progress', read_progress: 0.45 } as const;

/** Answers the pins as `readingServer` answers the readings, on the same item. */
function answering(item: Item) {
  const server = readingServer(item);
  return {
    item: server.item,
    options: {
      ...server.options,
      writes: (writes: Parameters<typeof server.options.writes>[0]) => {
        writes.fallback = (seen) => {
          if (seen.method !== 'PATCH') {
            return server.answer(seen);
          }
          server.holds({ ...server.item(), ...(seen.body as Partial<Item>) });
          return writeAnswers.ok(server.item());
        };
      },
    },
  };
}

describe('A long press on a row gives the actions of its item', () => {
  test('The menu of a row names the current state', async () => {
    await showList({
      content: {
        items: [
          anItem({ title: 'Neuf' }),
          anItem({ title: 'Fini', read_status: 'read', read_progress: 1, is_pinned: true }),
          anItem({ title: 'Entamé', ...LEFT }),
        ],
      },
      ...unanswered,
    });

    expect(menuOf('Neuf')).toEqual([
      'Ouvrir',
      'Épingler',
      'Annoter',
      'Marquer comme lu',
      'Corriger…',
      'Supprimer',
    ]);
    expect(menuOf('Fini')).toEqual([
      'Ouvrir',
      'Ne plus épingler',
      'Annoter',
      'Marquer comme non lu',
      'Corriger…',
      'Supprimer',
    ]);
    expect(menuOf('Entamé')).toEqual([
      'Ouvrir',
      'Épingler',
      'Annoter',
      'Marquer comme non lu',
      'Ne plus reprendre',
      'Corriger…',
      'Supprimer',
    ]);
    // Alone to need the server, which does not answer.
    for (const title of ['Neuf', 'Fini', 'Entamé']) {
      expect(greyedIn(title)).toEqual(['Supprimer']);
    }
  });

  test('VoiceOver has the actions of a row', async () => {
    await showList({
      content: { items: [anItem({ title: 'Neuf' })] },
      writes: unanswered.writes,
    });

    expect(rowOf('Neuf').props.role).toBe('button');
    expect(within(rowOf('Neuf')).queryAllByRole('button')).toEqual([]);
    expect(labelOf('Neuf')).toBe('Neuf, À trier, Lien, example.com, 4 min, à lire');
    expect(actionsOf(rowOf('Neuf'))).toEqual([
      'Épingler',
      'Annoter',
      'Marquer comme lu',
      'Corriger…',
      'Supprimer',
    ]);
    await activate('Neuf', 'Épingler');

    expect(shows('Neuf', 'Épinglé')).toBe(true);
  });

  test('Ouvrir and a touch open the fiche in the same tab', async () => {
    const item = anAnalysedItem(techArticleFiche(), { title: 'Neuf' });
    const app = await showList({ content: { items: [item] } });

    for (const open of [() => choose('Neuf', 'Ouvrir'), () => press(rowOf('Neuf'))]) {
      await open();
      await settle();
      expect(app.pathname()).toBe(`/item/${item.id}`);
      expect(shownTab()).toBe('library');

      await goBack();
      expect(app.pathname()).toBe('/list');
      expect(topTitle('library')).toBe('Tous les éléments');
    }
  });

  test('An action of a row is said and undone', async () => {
    const server = answering(anItem({ title: 'Neuf' }));
    const app = await showList({ content: { items: [server.item()] }, ...server.options });

    await choose('Neuf', 'Marquer comme lu');
    expect(toastText()).toBe('Lu.');
    expect(shows('Neuf', 'Lu')).toBe(true);
    await pressUndo();
    await settle();
    expect(shows('Neuf', 'À lire')).toBe(true);

    await choose('Neuf', 'Épingler');
    expect(toastText()).toBe('Épinglé.');
    expect(shows('Neuf', 'Épinglé')).toBe(true);
    await pressUndo();
    app.engine.requestReplay();
    await settle();
    await settle();

    expect([shows('Neuf', 'À lire'), shows('Neuf', 'Épinglé')]).toEqual([true, false]);
    expect(await queued(app)).toEqual([]);
    expect(server.item()).toMatchObject({
      read_status: 'to_read',
      read_at: null,
      is_pinned: false,
    });
  });

  test('Annuler gives a row its place back', async () => {
    // Analysed: a place is only given back to the fiche it was measured on.
    const item = anAnalysedItem(techArticleFiche(), { title: 'Entamé', ...LEFT });
    await showList({ content: { items: [item] }, ...unanswered }, { kind: 'inProgress' });

    await choose('Entamé', 'Ne plus reprendre');
    expect(toastText()).toBe('Plus à reprendre.');
    expect(listedTitles()).toEqual([]);
    await pressUndo();
    await settle();

    expect(within(rowOf('Entamé')).getByText('45 %')).toBeVisible();
  });

  test('Annoter and Corriger open their sheets over the list', async () => {
    const [item] = ofTheWeek(1);
    const app = await showList(
      { content: { categories: [aCategory(3, 'Cuisine')], items: [item!] } },
      { kind: 'unsorted' },
    );

    for (const [action, path, title] of [
      ['Annoter', `/annotations/${item!.id}`, 'Annotations'],
      ['Corriger…', `/filing/${item!.id}`, 'Corriger'],
    ] as const) {
      await choose('Élément 1', action);
      expect(app.pathname()).toBe(path);
      expect(headerTitles()).toContain(title);
      await cancel();
      expect(app.pathname()).toBe('/list');
      expect(topTitle('library')).toBe('À trier');
      expect(toastText()).toBeNull();
    }

    expect(listedTitles()).toEqual(['Élément 1']);
    expect(await queued(app)).toEqual([]);
    expect(app.writes.requests).toEqual([]);
  });

  test('The rows of a search have the same menu', async () => {
    const item = anItem({ title: 'Pain au levain' });
    const app = await renderApp({ content: { items: [item] }, ...unanswered });
    await pressTab('library');
    await typeSearch('levain');
    await settle();

    await choose('Pain au levain', 'Épingler');

    expect(shows('Pain au levain', 'Épinglé')).toBe(true);
    // Still the results: the shelves have no row, and a list has bands.
    expect([app.pathname(), listedTitles(), shownBands()]).toEqual([
      '/library',
      ['Pain au levain'],
      [],
    ]);
    expect(await queued(app)).toEqual([
      { itemId: item.id, kind: 'pin', body: { is_pinned: true } },
    ]);
  });

  test('A failed or pending item offers no analysis', async () => {
    await showList({
      content: {
        items: [
          anItem({ title: 'Attend', status: 'queued', content_ok: null }),
          anItem({ title: 'Échoué', status: 'failed', content_ok: null }),
          anItem({ title: 'Analysé' }),
        ],
      },
    });

    for (const title of ['Attend', 'Échoué', 'Analysé']) {
      expect(menuOf(title)).toEqual([
        'Ouvrir',
        'Épingler',
        'Annoter',
        'Marquer comme lu',
        'Corriger…',
        'Supprimer',
      ]);
      expect(actionsOf(rowOf(title))).toEqual(menuOf(title)!.slice(1));
    }
  });

  test('A private item changed from its row sends only its write', async () => {
    const item = anItem({ title: 'Élément privé', is_private: true });
    const app = await showList({ content: { items: [item] }, ...following(item) });

    await choose('Élément privé', 'Épingler');
    app.engine.requestReplay();
    await settle();
    await settle();

    // Whatever it was asked for: nothing but the write, whose answer is the only one about it.
    expect(app.writes.requests.map(({ method, path, body }) => ({ method, path, body }))).toEqual([
      { method: 'PATCH', path: `/api/items/${item.id}`, body: { is_pinned: true } },
    ]);
    const { server } = app;
    const others = [
      ...server.requests,
      ...server.editions.requests,
      ...server.shopping.requests,
      ...server.follows.requests,
      ...server.gestures.requests,
      ...server.itemGestures.requests,
      ...app.news.requests,
      ...app.stats.requests,
      ...app.itemGestures.requests,
      ...app.health.requests,
    ].map((request) => JSON.stringify(request));
    // The syncs at least were seen: an empty record would prove nothing.
    expect(others.length).toBeGreaterThan(0);
    expect(others.filter((seen) => seen.includes(item.id) || seen.includes('privé'))).toEqual([]);
  });

  test('An action the iPhone cannot keep is said', async () => {
    await showList({
      content: { items: [anItem({ title: 'Neuf' })] },
      openQueue: async (db) => {
        const { db: faulty, faults } = faultyDb(db);
        faults.beforeWrite = () => {
          throw new Error('Injected failure');
        };
        return faulty;
      },
      ...unanswered,
    });
    const before = labelOf('Neuf');

    await choose('Neuf', 'Marquer comme lu');

    expect(alertsShown().map(({ title }) => title)).toEqual(['Enregistrement impossible']);
    expect(toastText()).toBeNull();
    expect(labelOf('Neuf')).toBe(before);
  });

  test('its row is given to the menu with one plain style', async () => {
    await showList({ content: { items: ofTheWeek(2) } });

    const styles = menuChildStylesOf('item-row');
    expect(styles.length).toBeGreaterThan(0);
    for (const style of styles) {
      expect(Object.getPrototypeOf(style)).toBe(Object.prototype);
      expect(style).toMatchObject({ flexDirection: 'row' });
    }
  });
});
