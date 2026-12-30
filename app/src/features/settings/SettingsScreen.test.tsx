import { act, screen } from 'expo-router/testing-library';
import { Dimensions } from 'react-native';

import { anItem, lastPage, type Item } from '@/features/offline/__fixtures__/builders';
import { answers, TEST_TOKEN, type Answer } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { statsAnswers } from '@/testing/fakeStats';
import { symbolsOf } from '@/ui/__fixtures__/state';
import {
  goBack,
  inTab,
  inTop,
  press,
  pressTab,
  renderApp,
  settle,
  shownTab,
  styleOf,
  tabSets,
  textOf,
  topTitle,
  within,
  type App,
  type AppOptions,
} from '@/testing/renderApp';

jest.mock('expo-constants', () => ({ expoConfig: { version: '0.1.0' } }));

afterEach(tearDown);

async function showSettings(
  options: AppOptions = { content: {} },
  health: App['health']['answer'] = 200,
): Promise<App> {
  const app = await renderApp(options);
  app.health.answer = health;
  await press(inTab('today').getByRole('button', { name: 'Réglages' }));
  await settle(100);
  return app;
}

describe('Every call of the app carries the build-time token', () => {
  test('Health check sent to the configured server', async () => {
    const app = await showSettings();

    expect(app.health.requests).toEqual([
      {
        url: 'http://hippo.test/healthz',
        authorization: `Bearer ${TEST_TOKEN}`,
        aborted: false,
      },
    ]);
  });
});

describe('Réglages shows the state of the server and of the copy', () => {
  test('Server reachable', async () => {
    await showSettings();

    expect(screen.getByText('Serveur joignable')).toBeVisible();
    expect(screen.queryByText('Serveur injoignable')).toBeNull();
  });

  test('Server unreachable', async () => {
    await showSettings({ content: {} }, 503);

    expect(screen.getByRole('alert')).toHaveTextContent('Serveur injoignable');
    expect(screen.getByText('Serveur injoignable')).toBeVisible();
    expect(screen.queryByText('Serveur joignable')).toBeNull();
  });

  test('A server that does not answer is unreachable', async () => {
    const app = await showSettings({ content: {} }, 'never');
    await settle(9_800);
    expect(screen.getByText('Vérification du serveur…')).toBeVisible();

    await settle(200);

    expect(app.health.requests[0]?.aborted).toBe(true);
    expect(screen.getByRole('alert')).toHaveTextContent('Serveur injoignable');
  });

  test('the server is asked again at each opening', async () => {
    const app = await showSettings();
    await press(screen.getByRole('button', { name: 'OK' }));
    app.health.answer = 503;

    await press(inTab('today').getByRole('button', { name: 'Réglages' }));
    await settle(100);

    expect(app.health.requests).toHaveLength(2);
    expect(screen.getByText('Serveur injoignable')).toBeVisible();
  });

  test('Réglages tells what the copy holds', async () => {
    const items: Item[] = Array.from({ length: 142 }, () => anItem());
    await showSettings({
      content: { items },
      syncedAt: '2026-12-03T09:58:00+01:00',
      now: '2026-12-03T10:00:00+01:00',
      server: (server) => server.answer(answers.noAnswer()),
    });

    expect(screen.getByText('il y a 2 min')).toBeVisible();
    expect(screen.getByText('142')).toBeVisible();
    expect(screen.getByText('0.1.0')).toBeVisible();
  });

  test('a copy never synced has no last sync', async () => {
    await showSettings({ server: (server) => server.answer(answers.noAnswer()) });

    expect(screen.getByText('Jamais')).toBeVisible();
    expect(screen.getByText('0')).toBeVisible();
  });

  test('The wheel of a sync takes the place of the icon', async () => {
    const app = await showSettings();
    const held = app.server.hold();
    app.server.answer(held.answer);
    const button = () => screen.getByRole('button', { name: 'Synchroniser maintenant' });
    const wheel = () => within(button()).queryByTestId('action-wheel');
    const width = () => styleOf(within(button()).getByTestId('action-icon')).width;
    const seen = () => styleOf(within(button()).getByTestId('action-symbol')).opacity;
    expect(symbolsOf(button())).toEqual(['arrow.triangle.2.circlepath']);
    expect([seen(), wheel()]).toEqual([1, null]);
    const place = width();
    expect(place).toEqual(expect.any(Number));

    await press(button());
    // It fades out under the wheel.
    expect(seen()).toBe(0);
    expect(wheel()).toBeOnTheScreen();
    expect(width()).toBe(place);

    await act(async () => held.release(answers.page(lastPage({}, 'T3'))));
    await settle();
    expect([seen(), wheel()]).toEqual([1, null]);
    expect(width()).toBe(place);
  });

  test('Réglages asks for a sync', async () => {
    const app = await showSettings();
    const button = () => screen.getByRole('button', { name: 'Synchroniser maintenant' });
    const sent = app.server.requests.length;
    const held = app.server.hold();
    app.server.answer(held.answer);
    expect(button()).toBeEnabled();

    await press(button());
    expect(button()).toBeDisabled();
    await press(button());
    expect(app.server.requests).toHaveLength(sent + 1);

    const last: Answer = answers.page(lastPage({ items: [anItem()] }, 'T3'));
    await act(async () => held.release(last));
    await settle();

    expect(button()).toBeEnabled();
    expect(app.server.requests).toHaveLength(sent + 1);
    expect(screen.getByText('1')).toBeVisible();
  });
});

describe('Réglages shows its sections in order', () => {
  test('Sections are shown in order', async () => {
    await showSettings();

    const titles = within(screen.getByTestId('settings-screen')).getAllByRole('header').map(textOf);
    expect(titles).toEqual([
      'Serveur',
      'Analyse',
      'Ta veille',
      "Gestes de l'édition",
      'Gestes de «\u00a0À lire\u00a0»',
      'Notification du matin',
      'Échecs',
      'Apparence',
      'Export',
      'Application',
    ]);
  });
});

describe('Réglages leads to the page of the watch', () => {
  test('Réglages opens the page of the watch', async () => {
    const app = await renderApp({ content: {} });
    await pressTab('library');
    await press(inTab('library').getByRole('button', { name: 'Réglages' }));
    await settle(100);

    await press(screen.getByRole('button', { name: 'Thèmes et sources' }));
    await settle();

    expect(screen.queryByTestId('settings-screen')).toBeNull();
    expect(tabSets()).toBe(1);
    expect(shownTab()).toBe('today');
    expect(app.pathname()).toBe('/news');
    expect(topTitle('today')).toBe('Ta veille');
    await goBack();
    expect(app.pathname()).toBe('/');
    expect(topTitle('today')).toBe("Aujourd'hui");
  });

  test.each(['/news', '/news/general'])(
    'opened above %s, it comes back to the page',
    async (url) => {
      const app = await renderApp({ content: {}, initialUrl: '/news' });
      if (url === '/news/general') {
        await press(inTop('today').getByRole('button', { name: /^Actualité générale/ }));
      }
      await press(inTop('today').getByRole('button', { name: 'Réglages' }));
      await settle(100);

      await press(screen.getByRole('button', { name: 'Thèmes et sources' }));
      await settle();

      expect(app.pathname()).toBe('/news');
      await goBack();
      expect(app.pathname()).toBe('/');
    },
  );
});

describe('The text size follows iOS', () => {
  test('Réglages says the text size follows iOS', async () => {
    await showSettings();

    expect(screen.getByText('Taille du texte')).toBeVisible();
    expect(screen.getByText("Suit le réglage d'iOS")).toBeVisible();
    const settings = within(screen.getByTestId('settings-screen'));
    const controls = [
      ...settings.queryAllByRole('button'),
      ...settings.queryAllByRole('adjustable'),
    ].map((control) => `${String(control.props.accessibilityLabel ?? '')} ${textOf(control)}`);
    expect(controls).not.toContainEqual(expect.stringMatching(/taille|texte/i));
  });
});

describe('The theme choice is never cut', () => {
  const window = Dimensions.get('window');
  const setFontScale = (fontScale: number) =>
    act(async () => Dimensions.set({ window: { ...window, fontScale } }));

  afterEach(() => setFontScale(window.fontScale));

  test('the choices stack as soon as a label takes two lines', async () => {
    await showSettings();
    // « Très grand » of iOS: a standard size, side by side until a label wraps.
    await setFontScale(1.235);
    const segment = () => screen.getByTestId('choice-segment');
    expect(segment()).toHaveStyle({ flexDirection: 'row' });
    expect(segment().props).toEqual(
      expect.objectContaining({ accessibilityRole: 'tablist', accessibilityLabel: 'Apparence' }),
    );
    expect(within(segment()).getAllByRole('tab')).toHaveLength(3);

    await act(async () => {
      screen.getByText('Automatique').props.onTextLayout({ nativeEvent: { lines: [{}, {}] } });
    });

    expect(segment()).toHaveStyle({ flexDirection: 'column' });
    expect(screen.getByRole('tab', { name: 'Automatique' })).toHaveStyle({ minHeight: 44 });

    // Another text size tries side by side again.
    await setFontScale(1);
    expect(segment()).toHaveStyle({ flexDirection: 'row' });
  });
});

describe('Réglages reads well with VoiceOver', () => {
  test('Synchroniser maintenant says it is busy while it runs', async () => {
    const app = await showSettings();
    const held = app.server.hold();
    app.server.answer(held.answer);
    const button = () => screen.getByRole('button', { name: 'Synchroniser maintenant' });

    await press(button());

    expect(button().props.accessibilityState).toEqual({ disabled: true, busy: true });
    expect(within(button()).getByTestId('action-wheel')).toBeOnTheScreen();
    await act(async () => held.release(answers.page(lastPage({}, 'T3'))));
    await settle();
    expect(button().props.accessibilityState).toEqual({ disabled: false, busy: false });
    expect(within(button()).queryByTestId('action-wheel')).toBeNull();
  });

  test('a value still awaited is read « en attente »', async () => {
    await renderApp({ content: {}, stats: statsAnswers.never() });
    await press(inTab('today').getByRole('button', { name: 'Réglages' }));
    await settle(100);

    const settings = within(screen.getByTestId('settings-screen'));
    expect(settings.getByLabelText('File de la nuit : en attente')).toBeVisible();
    expect(settings.getByLabelText('Coût du mois : en attente')).toBeVisible();
    expect(settings.getAllByText('–').length).toBeGreaterThan(0);
  });
});
