import { act, screen, within } from 'expo-router/testing-library';
import { router } from 'expo-router';
import * as ReactNative from 'react-native';

import { aCategory, anItem } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import {
  headerTitles,
  inLibraryList,
  inTab,
  inTop,
  press,
  pressTab,
  renderApp,
  settle,
  shownTab,
  tabTitles,
  topBarItems,
  topTitle,
} from '@/testing/renderApp';
import { iconOf, readOf, stateIn } from '@/ui/__fixtures__/state';
import tokens from '@/ui/theme/tokens.json';

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

async function goBack() {
  expect(router.canGoBack()).toBe(true);
  await act(async () => router.back());
  await settle(50);
}

describe("The app opens on Aujourd'hui, with its tabs at the bottom", () => {
  test("The app opens on Aujourd'hui", async () => {
    const app = await renderApp({ content: {} });

    expect(shownTab()).toBe('today');
    expect(app.pathname()).toBe('/');
    expect(inTab('today').getByText('Jeudi 3 décembre')).toBeVisible();
    expect(tabTitles()).toEqual(["Aujourd'hui", 'Bibliothèque']);
  });

  test('A tab keeps its place', async () => {
    const item = anItem({ title: 'Tarte tatin', user_note: 'Pour dimanche' });
    const app = await renderApp({
      content: { categories: [aCategory(3, 'Cuisine')], items: [{ ...item, category_id: 3 }] },
    });
    await pressTab('library');
    await press(inLibraryList().getByRole('button', { name: /^Cuisine, / }));
    await press(inLibraryList().getByRole('button', { name: /^Tarte tatin/ }));
    expect(app.pathname()).toBe(`/item/${item.id}`);
    expect(inTop('library').getByText('Pour dimanche')).toBeVisible();

    await pressTab('today');
    expect(shownTab()).toBe('today');
    expect(app.pathname()).toBe('/');
    await pressTab('library');

    expect(shownTab()).toBe('library');
    expect(app.pathname()).toBe(`/item/${item.id}`);
    expect(inTop('library').getByText('Pour dimanche')).toBeVisible();
    await goBack();
    expect(topTitle('library')).toBe('Cuisine');
    await goBack();
    expect(app.pathname()).toBe('/library');
    expect(inTop('library').getByText('Catégories')).toBeVisible();
  });

  test('An item link opened from a cold start can go back', async () => {
    const item = anItem({ title: 'Tarte tatin', user_note: 'Pour dimanche' });
    const app = await renderApp({
      content: { items: [item] },
      initialUrl: `/item/${item.id}`,
    });
    expect(app.pathname()).toBe(`/item/${item.id}`);
    expect(screen.getByText('Pour dimanche')).toBeVisible();

    await goBack();

    expect(shownTab()).toBe('today');
    expect(app.pathname()).toBe('/');
    expect(inTab('today').getByText('Jeudi 3 décembre')).toBeVisible();
    expect(screen.queryByText('Pour dimanche')).toBeNull();
  });

  test('a library link opens the library, and an unknown filter sheet too', async () => {
    const app = await renderApp({ content: {}, initialUrl: '/library' });
    expect(shownTab()).toBe('library');
    expect(app.pathname()).toBe('/library');

    const other = await renderApp({ content: {}, initialUrl: '/filter?of=unknown' });
    expect(other.pathname()).toBe('/library');
  });
});

describe('An unknown link is said in French', () => {
  test("An unknown link offers to go to Aujourd'hui", async () => {
    const app = await renderApp({ content: {}, initialUrl: '/nowhere/at/all' });
    const state = stateIn(within(screen.getByTestId('not-found-screen')));
    expect(iconOf(state)).toBe('questionmark.circle');
    expect(readOf(state)).toEqual([
      ['header', 'Page introuvable'],
      ['text', 'Ce lien ne mène à aucune page de Hippo.'],
      ['button', "Aller à Aujourd'hui"],
    ]);

    await press(screen.getByRole('button', { name: "Aller à Aujourd'hui" }));

    expect(app.pathname()).toBe('/');
    expect(shownTab()).toBe('today');
    expect(screen.queryByText('Page introuvable')).toBeNull();
    expect(tabTitles()).toEqual(["Aujourd'hui", 'Bibliothèque']);
  });
});

describe('Réglages opens from every tab', () => {
  test('Réglages opens from a tab', async () => {
    const app = await renderApp({ content: {} });

    const paths = { today: '/', library: '/library' } as const;
    for (const tab of ['today', 'library'] as const) {
      await pressTab(tab);
      await press(inTab(tab).getByRole('button', { name: 'Réglages' }));
      expect(app.pathname()).toBe('/settings');
      expect(screen.getByText('Synchroniser maintenant')).toBeVisible();

      await press(screen.getByRole('button', { name: 'OK' }));
      expect(app.pathname()).toBe(paths[tab]);
      expect(screen.queryByText('Synchroniser maintenant')).toBeNull();
      expect(shownTab()).toBe(tab);
    }
  });

  test('The capture opens from a tab', async () => {
    const app = await renderApp({ content: { items: [anItem()] } });

    const paths = { today: '/', library: '/library' } as const;
    for (const tab of ['today', 'library'] as const) {
      await pressTab(tab);
      const buttons = inTab(tab)
        .getAllByRole('button', { name: /^(Capturer|Réglages)$/ })
        .map((button) => button.props.accessibilityLabel);
      expect(buttons).toEqual(['Capturer', 'Réglages']);

      await press(inTab(tab).getByRole('button', { name: 'Capturer' }));
      expect(app.pathname()).toBe('/capture');
      expect(headerTitles()).toContain('Capturer');
      expect(screen.getByRole('tab', { name: 'Lien' })).toBeVisible();

      await press(screen.getByRole('button', { name: 'Annuler' }));
      expect(app.pathname()).toBe(paths[tab]);
      expect(shownTab()).toBe(tab);
    }

    await press(inLibraryList().getByRole('button', { name: /^Tous les éléments, / }));
    await press(inTop('library').getByRole('button', { name: 'Capturer' }));
    expect(app.pathname()).toBe('/capture');
    await press(screen.getByRole('button', { name: 'Annuler' }));
    expect(app.pathname()).toBe('/list');
  });
});

// iOS scrolls a list to its top when the bar is touched, except on the bar's own native items.
describe('The buttons of a bar over a list are native items', () => {
  const nativeItem = (
    accessibilityLabel: string,
    sfSymbolName: string,
    scheme: 'light' | 'dark' = 'light',
  ) =>
    expect.objectContaining({
      type: 'button',
      accessibilityLabel,
      sfSymbolName,
      tintColor: ReactNative.processColor(tokens.colors[scheme].text),
      // One glass capsule for both.
      sharesBackground: true,
    });
  const CAPTURE = nativeItem('Capturer', 'plus');

  test('on the first screen of each tab, then on a list', async () => {
    await renderApp({ content: { items: [anItem()] } });

    for (const tab of ['today', 'library'] as const) {
      expect(topBarItems(tab)).toEqual([CAPTURE, nativeItem('Réglages', 'gearshape')]);
    }

    await pressTab('library');
    await press(inLibraryList().getByRole('button', { name: /^Tous les éléments, / }));
    expect(topBarItems('library')).toEqual([
      CAPTURE,
      nativeItem('Filtrer', 'line.3.horizontal.decrease'),
    ]);
  });

  test('in the dark theme, in its colour', async () => {
    jest.spyOn(ReactNative, 'useColorScheme').mockReturnValue('dark');
    await renderApp({ content: { items: [anItem()] } });

    expect(topBarItems('today')).toEqual([
      nativeItem('Capturer', 'plus', 'dark'),
      nativeItem('Réglages', 'gearshape', 'dark'),
    ]);
  });

  test('a fiche and the review keep their own buttons', async () => {
    const item = anItem({ title: 'Tarte tatin' });
    await renderApp({ content: { items: [item] }, initialUrl: `/item/${item.id}` });
    expect(topBarItems('today')).toEqual([]);

    await renderApp({ content: {}, initialUrl: '/review' });
    expect(topBarItems('today')).toEqual([]);
  });
});
