import { act, screen } from 'expo-router/testing-library';
import { AccessibilityInfo, Dimensions, StyleSheet } from 'react-native';

import { anItem, lastPage, type Item } from '@/features/offline/__fixtures__/builders';
import { answers, TEST_TOKEN, type Answer } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { statsAnswers } from '@/testing/fakeStats';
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
import { contrast } from '@/ui/colour';

import { symbolsOf, waitIn } from './__fixtures__/settings';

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

/** The surface that says what the copy is worth. */
const log = () => within(screen.getByTestId('log-card'));
const button = () => screen.getByRole('button', { name: 'Synchroniser maintenant' });

const server = () => screen.getByRole('button', { name: /^Le serveur/ });
async function unfoldServer(): Promise<void> {
  await press(server());
  await settle();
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

    expect(server()).toHaveAccessibleName('Le serveur : Joignable');
    expect(within(server()).getByText('Joignable')).toBeVisible();
    expect(server()).toBeCollapsed();
    expect(screen.queryByText('Serveur joignable')).toBeNull();

    await unfoldServer();
    expect(server()).toBeExpanded();
    expect(screen.getByText('Serveur joignable')).toBeVisible();
    expect(screen.queryByText('Serveur injoignable')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  test('Server unreachable', async () => {
    await showSettings({ content: {} }, 503);

    expect(server()).toBeCollapsed();
    expect(screen.getByRole('alert')).toHaveTextContent('Injoignable');
    expect(screen.getByText('Injoignable')).toBeVisible();
    expect(server()).toHaveAccessibleName('Le serveur : Injoignable');
    // On iOS the role of an alert says nothing by itself.
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith('Serveur injoignable');

    await unfoldServer();
    expect(screen.getByText('Serveur injoignable')).toBeVisible();
    expect(screen.queryByText('Serveur joignable')).toBeNull();
  });

  test('A server that does not answer is unreachable', async () => {
    const app = await showSettings({ content: {} }, 'never');
    await unfoldServer();
    await settle(9_400);
    expect(screen.getByText('Vérification du serveur…')).toBeVisible();
    expect(server()).toHaveAccessibleName('Le serveur : en attente');

    await settle(200);

    expect(app.health.requests).toHaveLength(1);
    expect(app.health.requests[0]?.aborted).toBe(true);
    expect(within(server()).getByRole('alert')).toHaveTextContent('Injoignable');
  });

  test('the server is asked again at each opening', async () => {
    const app = await showSettings();
    await press(screen.getByRole('button', { name: 'OK' }));
    app.health.answer = 503;

    await press(inTab('today').getByRole('button', { name: 'Réglages' }));
    await settle(100);

    expect(app.health.requests).toHaveLength(2);
    // Folded again too, whatever it was.
    expect(server()).toBeCollapsed();
    expect(screen.getByText('Injoignable')).toBeVisible();
  });

  test('Réglages tells what the copy holds', async () => {
    const items: Item[] = Array.from({ length: 142 }, () => anItem());
    await showSettings({ content: { items } });
    // A minute at a time, as the date is told anew.
    await settle(60_000);
    await settle(60_000);

    expect(log().getByText('Tout est à jour')).toBeVisible();
    expect(log().getByText("142 éléments sur l'iPhone, il y a 2 min")).toBeVisible();
    // Read as one.
    expect(
      log().getByLabelText("Tout est à jour. 142 éléments sur l'iPhone, il y a 2 min"),
    ).toBeVisible();
    expect(screen.getByText('0.1.0')).toBeVisible();

    await unfoldServer();
    expect(screen.getByLabelText('Dernière synchro : il y a 2 min')).toBeVisible();
    expect(screen.getByLabelText("Éléments sur l'iPhone : 142")).toBeVisible();
  });

  test('What is wrong with the copy is said first', async () => {
    const items: Item[] = Array.from({ length: 142 }, () => anItem());
    await showSettings({
      content: { items },
      syncedAt: '2026-12-03T09:58:00+01:00',
      now: '2026-12-03T10:00:00+01:00',
      server: (server) => server.answer(answers.noAnswer()),
    });

    expect(log().getByText('Hors ligne')).toBeVisible();
    expect(log().getByText("142 éléments sur l'iPhone, il y a 2 min")).toBeVisible();
    expect(screen.queryByText('Tout est à jour')).toBeNull();
  });

  test.each(['light', 'dark'] as const)(
    'it is on the same deep water in the %s theme, where its words and its button read at 4.5:1',
    async (themeChoice) => {
      await showSettings({ content: {}, themeChoice });

      const water = String(styleOf(screen.getByTestId('log-card')).backgroundColor);
      expect(water).toBe('#2F6F6D');
      for (const text of ['Tout est à jour', "0 élément sur l'iPhone, à l'instant"]) {
        const colour = String(styleOf(log().getByText(text)).color);
        expect(contrast(colour, water)).toBeGreaterThanOrEqual(4.5);
      }
      const ground = String(styleOf(button()).backgroundColor);
      const word = String(styleOf(within(button()).getByText('Synchroniser')).color);
      expect(contrast(word, ground)).toBeGreaterThanOrEqual(4.5);
    },
  );

  test('a copy never synced has no last sync', async () => {
    await showSettings({ server: (server) => server.answer(answers.noAnswer()) });

    // Nothing is told of a date that is not.
    expect(log().getByText("0 élément sur l'iPhone")).toBeVisible();
    await unfoldServer();
    expect(screen.getByLabelText('Dernière synchro : Jamais')).toBeVisible();
    expect(screen.getByLabelText("Éléments sur l'iPhone : 0")).toBeVisible();
  });

  test('The wheel of a sync takes the place of the icon', async () => {
    const app = await showSettings();
    const held = app.server.hold();
    app.server.answer(held.answer);
    const wheel = () => within(button()).queryByTestId('action-wait');
    const width = () => styleOf(within(button()).getByTestId('action-icon')).width;
    const seen = () => styleOf(within(button()).getByTestId('action-symbol')).opacity;
    expect(symbolsOf(button())).toEqual(['arrow.triangle.2.circlepath']);
    expect([seen(), wheel()]).toEqual([1, null]);
    const place = width();
    expect(place).toEqual(expect.any(Number));

    await press(button());
    // It fades out under the sign of a wait, beside words that stay.
    expect(seen()).toBe(0);
    expect(wheel()).toBeOnTheScreen();
    expect(waitIn(within(button()))).toBeOnTheScreen();
    expect(within(button()).getByText('Synchroniser')).toBeVisible();
    expect(width()).toBe(place);
    expect(log().getByText('Synchronisation en cours')).toBeVisible();

    await act(async () => held.release(answers.page(lastPage({}, 'T3'))));
    await settle();
    expect([seen(), wheel()]).toEqual([1, null]);
    expect(width()).toBe(place);
  });

  test('Réglages asks for a sync', async () => {
    const app = await showSettings();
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
    expect(log().getByText("1 élément sur l'iPhone, à l'instant")).toBeVisible();
  });
});

describe('Réglages shows its sections in order', () => {
  test('Sections are shown in order', async () => {
    await showSettings();

    const settings = within(screen.getByTestId('settings-screen'));
    const titles = ['Le matin', 'Gestes', 'Échecs', 'Apparence', 'Application'];
    expect(settings.getAllByRole('header').map(textOf)).toEqual(titles);
    const firsts = ['Tout est à jour', 'sur 5 $ ce mois-ci', 'à ranger cette nuit'];
    const said = [...firsts, ...titles];
    const order = settings
      .getAllByText(/./)
      .map((text) => textOf(text).replaceAll('\u00a0', ' '))
      .filter((text) => said.includes(text));
    expect(order).toEqual(said);
  });

  test('No line of Réglages is lost', async () => {
    await showSettings();
    const settings = within(screen.getByTestId('settings-screen'));
    const rows = ["Gestes de l'édition", 'Gestes de «\u00a0À lire\u00a0»', /^Le serveur/];
    for (const name of rows) {
      const row = settings.getByRole('button', { name });
      expect(row).toBeCollapsed();
      await press(row);
      await settle();
    }

    for (const name of [
      'Glisser vers la droite : Lue ou non lue',
      'Glisser vers la gauche : Pas pour moi',
      'Glisser vers la droite : Lu ou non lu',
      'Glisser vers la gauche : Épingler',
      'Thèmes et sources',
      'Exporter en Markdown',
      'Synchroniser maintenant',
    ]) {
      expect(settings.getByRole('button', { name })).toBeVisible();
    }
    for (const label of [
      "Dernière synchro : à l'instant",
      "Éléments sur l'iPhone : 0",
      "Taille du texte : Suit le réglage d'iOS",
      'Version : 0.1.0',
    ]) {
      expect(settings.getByLabelText(label)).toBeVisible();
    }
    expect(settings.getAllByRole('tab').map(textOf)).toEqual(['Automatique', 'Clair', 'Sombre']);
    for (const text of ['Serveur joignable', 'Aucun échec.', /^Une archive zip/]) {
      expect(settings.getByText(text)).toBeVisible();
    }
  });

  test('each row that sets or opens something has its icon, which VoiceOver does not meet', async () => {
    await showSettings();
    const settings = within(screen.getByTestId('settings-screen'));

    const plates = settings.getAllByTestId('settings-icon');
    expect(plates.flatMap(symbolsOf)).toEqual([
      'bell',
      'newspaper',
      'hand.draw',
      'hand.point.left',
      'moon',
      'textformat.size',
      'square.and.arrow.up',
      'server.rack',
      'info.circle',
    ]);
    for (const plate of plates) {
      const read = plate.queryAll(
        ({ props }) => props.accessible === true || props.accessibilityLabel !== undefined,
      );
      expect(read).toEqual([]);
    }
  });

  test('its surfaces are flat', async () => {
    await showSettings();

    const shadows = screen
      .getByTestId('settings-screen')
      .queryAll(({ props }) => StyleSheet.flatten(props.style)?.boxShadow !== undefined);
    expect(shadows).toEqual([]);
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

describe('The state of the copy breaks no word at the largest text sizes', () => {
  const window = Dimensions.get('window');
  const setFontScale = (fontScale: number) =>
    act(async () => Dimensions.set({ window: { ...window, fontScale } }));

  afterEach(() => setFontScale(window.fontScale));

  test('the sign of the button goes over its word, and the title is smaller', async () => {
    await showSettings();
    await setFontScale(1);
    const direction = () => StyleSheet.flatten(button().props.style).flexDirection;
    const size = () => StyleSheet.flatten(screen.getByText('Tout est à jour').props.style).fontSize;
    expect(direction()).toBe('row');
    const standard = size();

    await setFontScale(2.4);

    expect(direction()).toBeUndefined();
    expect(size()).toBeLessThan(standard);
  });
});

describe('Réglages reads well with VoiceOver', () => {
  test('Synchroniser maintenant says it is busy while it runs', async () => {
    const app = await showSettings();
    const held = app.server.hold();
    app.server.answer(held.answer);

    await press(button());

    expect(button().props.accessibilityState).toEqual({ disabled: true, busy: true });
    expect(within(button()).getByTestId('action-wait')).toBeOnTheScreen();
    await act(async () => held.release(answers.page(lastPage({}, 'T3'))));
    await settle();
    expect(button().props.accessibilityState).toEqual({ disabled: false, busy: false });
    expect(within(button()).queryByTestId('action-wait')).toBeNull();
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
