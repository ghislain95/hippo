// The notification of the edition, under « Le matin » in Réglages (settings-screen, morning-notification design D9): the
// switch, the hour sheet, a permission refused in iOS. On the app's real routes and a real copy;
// iOS notifications are fakes (design D12).
import { act, fireEvent, screen } from 'expo-router/testing-library';
import { AppState, Linking, type AppStateStatus } from 'react-native';

import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { rawOf } from '@/features/notification/choice';
import { replanMornings } from '@/features/notification/replan';
import { statsAnswers } from '@/testing/fakeStats';
import {
  inTab,
  press,
  renderApp,
  settle,
  textOf,
  within,
  type App,
  type AppOptions,
} from '@/testing/renderApp';

jest.mock('expo-constants', () => ({ expoConfig: { version: '0.1.0' } }));

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

const REFUSED = "Les notifications de Hippo sont coupées dans les Réglages de l'iPhone.";
const OPEN_SETTINGS = "Autoriser dans les Réglages d'iOS";

/** Réglages open at 21:00 on 19 December, the plannings ended. */
async function showSettings(options: AppOptions = {}): Promise<App> {
  const app = await renderApp({ content: {}, now: '2026-12-19T21:00:00+01:00', ...options });
  await planned();
  await press(inTab('today').getByRole('button', { name: 'Réglages' }));
  await settle(100);
  return app;
}

async function planned(): Promise<void> {
  await settle();
  await act(() => replanMornings());
  await settle();
}

const section = () => within(screen.getByTestId('settings-screen'));
const theSwitch = () => screen.getByTestId('morning-switch');
const hourRow = () => section().queryByRole('button', { name: /^Heure/ });

async function turn(on: boolean): Promise<void> {
  await act(async () => {
    fireEvent(theSwitch(), 'valueChange', on);
  });
  await planned();
}

const hoursOf = (app: App) =>
  app.notifications.planned().map(({ at }) => {
    const date = new Date(at);
    return `${date.getHours()}:${String(date.getMinutes()).padStart(2, '0')}`;
  });

describe('Réglages turns the morning notification on and off', () => {
  test('The switch turns the notification off', async () => {
    const app = await showSettings();
    expect(theSwitch().props.value).toBe(true);

    await turn(false);

    expect(theSwitch().props.value).toBe(false);
    expect(JSON.parse(app.morningStore.value ?? '')).toEqual({ on: false, minutes: 420 });
    expect(app.notifications.planned()).toEqual([]);
  });

  test('The switch turns the notification on again', async () => {
    const app = await showSettings({ morningChoice: rawOf({ on: false, minutes: 8 * 60 }) });
    expect(theSwitch().props.value).toBe(false);

    await turn(true);

    expect(theSwitch().props.value).toBe(true);
    expect(hoursOf(app)).toEqual(Array(6).fill('8:00'));
  });

  test('The switch works offline', async () => {
    const app = await showSettings({
      server: (server) => {
        server.fallback = () => answers.noAnswer();
      },
      stats: statsAnswers.noAnswer(),
    });
    expect(section().getByText('Hors ligne')).toBeVisible();

    await turn(false);

    expect(theSwitch().props.value).toBe(false);
    expect(app.notifications.planned()).toEqual([]);
  });

  test('a choice that cannot be kept turns the switch back', async () => {
    const app = await showSettings();
    app.morningStore.writeError = new Error('disk full');

    await turn(false);

    expect(theSwitch().props.value).toBe(true);
    expect(hoursOf(app)).toEqual(Array(6).fill('7:00'));
  });

  test('the footnote says the notification gives numbers, never titles', async () => {
    await showSettings();

    expect(section().getByText(/jamais leurs titres/)).toBeVisible();
  });

  test('a switch turned on while iOS never was asked asks it', async () => {
    jest.replaceProperty(AppState, 'currentState', 'background');
    const app = await showSettings({
      permission: 'undetermined',
      morningChoice: rawOf({ on: false, minutes: 420 }),
    });
    jest.replaceProperty(AppState, 'currentState', 'active');
    expect(app.notifications.questions).toEqual([]);

    await turn(true);

    expect(app.notifications.questions).toHaveLength(1);
    expect(app.notifications.planned()).toHaveLength(6);
  });
});

describe('Réglages chooses the hour of the notification', () => {
  test('Choosing an hour plans at that hour', async () => {
    const app = await showSettings();
    expect(textOf(hourRow()!)).toContain('7:00');

    await press(hourRow()!);
    await settle(100);
    await press(within(screen.getByTestId('hour-choices')).getByRole('button', { name: /^8:30/ }));
    await planned();

    expect(screen.queryByTestId('hour-choices')).toBeNull();
    expect(textOf(hourRow()!)).toContain('8:30');
    expect(hoursOf(app)).toEqual(Array(6).fill('8:30'));
  });

  test('The sheet offers the half-hours', async () => {
    await showSettings();

    await press(hourRow()!);
    await settle(100);

    const rows = within(screen.getByTestId('hour-choices')).getAllByRole('button');
    expect(rows.map(textOf)).toEqual([
      '5:30',
      '6:00',
      '6:30',
      '7:00',
      '7:30',
      '8:00',
      '8:30',
      '9:00',
      '9:30',
      '10:00',
      '10:30',
      '11:00',
    ]);
    expect(rows.filter((row) => row.props.accessibilityState?.selected).map(textOf)).toEqual([
      '7:00',
    ]);
  });

  test('the hour unfolds under its switch, and folds with it', async () => {
    await showSettings({ morningChoice: rawOf({ on: false, minutes: 420 }) });
    expect(section().queryByTestId('hour-fold')).toBeNull();

    await turn(true);
    expect(
      within(section().getByTestId('hour-fold')).getByRole('button', { name: 'Heure : 7:00' }),
    ).toBeVisible();

    await turn(false);
    expect(section().queryByTestId('hour-fold')).toBeNull();
  });

  test('Off hides the hour', async () => {
    await showSettings({ morningChoice: rawOf({ on: false, minutes: 420 }) });

    expect(hourRow()).toBeNull();
  });
});

describe('Réglages says when iOS refuses the notifications', () => {
  test('A refused permission is said with a way to the iOS Settings', async () => {
    const openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
    await showSettings({ permission: 'denied' });

    expect(theSwitch().props.value).toBe(false);
    expect(theSwitch()).toBeDisabled();
    expect(section().getByText(REFUSED)).toBeVisible();
    expect(hourRow()).toBeNull();

    await press(section().getByRole('link', { name: OPEN_SETTINGS }));

    expect(openSettings).toHaveBeenCalledTimes(1);
  });

  test('A permission given in iOS is seen on return', async () => {
    const listeners: ((state: AppStateStatus) => void)[] = [];
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
      listeners.push(listener as (state: AppStateStatus) => void);
      return { remove: () => undefined };
    });
    const app = await showSettings({ permission: 'denied' });
    expect(section().getByText(REFUSED)).toBeVisible();

    app.notifications.permission = 'granted';
    await act(async () => listeners.forEach((listener) => listener('background')));
    await act(async () => listeners.forEach((listener) => listener('active')));
    await planned();

    expect(theSwitch().props.value).toBe(true);
    expect(section().queryByText(REFUSED)).toBeNull();
    expect(app.notifications.planned()).toHaveLength(6);
  });
});
