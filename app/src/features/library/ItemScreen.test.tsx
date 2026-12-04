import { act, screen } from 'expo-router/testing-library';
import { router } from 'expo-router';
import { Linking } from 'react-native';

import {
  aCategory,
  aContentType,
  anItem,
  type Item,
} from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { getItem } from '@/features/offline/queries';
import { captureConsole } from '@/testing/captureConsole';
import {
  inTab,
  listedTitles,
  press,
  pressTab,
  renderApp,
  settle,
  typeSearch,
  within,
  type App,
} from '@/testing/renderApp';

import { NOTE_LIMIT } from './ItemScreen';

/** Two presses in a row, before the app has drawn anything, as a finger does. */
const pressEvent = { stopPropagation: () => undefined, nativeEvent: {} };

const GONE = "Cet élément n'est plus dans ta bibliothèque.";

beforeEach(() => {
  // React Native's jest setup replaces Linking by functions that keep their calls between tests.
  jest.mocked(Linking.openURL).mockReset();
});

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

/** Opens an item from its card in the library. */
async function openItem(item: Item, content: Parameters<App['syncs']>[0] = {}): Promise<App> {
  const app = await renderApp({ content: { ...content, items: [item] } });
  await pressTab('library');
  await press(inTab('library').getByRole('button', { name: new RegExp(`^${item.title}`) }));
  return app;
}

const original = () => screen.queryByRole('button', { name: "Ouvrir l'original" });

describe('An item opens on what is known of it', () => {
  test('An item opens from its card and writes nothing', async () => {
    const item = anItem({
      title: 'Spring Boot 4',
      site_name: 'spring.io',
      category_id: 2,
      content_type: 'tech_article',
      reading_minutes: 8,
      user_note: 'À comparer avec notre version.',
    });
    const app = await openItem(item, {
      categories: [aCategory(1, 'Dev'), aCategory(2, 'Java & Spring', { parent_id: 1 })],
      contentTypes: [aContentType('tech_article', 'Article technique')],
    });
    const itemScreen = within(screen.getByTestId('item-screen'));

    expect(app.pathname()).toBe(`/item/${item.id}`);
    expect(itemScreen.getByRole('header', { name: 'Spring Boot 4' })).toBeVisible();
    expect(itemScreen.getByText('Note de capture')).toBeVisible();
    expect(itemScreen.getByText('À comparer avec notre version.')).toBeVisible();
    expect(itemScreen.getByText('La fiche arrive avec la prochaine version.')).toBeVisible();
    expect(itemScreen.getByText('Dev › Java & Spring')).toBeVisible();
    expect(itemScreen.getByText('spring.io · Article technique · 8 min')).toBeVisible();
    expect(app.server.requests.map((request) => request.path)).toEqual(['/api/sync', '/api/sync']);
    expect(app.health.requests).toEqual([]);
    expect((await getItem(app.db, item.id))?.read_status).toBe('to_read');
  });

  test('a double press opens an item once, and two items open one after the other', async () => {
    const [first, second] = [anItem({ title: 'Tarte' }), anItem({ title: 'Soupe' })];
    const app = await renderApp({ content: { items: [first, second] } });
    const goBack = async () => {
      await act(async () => router.back());
      await settle(50);
    };
    for (const tab of ['library', 'today'] as const) {
      const list = tab === 'library' ? '/library' : '/';
      await pressTab(tab);
      for (const item of [first, second]) {
        const card = inTab(tab).getByRole('button', { name: new RegExp(`^${item.title}`) });
        await act(async () => {
          card.props.onClick(pressEvent);
          card.props.onClick(pressEvent);
        });
        await settle(50);
        expect(app.pathname()).toBe(`/item/${item.id}`);
        await goBack();
        expect(app.pathname()).toBe(list);
      }
    }
  });

  test('a double press on a filter opens its sheet once', async () => {
    const app = await renderApp({ content: {} });
    await pressTab('library');
    const chip = inTab('library').getByRole('button', { name: 'Tags' });

    await act(async () => {
      chip.props.onClick(pressEvent);
      chip.props.onClick(pressEvent);
    });
    await settle(50);
    expect(app.pathname()).toBe('/filter/tags');
    await press(screen.getByRole('button', { name: 'OK' }));

    expect(app.pathname()).toBe('/library');
  });

  test('A note shows its text', async () => {
    await openItem(
      anItem({
        title: 'Idée',
        kind: 'note',
        url: null,
        site_name: null,
        user_note: 'Exporter en Markdown chaque semaine.',
      }),
    );

    expect(screen.getByText('Exporter en Markdown chaque semaine.')).toBeVisible();
    expect(screen.queryByText('Note de capture')).toBeNull();
    expect(original()).toBeNull();
  });

  test('a long note is cut, never in the middle of a character, and says so', async () => {
    const note = `${'a'.repeat(NOTE_LIMIT - 1)}👩 et la suite`;
    await openItem(anItem({ title: 'Idée', kind: 'note', url: null, user_note: note }));

    expect(screen.getByText('a'.repeat(NOTE_LIMIT - 1))).toBeVisible();
    expect(screen.getByText("Texte coupé, la fiche l'affichera en entier.")).toBeVisible();
  });

  test('An item removed while open says so', async () => {
    const item = anItem({ title: 'Tarte tatin', user_note: 'Pour dimanche' });
    const app = await openItem(item);
    expect(screen.getByText('Pour dimanche')).toBeVisible();

    await app.syncs({ deletedItems: [item.id] });

    expect(screen.getByText(GONE)).toBeVisible();
    expect(screen.queryByText('Pour dimanche')).toBeNull();
  });

  test('An unknown item says so', async () => {
    await renderApp({ content: {}, initialUrl: '/item/01JB8Z6Q4M1X2Y3Z4A99999999' });

    expect(screen.getByText(GONE)).toBeVisible();
  });

  test('an item is not said removed before anything was copied', async () => {
    await renderApp({
      initialUrl: '/item/01JB8Z6Q4M1X2Y3Z4A99999999',
      server: (server) => server.answer(answers.never()),
    });

    expect(screen.queryByText(GONE)).toBeNull();
    expect(screen.getAllByText('Première synchronisation').length).toBeGreaterThan(0);
  });
});

describe('The original opens outside the app', () => {
  test('The original opens in the browser', async () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await openItem(anItem({ title: 'Tarte', url: 'https://example.com/a' }));

    await press(screen.getByRole('button', { name: "Ouvrir l'original" }));

    expect(openURL.mock.calls).toEqual([['https://example.com/a']]);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  test('Another scheme is never opened', async () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);

    for (const url of [null, 'javascript:alert(1)', 'file:///etc/hosts']) {
      await openItem(anItem({ title: 'Tarte', url, user_note: 'Ouvert' }));
      expect(screen.getByText('Ouvert')).toBeVisible();
      expect(original()).toBeNull();
    }
    expect(openURL).not.toHaveBeenCalled();
  });

  test('An original that does not open is said', async () => {
    jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('Cannot open'));
    await openItem(anItem({ title: 'Tarte', url: 'https://example.com/a' }));

    await press(screen.getByRole('button', { name: "Ouvrir l'original" }));

    expect(screen.getByText("Impossible d'ouvrir l'original.")).toBeVisible();
  });
});

describe('The screens log nothing', () => {
  test('Screens log no content', async () => {
    const printed = captureConsole();
    const url = 'https://marker.example.com/a';
    jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error(`Unable to open URL: ${url}`));
    await renderApp({ content: { items: [anItem({ title: 'Tarte tatin', url })] } });
    await pressTab('library');

    await typeSearch('tatin');
    await settle(50);
    expect(listedTitles()).toEqual(['Tarte tatin']);
    await press(inTab('library').getByRole('button', { name: /^Tarte tatin/ }));
    await press(screen.getByRole('button', { name: "Ouvrir l'original" }));
    expect(screen.getByText("Impossible d'ouvrir l'original.")).toBeVisible();

    expect(printed()).not.toMatch(/tatin/i);
    expect(printed()).not.toContain('marker.example.com');
  });
});
