import { act, screen } from 'expo-router/testing-library';
import { router } from 'expo-router';

import { anItem } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import {
  headerTitles,
  inTab,
  press,
  pressTab,
  renderApp,
  settle,
  shownTab,
  tabTitles,
} from '@/testing/renderApp';

afterEach(tearDown);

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
    expect(tabTitles()).toEqual(["Aujourd'hui", 'Bibliothèque', 'Explorer']);
  });

  test('A tab keeps its place', async () => {
    const item = anItem({ title: 'Tarte tatin', user_note: 'Pour dimanche' });
    const app = await renderApp({ content: { items: [item] } });
    await pressTab('library');
    await press(inTab('library').getByRole('button', { name: /^Tarte tatin/ }));
    expect(app.pathname()).toBe(`/item/${item.id}`);
    expect(inTab('library').getByText('Pour dimanche')).toBeVisible();

    await pressTab('today');
    expect(shownTab()).toBe('today');
    expect(app.pathname()).toBe('/');
    await pressTab('explore');
    expect(shownTab()).toBe('explore');
    expect(app.pathname()).toBe('/explore');
    await pressTab('library');

    expect(shownTab()).toBe('library');
    expect(app.pathname()).toBe(`/item/${item.id}`);
    expect(inTab('library').getByText('Pour dimanche')).toBeVisible();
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

    const other = await renderApp({ content: {}, initialUrl: '/filter/unknown' });
    expect(other.pathname()).toBe('/library');
  });
});

describe('An unknown link is said in French', () => {
  test("An unknown link offers to go to Aujourd'hui", async () => {
    const app = await renderApp({ content: {}, initialUrl: '/nowhere/at/all' });
    expect(screen.getByText('Page introuvable.')).toBeVisible();

    await press(screen.getByRole('button', { name: "Aller à Aujourd'hui" }));

    expect(app.pathname()).toBe('/');
    expect(shownTab()).toBe('today');
    expect(screen.queryByText('Page introuvable.')).toBeNull();
    expect(tabTitles()).toEqual(["Aujourd'hui", 'Bibliothèque', 'Explorer']);
  });
});

describe('Réglages opens from every tab', () => {
  test('Réglages opens from a tab', async () => {
    const app = await renderApp({ content: {} });

    const paths = { today: '/', library: '/library', explore: '/explore' } as const;
    for (const tab of ['today', 'library', 'explore'] as const) {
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
    const app = await renderApp({ content: {} });

    const paths = { today: '/', library: '/library', explore: '/explore' } as const;
    for (const tab of ['today', 'library', 'explore'] as const) {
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
  });
});
