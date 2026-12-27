import { screen } from 'expo-router/testing-library';
import * as ReactNative from 'react-native';

import { aCategory, aContentType, anItem, aTag } from '@/features/offline/__fixtures__/builders';
import { aStory, showEdition, story } from '@/features/edition/__fixtures__/edition';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import {
  allTexts,
  categoryIconIn,
  goBack,
  inLibraryList,
  inTab,
  inTop,
  openList,
  press,
  pressTab,
  renderApp,
  statusBar,
  styleOf,
  tabBarTint,
  unfoldAll,
  within,
  type AppOptions,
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

async function showToday(scheme: typeof mockColorScheme, options: AppOptions = {}) {
  mockColorScheme = scheme;
  await renderApp({
    content: {},
    // The line of the sync is there when it fails only.
    server: (server) => server.answer(answers.noAnswer()),
    ...options,
  });
}

function expectTheme(colors: typeof tokens.colors.light) {
  expect(inTab('today').getByTestId('today-screen')).toHaveStyle({
    backgroundColor: colors.background,
  });
  expect(inTab('today').getByRole('header', { name: 'Rien à lire' })).toHaveStyle({
    color: colors.text,
  });
  expect(inTab('today').getByText(/^Hors ligne/)).toHaveStyle({ color: colors.textMuted });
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
    // « Sombre » chosen in Réglages, kept on the iPhone.
    await showToday('light', { themeChoice: 'dark' });

    expectTheme(tokens.colors.dark);
  });

  test.each<[theme: 'light' | 'dark', clock: string]>([
    ['light', 'dark'],
    ['dark', 'light'],
  ])('the clock is readable on a page of the %s theme, forced over iOS', async (theme, clock) => {
    mockColorScheme = theme === 'dark' ? 'light' : 'dark';
    await renderApp({ content: {}, themeChoice: theme });
    await pressTab('library');
    expect(statusBar()).toBe(clock);
  });

  test('the clock is that of a screen over the tabs, not of the night under it', async () => {
    const now = '2026-12-16T22:30:00+01:00';
    await renderApp({ content: {}, now });
    expect(statusBar()).toBe('light');

    await renderApp({ content: {}, now, initialUrl: '/arrange' });
    expect(statusBar()).toBe('dark');
  });
});

describe('Ink acts, teal links, vermilion signals', () => {
  test('The main button is in ink', async () => {
    for (const [scheme, ink, page] of [
      ['light', '#1C232B', '#F5F2EB'],
      ['dark', '#F5F2EB', '#14191F'],
    ] as const) {
      mockColorScheme = scheme;
      await renderApp({ server: (server) => server.answer(answers.noAnswer()) });

      const retry = inTab('today').getByRole('button', { name: 'Réessayer' });
      expect(styleOf(retry)).toMatchObject({ backgroundColor: ink, borderColor: ink });
      expect(styleOf(within(retry).getByText('Réessayer')).color).toBe(page);
      expect(tokens.colors[scheme].background).toBe(page);
    }
  });

  test('What is unread is marked in vermilion', async () => {
    const vermilion = { backgroundColor: '#D95338' };
    for (const scheme of ['light', 'dark'] as const) {
      mockColorScheme = scheme;
      await showEdition(
        { general: [aStory('Arvenel vote son budget')] },
        { content: { items: [anItem({ title: 'Tarte tatin' })] } },
      );

      const event = story('Arvenel vote son budget');
      expect(within(event).getByTestId('unread-dot')).toHaveStyle(vermilion);
      expect(event.props.accessibilityLabel).toMatch(/, non lue$/);

      await openList({ kind: 'all' });
      const row = inLibraryList().getByRole('button', { name: /^Tarte tatin, .*à lire$/ });
      expect(within(row).getByLabelText('À lire')).toHaveStyle(vermilion);
    }
  });
});

describe('A category colour is drawn in the shade of the theme', () => {
  /** The colour of the icon on the row, in a list, of an item of a category coloured `colour`. */
  async function iconColourOf(scheme: 'light' | 'dark', colour: string): Promise<unknown> {
    mockColorScheme = scheme;
    await renderApp({
      content: {
        categories: [aCategory(1, 'Dev', { color: colour, display_color: colour })],
        items: [anItem({ title: 'Spring Boot 4', category_id: 1 })],
      },
    });
    await openList({ kind: 'all' });
    const row = inLibraryList().getByRole('button', { name: /^Spring Boot 4/ });
    return categoryIconIn(row)?.colour;
  }

  test('A palette colour keeps its light shade in the light theme', async () => {
    expect(await iconColourOf('light', '#3F71D3')).toBe('#34587C');
  });

  test('A palette colour takes its dark pair in the dark theme', async () => {
    expect(await iconColourOf('dark', '#3F71D3')).toBe('#8FB3D6');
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

  test('A colour outside the palette is darkened in the light theme', async () => {
    const drawn = String(await iconColourOf('light', '#FFFF00'));

    expect(drawn).toBe('#737300');
    expect(contrast(drawn, '#000000')).toBeLessThan(contrast('#FFFF00', '#000000'));
    expect(contrast(drawn, tokens.colors.light.surface)).toBeGreaterThanOrEqual(4.5);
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
        tags: [aTag(1, 'cuisson'), aTag(2, 'dimanche'), aTag(3, 'four')],
        items: [item, reading, anItem({ tag_ids: [1, 3] })],
      },
    });
    const sizes: number[] = [
      ...Object.values(tokens.textSizes),
      ...Object.values(tokens.titleSizes),
    ];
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
    check(15);

    await openList({ kind: 'category', id: 2, name: 'Cuisine', colour: '#3A5BC7' });
    expect(inTop('library').getByText('Boulangerie 1')).toBeVisible();
    expect(inTop('library').getByText('Novembre')).toBeVisible();
    check(45);

    await press(inTop('library').getByRole('button', { name: 'Filtrer' }));
    expect(screen.getByRole('button', { name: 'Type, Tous' })).toBeVisible();
    await press(screen.getByRole('button', { name: 'Épinglés' }));
    check(52);
    await press(screen.getByRole('button', { name: 'Type, Tous' }));
    expect(screen.getByRole('button', { name: 'Recette, 1 élément' })).toBeVisible();
    check(46);
    await press(screen.getByRole('button', { name: 'OK' }));
    await press(inLibraryList().getByRole('button', { name: 'Épinglés' }));

    await press(inLibraryList().getByRole('button', { name: /^Tarte tatin/ }));
    expect(inTop('library').getByText('Note de capture')).toBeVisible();
    check(62);

    await goBack();
    await goBack();
    await unfoldAll();
    expect(inLibraryList().getByText('Proposée')).toBeVisible();
    expect(inLibraryList().getByRole('button', { name: 'Recette, 1 élément' })).toBeVisible();
    expect(inLibraryList().getByRole('button', { name: 'cuisson, 3 éléments' })).toBeVisible();
    check(46);

    await press(inLibraryList().getByRole('button', { name: 'Nouvelle catégorie' }));
    expect(
      screen.getByText("Le nom et la description sont lus par l'IA pour ranger tes éléments."),
    ).toBeVisible();
    check(56);
    await press(screen.getByRole('button', { name: 'Annuler' }));

    await pressTab('today');
    await press(inTab('today').getByRole('button', { name: 'Réglages' }));
    expect(screen.getByText('Synchroniser maintenant')).toBeVisible();
    check(72);
    expect(screen.queryByText('Couleur')).toBeNull();
  });
});
