// How a category is shown, the same on every screen (app-shell; category-icons design D8), on the
// app's real routes.
import { act, fireEvent, screen } from 'expo-router/testing-library';
import { router } from 'expo-router';
import { Dimensions } from 'react-native';

import { aCategory, anItem, type Category } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { writeAnswers } from '@/testing/fakeWrites';
import {
  categoryIconIn,
  chooseAction,
  inLibraryList,
  inTab,
  inTop,
  openList,
  press,
  pressTab,
  renderApp,
  settle,
  styleOf,
  unfoldAll,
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
// As drawn in the light theme; the categories hold the stored colours.
const [BLUE, VIOLET, COPPER] = ['#34587C', '#5E4B7D', '#96562A'];

const TECH = aCategory(9, 'Tech', { icon: 'computer', color: '#3F71D3', display_color: '#3F71D3' });
const DEV = aCategory(1, 'Dev', { parent_id: 9, icon: 'code', color: '#895FC9' });
const GO = aCategory(2, 'Go', { parent_id: 1 });
const PHOTO = aCategory(4, 'Photo', { color: '#BC5805' });
const CATEGORIES = [GO, PHOTO, DEV, TECH];

const shelfRow = (name: string) =>
  inLibraryList().getByRole('button', { name: new RegExp(`^${name}, `) });

/** The shelves, everything unfolded. */
async function showShelves(options: AppOptions): Promise<App> {
  const app = await renderApp(options);
  await pressTab('library');
  await unfoldAll();
  return app;
}

/** A category whose icon is a key the contract of this version does not hold. */
const withIcon = (category: Category, icon: string): Category =>
  ({ ...category, icon, display_icon: icon }) as Category;

describe('The icon of a category is shown wherever the category is', () => {
  test('The shelves show the icon of each category', async () => {
    await showShelves({ content: { categories: CATEGORIES } });

    const icons = ['Tech', 'Dev', 'Go', 'Photo'].map((name) => categoryIconIn(shelfRow(name)));
    // The roots on their tile, bare, in what is written there; the others in their own colour.
    expect(['Tech', 'Photo'].map((name) => styleOf(shelfRow(name)).backgroundColor)).toEqual([
      BLUE,
      COPPER,
    ]);
    expect(icons).toEqual([
      { symbol: 'desktopcomputer', colour: '#FFFFFF', size: body, square: null },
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
      { symbol: 'folder', colour: '#FFFFFF', size: body, square: null },
    ]);
  });

  test('Every list of categories shows the same icons', async () => {
    const item = anItem({ title: 'Un cliché', category_id: 4 });
    await showShelves({ content: { categories: CATEGORIES, items: [item] } });
    const expected: DrawnIcon[] = [
      { symbol: 'desktopcomputer', colour: BLUE, size: body, square: tint(BLUE, surface) },
      {
        symbol: 'chevron.left.forwardslash.chevron.right',
        colour: VIOLET,
        size: callout,
        square: null,
      },
    ];

    // By its label: a row of « Organiser » that does not unfold is no button.
    const rowOf = (name: string) => screen.getByLabelText(new RegExp(`^${name}(, |$)`));
    const listed = () => ['Tech', 'Dev'].map((name) => categoryIconIn(rowOf(name)));

    for (const url of ['/merge/category/4', '/move/4', '/arrange?unfolded=9'] as const) {
      await act(async () => router.push(url));
      await settle();
      expect(listed()).toEqual(expected);
      const [square] = rowOf('Tech').queryAll((node) => node.props.testID === 'category-icon');
      expect(styleOf(square!).borderRadius).toBe(tokens.radius.tile);
      await act(async () => router.back());
    }

    await act(async () => router.push('/filter?of=search'));
    await settle();
    await press(screen.getByRole('button', { name: 'Catégorie, Toutes' }));
    expect(listed()).toEqual(expected);
    await act(async () => router.back());

    await act(async () => router.push(`/correct/${item.id}`));
    await settle();
    await press(screen.getByRole('button', { name: 'Catégorie, Photo' }));
    const iconsOf = (testID: string) => {
      const tree = within(screen.getByTestId(testID));
      // The icon is in the row of a category that unfolds, its box beside.
      const row = (name: string) => tree.getByRole('button', { name: new RegExp(`^${name}, `) });
      return { row, icons: () => ['Tech', 'Dev'].map((name) => categoryIconIn(row(name))) };
    };
    const correcting = iconsOf('correct-sheet');
    await press(correcting.row('Tech'));
    expect(correcting.icons()).toEqual(expected);
    await act(async () => router.back());

    await act(async () => router.push(`/filing/${item.id}`));
    await settle();
    const filing = iconsOf('filing-sheet');
    await chooseAction(filing.row('Tech'), 'Déplier');
    expect(filing.icons()).toEqual(expected);
    // Out of the tree, what the field finds has the same ones.
    for (const [index, name] of ['Tech', 'Dev'].entries()) {
      await fireEvent.changeText(screen.getByLabelText('Chercher ou créer'), name);
      await settle();
      expect(categoryIconIn(filing.row(name))).toEqual(expected[index]);
    }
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
      await press(inLibraryList().getByRole('button', { name: new RegExp(`^${title}, `) }));
      await settle();
    };
    const back = async () => {
      await act(async () => router.back());
      await settle();
    };

    expect(iconOf(inTab('today'), 'Rangé')).toEqual(inline);
    expect(iconOf(inTab('today'), 'Sans catégorie')).toBeNull();

    // At the left of a row, in its square at any level; the path is in its label.
    await openList({ kind: 'all' });
    const row = inLibraryList().getByRole('button', { name: /^Rangé, Tech › Dev, / });
    expect(categoryIconIn(row)).toEqual({
      ...inline,
      size: body,
      square: tint(VIOLET, surface),
    });
    expect(iconOf(inLibraryList(), 'Sans catégorie')).toBeNull();

    await open('Rangé');
    expect(inTop('library').getByText('Tech › Dev')).toBeVisible();
    expect(categoryIconIn(screen.getByTestId('fiche-scroll'))).toEqual(inline);
    await back();
    await open('Sans catégorie');
    expect(categoryIconIn(screen.getByTestId('fiche-scroll'))).toBeNull();
    await back();

    await pressTab('today');
    await press(inTab('today').getByRole('button', { name: /^Faire la revue, / }));
    await settle();
    const review = () => within(screen.getByTestId('review-screen'));
    const pressReview = (name: string) => press(inTab('today').getByRole('button', { name }));
    // One card at a time, the item without a category first, then the list.
    expect(iconOf(review(), 'Sans catégorie')).toBeNull();
    await pressReview('Bien rangé');
    expect(iconOf(review(), 'Rangé')).toEqual(inline);
    await pressReview('Tout voir');
    expect(iconOf(review(), 'Rangé')).toEqual(inline);
    expect(iconOf(review(), 'Sans catégorie')).toBeNull();

    await act(async () => router.push('/settings'));
    await settle();
    const settings = within(screen.getByTestId('settings-screen'));
    expect(iconOf(settings, 'En échec')).toEqual(inline);
    expect(iconOf(settings, 'Perdu')).toBeNull();
  });
});

describe('The icon of a category has one form by place', () => {
  test('An icon the app does not know is drawn as the folder', async () => {
    await showShelves({
      content: {
        categories: [
          withIcon(aCategory(1, 'Nouveau'), 'hologram'),
          withIcon(aCategory(2, 'Piège'), 'constructor'),
        ],
      },
    });

    expect(categoryIconIn(shelfRow('Nouveau'))?.symbol).toBe('folder');
    expect(categoryIconIn(shelfRow('Piège'))?.symbol).toBe('folder');
  });

  test('The icon follows the text size', async () => {
    await showShelves({ content: { categories: [TECH, DEV] } });

    const drawn: (DrawnIcon | null)[][] = [];
    for (const scale of [1, 1.353, 3.571]) {
      await setFontScale(scale);
      drawn.push(['Tech', 'Dev'].map((name) => categoryIconIn(shelfRow(name))));
    }

    for (const row of [0, 1]) {
      const sizes = drawn.map((icons) => icons[row]?.size ?? 0);
      expect(sizes[0]).toBeGreaterThan(0);
      expect(sizes[1]).toBeGreaterThan(sizes[0] ?? 0);
      expect(sizes[2]).toBeGreaterThan(sizes[1] ?? 0);
    }
    expect(drawn.at(-1)?.map((icon) => icon?.square)).toEqual([null, null]);

    // Where a root has its square, it loses it at the same size.
    await act(async () => router.push('/arrange'));
    await settle();
    const squares: unknown[] = [];
    for (const scale of [1, 1.353, 3.571]) {
      await setFontScale(scale);
      squares.push(categoryIconIn(screen.getByLabelText(/^Tech(, |$)/))?.square);
    }
    expect(squares).toEqual([tint(BLUE, surface), tint(BLUE, surface), null]);
  });

  test('VoiceOver reads no icon', async () => {
    await showShelves({
      content: { categories: [TECH], items: [anItem({ title: 'Go', category_id: 9 })] },
    });
    const row = shelfRow('Tech');
    expect(row.props.accessibilityLabel).toBe('Tech, 1 élément');
    expect(categoryIconIn(row)).not.toBeNull();
    expect(row.queryAll((node) => node.props.accessible === true)).toEqual([]);
    expect(row.queryAll((node) => node.props.accessibilityRole === 'image')).toEqual([]);

    await openList({ kind: 'all' });
    const item = { name: /^Go, / };
    const shown = [
      inLibraryList().getByRole('button', item),
      inTab('today').getByRole('button', item),
    ];
    for (const drawn of shown) {
      expect(drawn.props.accessibilityLabel).toMatch(/^Go, Tech, /);
      expect(categoryIconIn(drawn)).not.toBeNull();
      const [icon] = drawn.queryAll((node) => node.props.testID === 'category-icon');
      expect(icon?.queryAll((node) => node.props.accessible === true)).toEqual([]);
    }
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
