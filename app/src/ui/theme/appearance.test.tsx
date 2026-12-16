import { screen } from 'expo-router/testing-library';
import * as ReactNative from 'react-native';

import { aCategory, aContentType, anItem, aTag } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import {
  allTexts,
  categoryIconIn,
  inTab,
  press,
  pressTab,
  renderApp,
  styleOf,
  tabBarTint,
} from '@/testing/renderApp';
import { contrast } from '@/ui/colour';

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

  test('A forced theme wins over iOS', async () => {
    mockColorScheme = 'light';
    // « Sombre » chosen in Réglages, kept on the iPhone.
    await renderApp({ content: {}, themeChoice: 'dark' });

    expectTheme(tokens.colors.dark);
  });
});

describe('A category colour is drawn in the shade of the theme', () => {
  /** The colour of the icon on the library card of an item of a category coloured `colour`. */
  async function iconColourOf(scheme: 'light' | 'dark', colour: string): Promise<unknown> {
    mockColorScheme = scheme;
    await renderApp({
      content: {
        categories: [aCategory(1, 'Dev', { color: colour, display_color: colour })],
        items: [anItem({ title: 'Spring Boot 4', category_id: 1 })],
      },
    });
    await pressTab('library');
    const card = inTab('library').getByRole('button', { name: /^Spring Boot 4/ });
    return categoryIconIn(card)?.colour;
  }

  test('A palette colour keeps its light shade in the light theme', async () => {
    expect(await iconColourOf('light', '#3F71D3')).toBe('#3F71D3');
  });

  test('A palette colour takes its dark pair in the dark theme', async () => {
    expect(await iconColourOf('dark', '#3F71D3')).toBe('#7BA7F8');
  });

  test('A colour outside the palette is lightened in the dark theme', async () => {
    const drawn = await iconColourOf('dark', '#3A5BC7');

    expect(drawn).toMatch(/^#[0-9A-F]{6}$/);
    expect(drawn).not.toBe('#3A5BC7');
    expect(contrast(String(drawn), tokens.colors.dark.surface)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(String(drawn), tokens.colors.dark.surface)).toBeGreaterThan(
      contrast('#3A5BC7', tokens.colors.dark.surface),
    );
  });
});

describe('Text sizes follow the iOS text size setting', () => {
  // Aujourd'hui is the screen the app opens on.
  test('Texts of the home screen scale', async () => {
    const item = anItem({
      title: 'Tarte tatin',
      user_note: 'Pour dimanche',
      category_id: 2,
      content_type: 'recipe',
      tag_ids: [1, 2],
    });
    const reading = anItem({
      title: 'Pain',
      read_status: 'in_progress',
      read_progress: 0.4,
      category_id: 3,
      tag_ids: [1],
    });
    await renderApp({
      content: {
        categories: [
          aCategory(2, 'Cuisine'),
          aCategory(3, 'Boulangerie', { parent_id: 2, status: 'proposed' }),
        ],
        contentTypes: [aContentType('recipe', 'Recette')],
        // The cloud: « cuisson » large, the others medium.
        tags: [aTag(1, 'cuisson'), aTag(2, 'dimanche'), aTag(3, 'four')],
        items: [item, reading, anItem({ tag_ids: [1, 3] })],
      },
    });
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

    await pressTab('explore');
    expect(inTab('explore').getByText('Proposée')).toBeVisible();
    expect(inTab('explore').getByRole('button', { name: 'cuisson, 3 éléments' })).toBeVisible();
    expect(inTab('explore').getByRole('button', { name: 'four, 1 élément' })).toBeVisible();
    check(40);

    await press(inTab('explore').getByRole('button', { name: 'Nouvelle catégorie' }));
    expect(
      screen.getByText("Le nom et la description sont lus par l'IA pour ranger tes éléments."),
    ).toBeVisible();
    check(48);
    await press(screen.getByRole('button', { name: 'Annuler' }));

    await pressTab('today');
    await press(inTab('today').getByRole('button', { name: 'Réglages' }));
    expect(screen.getByText('Synchroniser maintenant')).toBeVisible();
    check(46);
    expect(screen.queryByText('Couleur')).toBeNull();
  });
});
