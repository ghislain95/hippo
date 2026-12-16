// How a category is shown, the same on every screen (app-shell; category-icons design D8), on the
// app's real routes.
import { act, screen } from 'expo-router/testing-library';
import { router } from 'expo-router';
import { Dimensions } from 'react-native';

import { aCategory, anItem, type Category } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { writeAnswers } from '@/testing/fakeWrites';
import {
  categoryIconIn,
  inTab,
  press,
  pressTab,
  renderApp,
  settle,
  styleOf,
  within,
  type App,
  type AppOptions,
  type DrawnIcon,
} from '@/testing/renderApp';
import { aReview } from '@/testing/review';

import { CATEGORY_PALETTE } from './categoryPalette';
import { contrast, tint } from './colour';
import tokens from './theme/tokens.json';

const window = Dimensions.get('window');
const setFontScale = (fontScale: number) =>
  act(async () => Dimensions.set({ window: { ...window, fontScale } }));

beforeEach(() => setFontScale(1));

afterEach(async () => {
  await setFontScale(window.fontScale);
  jest.restoreAllMocks();
  await tearDown();
});

const { surface } = tokens.colors.light;
const { body, callout, caption } = tokens.textSizes;
const BLUE = '#3F71D3';
const VIOLET = '#895FC9';
const ORANGE = '#BC5805';

const TECH = aCategory(9, 'Tech', { icon: 'computer', color: BLUE, display_color: BLUE });
const DEV = aCategory(1, 'Dev', { parent_id: 9, icon: 'code', color: VIOLET });
const GO = aCategory(2, 'Go', { parent_id: 1 });
const PHOTO = aCategory(4, 'Photo', { color: ORANGE });
const CATEGORIES = [GO, PHOTO, DEV, TECH];

const explorerRow = (name: string) =>
  inTab('explore').getByRole('button', { name: new RegExp(`^${name}, `) });

async function showExplore(options: AppOptions): Promise<App> {
  const app = await renderApp(options);
  await pressTab('explore');
  return app;
}

/** A category whose icon is a key the contract of this version does not hold. */
const withIcon = (category: Category, icon: string): Category =>
  ({ ...category, icon, display_icon: icon }) as Category;

describe('A category is shown with its icon', () => {
  test('Explorer shows the icon of each category', async () => {
    await showExplore({ content: { categories: CATEGORIES } });

    const icons = ['Tech', 'Dev', 'Go', 'Photo'].map((name) => categoryIconIn(explorerRow(name)));
    expect(icons).toEqual([
      { symbol: 'desktopcomputer', colour: BLUE, size: body, square: tint(BLUE, surface) },
      {
        symbol: 'chevron.left.forwardslash.chevron.right',
        colour: VIOLET,
        size: callout,
        square: null,
      },
      {
        symbol: 'chevron.left.forwardslash.chevron.right',
        colour: VIOLET,
        size: callout,
        square: null,
      },
      { symbol: 'folder', colour: ORANGE, size: body, square: tint(ORANGE, surface) },
    ]);
    const [square] = explorerRow('Tech').queryAll((node) => node.props.testID === 'category-icon');
    expect(styleOf(square!).borderRadius).toBe(tokens.radius.tile);
  });

  test('Every list of categories shows the same icons', async () => {
    const item = anItem({ title: 'Un cliché', category_id: 4 });
    await showExplore({ content: { categories: CATEGORIES, items: [item] } });
    const expected = ['Tech', 'Dev'].map((name) => categoryIconIn(explorerRow(name)));
    expect(expected).not.toContain(null);

    const listed = () =>
      ['Tech', 'Dev'].map((name) =>
        categoryIconIn(screen.getByRole('button', { name: new RegExp(`^${name}, `) })),
      );

    await act(async () => router.push('/merge/category/4'));
    await settle();
    expect(listed()).toEqual(expected);
    await act(async () => router.back());

    await act(async () => router.push('/filter/category'));
    await settle();
    expect(listed()).toEqual(expected);
    await act(async () => router.back());

    await act(async () => router.push(`/correct/${item.id}`));
    await settle();
    await press(screen.getByRole('button', { name: 'Catégorie, Photo' }));
    expect(listed()).toEqual(expected);
  });

  test('The category of an item is shown with its icon', async () => {
    const analyzed = { analyzed_at: '2026-12-03T02:00:00Z' };
    const filed = anItem({ title: 'Rangé', category_id: 1, ...analyzed });
    const unsorted = anItem({ title: 'Sans catégorie', ...analyzed });
    const failed = anItem({ title: 'En échec', category_id: 1, status: 'failed' });
    const lost = anItem({ title: 'Perdu', status: 'failed' });
    const items = [filed, unsorted, failed, lost];
    const inline: DrawnIcon = {
      symbol: 'chevron.left.forwardslash.chevron.right',
      colour: VIOLET,
      size: caption,
      square: null,
    };
    await renderApp({
      content: { categories: CATEGORIES, items },
      writes: (writes) => writes.answer(writeAnswers.ok(aReview({ items: [filed, unsorted] }))),
    });
    /** The icon on the card or row of an item, on the screen given. */
    const iconOf = (shown: ReturnType<typeof inTab>, title: string) =>
      categoryIconIn(shown.getByRole('button', { name: new RegExp(`^${title}, `) }));
    const open = async (title: string) => {
      await press(inTab('library').getByRole('button', { name: new RegExp(`^${title}, `) }));
      await settle();
    };
    const back = async () => {
      await act(async () => router.back());
      await settle();
    };

    await pressTab('library');
    expect(iconOf(inTab('library'), 'Rangé')).toEqual(inline);
    expect(iconOf(inTab('library'), 'Sans catégorie')).toBeNull();

    await open('Rangé');
    expect(inTab('library').getByText('Tech › Dev')).toBeVisible();
    expect(categoryIconIn(screen.getByTestId('fiche-scroll'))).toEqual(inline);
    await back();
    await open('Sans catégorie');
    expect(categoryIconIn(screen.getByTestId('fiche-scroll'))).toBeNull();
    await back();

    await pressTab('today');
    await press(inTab('today').getByRole('button', { name: /^Revue de la nuit, / }));
    await settle();
    const review = within(screen.getByTestId('review-screen'));
    expect(iconOf(review, 'Rangé')).toEqual(inline);
    expect(iconOf(review, 'Sans catégorie')).toBeNull();

    await act(async () => router.push('/settings'));
    await settle();
    const settings = within(screen.getByTestId('settings-screen'));
    expect(iconOf(settings, 'En échec')).toEqual(inline);
    expect(iconOf(settings, 'Perdu')).toBeNull();
  });

  test('An icon the app does not know is drawn as the folder', async () => {
    await showExplore({
      content: {
        categories: [
          withIcon(aCategory(1, 'Nouveau'), 'hologram'),
          withIcon(aCategory(2, 'Piège'), 'constructor'),
        ],
      },
    });

    expect(categoryIconIn(explorerRow('Nouveau'))?.symbol).toBe('folder');
    expect(categoryIconIn(explorerRow('Piège'))?.symbol).toBe('folder');
  });

  test('The icon follows the text size', async () => {
    await showExplore({ content: { categories: [TECH, DEV] } });

    const drawn: (DrawnIcon | null)[][] = [];
    for (const scale of [1, 1.353, 3.571]) {
      await setFontScale(scale);
      drawn.push(['Tech', 'Dev'].map((name) => categoryIconIn(explorerRow(name))));
    }

    for (const row of [0, 1]) {
      const sizes = drawn.map((icons) => icons[row]?.size ?? 0);
      expect(sizes[0]).toBeGreaterThan(0);
      expect(sizes[1]).toBeGreaterThan(sizes[0] ?? 0);
      expect(sizes[2]).toBeGreaterThan(sizes[1] ?? 0);
    }
    expect(drawn.map(([tech]) => tech?.square)).toEqual([
      tint(BLUE, surface),
      tint(BLUE, surface),
      null,
    ]);
  });

  test('VoiceOver reads no icon', async () => {
    await showExplore({
      content: { categories: [TECH], items: [anItem({ title: 'Go', category_id: 9 })] },
    });
    const row = explorerRow('Tech');
    expect(row.props.accessibilityLabel).toBe('Tech, 1 élément');
    expect(categoryIconIn(row)).not.toBeNull();
    expect(row.queryAll((node) => node.props.accessible === true)).toEqual([]);
    expect(row.queryAll((node) => node.props.accessibilityRole === 'image')).toEqual([]);

    await pressTab('library');
    const card = inTab('library').getByRole('button', { name: /^Go, / });
    expect(card.props.accessibilityLabel).toMatch(/^Go, Tech, /);
    expect(categoryIconIn(card)).not.toBeNull();
    expect(card.queryAll((node) => node.props.accessible === true)).toEqual([]);
  });

  test('Every palette colour is readable in its tinted square', () => {
    for (const swatch of CATEGORY_PALETTE) {
      for (const scheme of ['light', 'dark'] as const) {
        const square = tint(swatch[scheme], tokens.colors[scheme].surface);
        expect(contrast(swatch[scheme], square)).toBeGreaterThanOrEqual(3);
      }
    }
  });
});
