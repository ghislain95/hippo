import { act, screen } from 'expo-router/testing-library';
import * as ReactNative from 'react-native';

import { tearDown } from '@/features/offline/__fixtures__/harness';
import {
  colorSchemesSet,
  inTab,
  press,
  renderApp,
  settle,
  within,
  type AppOptions,
} from '@/testing/renderApp';
import tokens from '@/ui/theme/tokens.json';

// The appearance iOS reports, read by useColorScheme.
let mockColorScheme: 'light' | 'dark' | null = 'light';

beforeEach(() => {
  mockColorScheme = 'light';
  jest.spyOn(ReactNative, 'useColorScheme').mockImplementation(() => mockColorScheme);
});

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

async function openSettings(): Promise<void> {
  await press(inTab('today').getByRole('button', { name: 'Réglages' }));
  await settle(100);
}

async function showSettings(options: AppOptions = {}): Promise<void> {
  await renderApp({ content: {}, ...options });
  await openSettings();
}

// The group is not an accessibility element itself (its tabs are): found by its test id.
const choice = (name: 'Automatique' | 'Clair' | 'Sombre') =>
  within(screen.getByTestId('choice-segment')).getByRole('tab', { name });

/** Réglages is drawn with the tokens of `colors`. */
function expectSettingsIn(colors: typeof tokens.colors.light) {
  expect(screen.getByTestId('settings-screen')).toHaveStyle({
    backgroundColor: colors.background,
  });
  expect(screen.getByText('Taille du texte')).toHaveStyle({ color: colors.text });
}

describe('The theme can be forced', () => {
  test('Forcing the dark theme over a light iOS', async () => {
    mockColorScheme = 'light';
    await showSettings();
    expect(choice('Automatique')).toBeSelected();

    await press(choice('Sombre'));

    expect(choice('Sombre')).toBeSelected();
    expect(choice('Automatique')).not.toBeSelected();
    expect(choice('Clair')).not.toBeSelected();
    expect(colorSchemesSet().at(-1)).toBe('dark');
    expectSettingsIn(tokens.colors.dark);
  });

  test('Forcing the light theme over a dark iOS', async () => {
    mockColorScheme = 'dark';
    await showSettings();
    expectSettingsIn(tokens.colors.dark);

    await press(choice('Clair'));

    expect(choice('Clair')).toBeSelected();
    expect(colorSchemesSet().at(-1)).toBe('light');
    expectSettingsIn(tokens.colors.light);
  });

  test('Automatique follows iOS again', async () => {
    mockColorScheme = 'light';
    await showSettings({ themeChoice: 'dark' });
    expect(choice('Sombre')).toBeSelected();
    expectSettingsIn(tokens.colors.dark);

    await press(choice('Automatique'));

    expect(choice('Automatique')).toBeSelected();
    expect(colorSchemesSet().at(-1)).toBe('unspecified');
    expectSettingsIn(tokens.colors.light);
  });

  test('nothing is sent to the server', async () => {
    const app = await renderApp({ content: {} });
    await openSettings();

    await press(choice('Sombre'));
    await press(choice('Clair'));

    expect(app.writes.requests).toEqual([]);
    expect(app.themeStore.writes).toEqual(['dark', 'light']);
  });
});

describe('The theme choice is kept across launches', () => {
  test('The choice survives a relaunch', async () => {
    mockColorScheme = 'light';
    await showSettings();
    await press(choice('Sombre'));

    const app = await renderApp({ content: {}, keepThemeChoice: true, holdThemeChoice: true });
    // Nothing is drawn until the choice is read.
    expect(screen.queryByTestId('today-screen')).toBeNull();
    expect(colorSchemesSet()).toEqual([]);

    await act(async () => app.themeStore.release());
    await settle();

    expect(colorSchemesSet()).toEqual(['dark']);
    expect(inTab('today').getByTestId('today-screen')).toHaveStyle({
      backgroundColor: tokens.colors.dark.background,
    });
    await openSettings();
    expect(choice('Sombre')).toBeSelected();
  });

  test.each([
    ['a value outside the three', 'sepia'],
    ['a file that cannot be read', new Error('disk I/O error')],
  ])('An unreadable choice is Automatique (%s)', async (_case, stored) => {
    mockColorScheme = 'light';
    await renderApp({ content: {}, themeChoice: stored });

    expect(colorSchemesSet()).toEqual(['unspecified']);
    expect(inTab('today').getByTestId('today-screen')).toHaveStyle({
      backgroundColor: tokens.colors.light.background,
    });
    await openSettings();
    expect(choice('Automatique')).toBeSelected();
  });
});
