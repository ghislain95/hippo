import { screen } from 'expo-router/testing-library';
import * as ReactNative from 'react-native';

import { anItem } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import {
  allTexts,
  inTab,
  press,
  pressTab,
  renderApp,
  styleOf,
  tabBarTint,
} from '@/testing/renderApp';

import tokens from './tokens.json';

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

async function showToday(scheme: typeof mockColorScheme) {
  mockColorScheme = scheme;
  await renderApp({ content: {} });
}

function expectTheme(colors: typeof tokens.colors.light) {
  expect(inTab('today').getByTestId('today-screen')).toHaveStyle({
    backgroundColor: colors.background,
  });
  expect(inTab('today').getByRole('header', { name: 'Rien à lire' })).toHaveStyle({
    color: colors.text,
  });
  expect(inTab('today').getByText('Jeudi 3 décembre')).toHaveStyle({ color: colors.textMuted });
  expect(tabBarTint()).toBe(colors.accent);
}

describe('The theme follows the iOS appearance', () => {
  test('Dark appearance', async () => {
    await showToday('dark');

    expectTheme(tokens.colors.dark);
  });

  test('Light appearance', async () => {
    await showToday('light');

    expectTheme(tokens.colors.light);
  });

  test('No appearance reported', async () => {
    await showToday(null);

    expectTheme(tokens.colors.light);
  });
});

describe('Text sizes follow the iOS text size setting', () => {
  // Aujourd'hui is the screen the app opens on.
  test('Texts of the home screen scale', async () => {
    const item = anItem({ title: 'Tarte tatin', user_note: 'Pour dimanche' });
    const reading = anItem({ title: 'Pain', read_status: 'in_progress', read_progress: 0.4 });
    await renderApp({ content: { items: [item, reading] } });
    const sizes: number[] = Object.values(tokens.textSizes);
    const check = (atLeast: number) => {
      const texts = allTexts();
      expect(texts.length).toBeGreaterThanOrEqual(atLeast);
      for (const text of texts) {
        // A marked part of a title takes the size of the text around it.
        expect(sizes).toContain(styleOf(text).fontSize);
        expect(text.props.allowFontScaling).not.toBe(false);
        expect(text.props.maxFontSizeMultiplier).toBeUndefined();
      }
    };

    expect(inTab('today').getByText('Reprendre la lecture')).toBeVisible();
    expect(inTab('library').getByText('Épinglés')).toBeTruthy();
    check(20);

    await pressTab('library');
    await press(inTab('library').getByRole('button', { name: /^Tarte tatin/ }));
    expect(inTab('library').getByText('Note de capture')).toBeVisible();
    check(24);

    await pressTab('today');
    await press(inTab('today').getByRole('button', { name: 'Réglages' }));
    expect(screen.getByText('Synchroniser maintenant')).toBeVisible();
    check(30);
  });
});
