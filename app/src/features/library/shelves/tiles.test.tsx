// The categories of the shelves in tiles (library-tiles), on the app's real routes, at the standard
// text sizes. What holds for a tile as for a row is in ShelvesScreen.test.tsx.
import { isHiddenFromAccessibility, screen } from 'expo-router/testing-library';
import * as ReactNative from 'react-native';

import { setFontScale, setPhone } from '@/features/library/__fixtures__/entries';
import {
  aCategory,
  aContentType,
  anItem,
  aTag,
  type Category,
  type Item,
} from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import {
  actionsOf,
  allTexts,
  categoryIconIn,
  inLibraryList,
  menuChildStylesOf,
  menuHeadingLabelled,
  menuTitlesLabelled,
  press,
  pressTab,
  readTexts,
  renderApp,
  settle,
  styleOf,
  textOf,
  topTitle,
  within,
  type App,
  type AppOptions,
} from '@/testing/renderApp';
import { categoryColour, categoryFill } from '@/ui/colour';
import tokens from '@/ui/theme/tokens.json';

type Host = NonNullable<typeof screen.root>;

beforeEach(() => setPhone(402));

afterEach(async () => {
  jest.restoreAllMocks();
  await setFontScale();
  await tearDown();
});

const hidden = { includeHiddenElements: true };
const shelves = () => inLibraryList();
const row = (name: string) => shelves().getByRole('button', { name: new RegExp(`^${name}, `) });

async function showShelves(options: AppOptions): Promise<App> {
  const app = await renderApp(options);
  await pressTab('library');
  return app;
}

async function unfold(...names: string[]): Promise<void> {
  for (const name of names) {
    await press(row(name));
  }
}

const items = (count: number, overrides: Partial<Item>) =>
  Array.from({ length: count }, () => anItem(overrides));

/** The categories and « Tout … », as they read, by their name. */
const names = () =>
  shelves()
    .getAllByTestId(/^(category|whole-category)$/)
    .map((shown) => String(shown.props.accessibilityLabel).split(', ')[0]);

const nameOf = (shown: Host) => String(shown.props.accessibilityLabel).split(', ')[0];
/** The lines of tiles, each by the names of its tiles. */
const lines = () =>
  shelves()
    .queryAllByTestId('tile-line')
    .map((line) => within(line).getAllByTestId('category').map(nameOf));
const patternIn = (shown: Host) => within(shown).queryByTestId('ink-pattern-image', hidden);

/** The room a tile has on its line. */
const placeOf = (name: string) =>
  shelves()
    .getAllByTestId('tile-place')
    .find((place) => within(place).queryByTestId('category') === row(name))!;

/**
 * What gives a tile its size on its line: its own style, how each view around it fills the one around
 * (`Landing`), and its place. Left out: its colour, and how far its place is from home, which is not a size
 * (`parting.test.tsx`).
 */
const sizeOf = (name: string) => {
  const { backgroundColor: _, ...own } = styleOf(row(name));
  const placed = placeOf(name);
  const around = [];
  for (let view = row(name).parent; view !== null && view !== placed; view = view.parent) {
    around.push(styleOf(view).flexGrow);
  }
  const { opacity: _seen, transform: _away, ...place } = styleOf(placed);
  return { own, around, place };
};

const ORANGE = { color: '#BC5805' };
const OCHRE = { color: '#946F04' };
const BLUE = { color: '#3F71D3' };
const TECH = aCategory(9, 'Tech', BLUE);
const DEV = aCategory(1, 'Dev', { parent_id: 9 });
const CUISINE = aCategory(3, 'Cuisine', ORANGE);
const MAISON = aCategory(5, 'Maison', OCHRE);
const MENAGE = aCategory(6, 'Ménage', { parent_id: 5 });
const VOYAGES = aCategory(7, 'Voyages');

describe('The library opens on its shelves', () => {
  test('the shelves are in order, the tiles right under their heading', async () => {
    await showShelves({
      content: {
        categories: [TECH, DEV, CUISINE],
        contentTypes: [aContentType('recipe', 'Recette')],
        tags: [aTag(8, 'helm')],
        items: [anItem({ tag_ids: [8], category_id: 1 })],
      },
      shopping: [],
    });
    await settle();

    const texts = readTexts(screen.getAllByTestId('library-list').at(-1)!)
      .filter((text) => !isHiddenFromAccessibility(text))
      .map(textOf);
    expect(texts).toEqual([
      ...['1', 'À lire', '0', 'En cours', '0', 'Épinglés', '0', 'À trier'],
      ...['Tous les éléments', '1', 'Plonger dans ta mémoire', 'Liste de courses', '0'],
      ...['Catégories', 'Organiser'],
      ...['Cuisine', '0 élément', 'Tech', '1 élément'],
      ...['Types', '1', 'Tags', '1'],
      ...['1 chose dort là-dessous.', 'Plonger dans ta mémoire'],
    ]);
  });

  test('without any category, there is the heading alone, with what creates one', async () => {
    await showShelves({ content: {} });

    expect(shelves().queryAllByTestId('category')).toEqual([]);
    const heading = within(shelves().getByTestId('categories-heading'));
    expect(heading.getByText('Catégories')).toBeVisible();
    expect(heading.getAllByRole('button')).toEqual([
      heading.getByRole('button', { name: 'Nouvelle catégorie' }),
    ]);
  });
});

describe('The roots are tiles in their colour', () => {
  test('A root is a tile in its colour', async () => {
    await showShelves({
      content: {
        categories: [CUISINE, MAISON],
        items: [...items(13, { category_id: 3 }), anItem({ category_id: 5 })],
      },
    });

    const drawn = ['Cuisine', 'Maison'].map((name) => {
      return {
        fill: styleOf(row(name)).backgroundColor,
        texts: readTexts(row(name)).map(textOf),
        written: [...new Set(allTexts(row(name)).map((text) => styleOf(text).color))],
        icon: categoryIconIn(row(name)),
        curves: styleOf(patternIn(row(name))!).tintColor,
      };
    });
    const [WHITE, INK] = ['#FFFFFF', tokens.colors.light.text];
    const icon = { symbol: 'folder', size: tokens.textSizes.body, square: null };
    expect(drawn).toEqual([
      {
        fill: '#96562A',
        texts: ['Cuisine', '13 éléments'],
        written: [WHITE],
        icon: { ...icon, colour: WHITE },
        curves: INK,
      },
      {
        fill: '#C89B3C',
        texts: ['Maison', '1 élément'],
        written: [INK],
        icon: { ...icon, colour: INK },
        curves: WHITE,
      },
    ]);
  });

  test('The size of a tile does not tell its number', async () => {
    const app = await showShelves({
      content: { categories: [CUISINE, TECH], items: items(9999, { category_id: 9 }) },
    });
    expect(row('Tech').props.accessibilityLabel).toBe('Tech, 9999 éléments');
    const before = sizeOf('Cuisine');
    expect(sizeOf('Tech')).toEqual(before);
    // One line, both as wide, and as high as the highest.
    expect(lines()).toEqual([['Cuisine', 'Tech']]);
    expect(before.place).toMatchObject({ flex: 1 });
    expect(before.own).toMatchObject({ flexGrow: 1, minHeight: tokens.sizes.categoryTile });

    await app.syncs({ items: items(20, { category_id: 3 }) });

    expect(row('Cuisine').props.accessibilityLabel).toBe('Cuisine, 20 éléments');
    expect([sizeOf('Cuisine'), sizeOf('Tech')]).toEqual([before, before]);
    expect(lines()).toEqual([['Cuisine', 'Tech']]);
  });

  test('a category that comes grows into its place, those that were there do not move', async () => {
    const app = await showShelves({ content: { categories: [TECH, CUISINE] } });
    const coming = () =>
      shelves()
        .getAllByTestId('tile-arrival')
        .filter((tile) => styleOf(tile).animationName !== undefined)
        .map((tile) => nameOf(within(tile).getByTestId('category')));
    expect(coming()).toEqual([]);

    await app.syncs({ categories: [MAISON] });

    expect(coming()).toEqual(['Maison']);
  });

  test('A tile alone on its line takes the whole width', async () => {
    const alone = (name: string) => {
      const line = shelves().getAllByTestId('tile-line').at(-1)!;
      expect(within(line).getAllByTestId('category').map(nameOf)).toEqual([name]);
      expect(styleOf(line)).toMatchObject({ flexDirection: 'row' });
      // Nothing holds it back: no width, and no room kept beside it.
      expect(line.children).toHaveLength(1);
      expect(sizeOf(name).place).toEqual({ flex: 1 });
      expect(sizeOf(name).own.minHeight).toBe(tokens.sizes.categoryTileWide);
    };
    const app = await showShelves({ content: { categories: [CUISINE] } });
    expect(lines()).toEqual([['Cuisine']]);
    alone('Cuisine');

    await app.syncs({ categories: [TECH, VOYAGES] });

    expect(lines()).toEqual([['Cuisine', 'Tech'], ['Voyages']]);
    alone('Voyages');
  });

  test('Forty roots keep the order of the user', async () => {
    const roots = Array.from({ length: 40 }, (_, index) => `Racine ${40 - index}`);
    await showShelves({
      content: { categories: roots.map((name, i) => aCategory(i + 1, name, { position: i })) },
    });

    expect(lines()).toHaveLength(20);
    expect(lines().every((line) => line.length === 2)).toBe(true);
    expect(lines().flat()).toEqual(roots);
  });

  test('A long name is written whole', async () => {
    const long = 'Recettes de famille, conserves et menus de fête pour dix amis';
    expect([...long].length).toBeGreaterThanOrEqual(60);
    await showShelves({ content: { categories: [CUISINE, aCategory(4, long)] } });

    expect(lines()).toEqual([['Cuisine', nameOf(row(long))]]);
    const name = shelves().getByText(long);
    expect(name.props.numberOfLines).toBeUndefined();
    expect(name.props.adjustsFontSizeToFit).toBeUndefined();
    // As high as it: both fill the height of their line, and neither has one of its own.
    expect(sizeOf('Cuisine')).toEqual(sizeOf(long));
    expect(sizeOf(long).own).toMatchObject({ flexGrow: 1 });
    expect(sizeOf(long).own.height).toBeUndefined();
    // Nor does any view between the tile and its place stop at the height of its name.
    expect(sizeOf(long).around).toEqual([1, 1]);
    const [line] = shelves().getAllByTestId('tile-line');
    expect(styleOf(line!).alignItems).toBeUndefined();
  });

  test('the lines follow the width of the screen and the text size', async () => {
    await showShelves({ content: { categories: [CUISINE, TECH] } });

    expect(lines()).toEqual([['Cuisine', 'Tech']]);
    await setPhone(402, 1.353);
    expect(lines()).toEqual([['Cuisine'], ['Tech']]);
    await setPhone(320);
    expect(lines()).toEqual([['Cuisine'], ['Tech']]);
    await setPhone(440, 1.353);
    expect(lines()).toEqual([['Cuisine', 'Tech']]);
  });

  test('At the accessibility sizes the roots are rows', async () => {
    await setPhone(402, 1.786);
    await showShelves({
      content: { categories: [TECH, DEV, { ...CUISINE, status: 'proposed' }] },
    });

    expect(lines()).toEqual([]);
    for (const [name, badge] of [
      ['Cuisine', ['Proposée']],
      ['Tech', []],
    ] as const) {
      expect(styleOf(row(name)).backgroundColor).toBe(tokens.colors.light.surface);
      expect(patternIn(row(name))).toBeNull();
      expect(categoryIconIn(row(name))).not.toBeNull();
      expect(allTexts(row(name)).map(textOf)).toEqual([name, '0', ...badge]);
    }

    await unfold('Tech');

    expect(row('Tech').props.accessibilityState).toEqual({ expanded: true });
    expect(names()).toEqual(['Cuisine', 'Tech', 'Tout Tech', 'Dev']);
  });

  test('VoiceOver reads a tile as one button', async () => {
    const proposed = { parent_id: 9, status: 'proposed' } as const;
    await showShelves({
      content: {
        categories: [
          ...[TECH, CUISINE],
          ...[aCategory(7, 'Kubernetes', proposed), aCategory(8, 'Helm', proposed)],
        ],
        items: items(5, { category_id: 9 }),
      },
    });

    const tile = row('Tech');
    expect(tile.props.accessibilityLabel).toBe('Tech, 2 proposées, 5 éléments');
    expect(tile.props.accessibilityState).toEqual({ expanded: false });
    expect(readTexts(tile).map(textOf)).toEqual(['2 proposées', 'Tech', '5 éléments']);
    expect(actionsOf(tile)).toEqual([
      'Modifier…',
      'Déplacer vers…',
      'Nouvelle sous-catégorie',
      'Fusionner dans…',
    ]);
    expect(menuTitlesLabelled('Tech, ')).toEqual(actionsOf(tile));
    // Nothing in it is read apart.
    expect(within(tile).queryAllByRole('button')).toEqual([]);
    expect(tile.queryAll((node) => node.props.accessible === true)).toEqual([]);
    expect(tile.queryAll((node) => node.props.accessibilityRole !== undefined)).toEqual([]);
    expect(patternIn(tile)).not.toBeNull();
    expect(within(tile).queryByTestId('ink-pattern-image')).toBeNull();
  });

  test('the reason of the AI is above the menu of a proposed tile, and of no other', async () => {
    const reason = 'Trois éléments parlent de levain.';
    await showShelves({
      content: {
        categories: [{ ...CUISINE, status: 'proposed', proposal_reason: reason }, TECH],
      },
    });

    expect(menuHeadingLabelled('Cuisine, ')).toBe(`Proposée par l'IA : «\u00A0${reason}\u00A0»`);
    expect(menuTitlesLabelled('Tech, ')).not.toBeNull();
    expect(menuHeadingLabelled('Tech, ')).toBeUndefined();
  });

  test('a tile keeps its pattern once its category is renamed, recoloured and moved', async () => {
    const app = await showShelves({ content: { categories: [CUISINE, TECH] } });
    const curvesOf = (name: string) => {
      const { props } = patternIn(row(name))!;
      const { tintColor: _, ...drawn } = styleOf(patternIn(row(name))!);
      return { source: props.source as unknown, drawn };
    };
    const before = curvesOf('Cuisine');
    expect(curvesOf('Tech')).not.toEqual(before);

    await app.syncs({
      categories: [aCategory(3, 'Recettes', { ...OCHRE, position: 2 }), { ...TECH, position: 1 }],
    });

    expect(lines()).toEqual([['Tech', 'Recettes']]);
    expect(curvesOf('Recettes')).toEqual(before);
  });

  test('a tile gives the context menu one flat style, and its place on the line to its frame', async () => {
    await showShelves({ content: { categories: [CUISINE, TECH, DEV] } });

    const styles = menuChildStylesOf('category');
    expect(styles.length).toBeGreaterThanOrEqual(2);
    for (const style of styles) {
      // The menu's link (a Radix Slot) drops an array or a function on iOS.
      expect(Array.isArray(style)).toBe(false);
      expect(style).toMatchObject({ overflow: 'hidden' });
      // Its actions are views of the line too: a tile that were a part of it would lose their gaps.
      expect(style).not.toHaveProperty('flex');
    }
  });
});

describe('Categories are folded and unfold in place', () => {
  test('Two tiles of a line unfold one after the other', async () => {
    await showShelves({ content: { categories: [MAISON, MENAGE, TECH, DEV, VOYAGES] } });
    expect(lines()).toEqual([['Maison', 'Tech'], ['Voyages']]);

    await unfold('Tech', 'Maison');

    expect(names()).toEqual([
      ...['Maison', 'Tech'],
      ...['Tout Maison', 'Ménage', 'Tout Tech', 'Dev'],
      'Voyages',
    ]);
    expect(lines()).toEqual([['Maison', 'Tech'], ['Voyages']]);
  });

  test('A deep subcategory takes one touch by level', async () => {
    const levels = ['Un', 'Deux', 'Trois', 'Quatre', 'Cinq'];
    const app = await showShelves({
      content: {
        categories: levels.map((name, i) =>
          aCategory(i + 1, name, { parent_id: i === 0 ? null : i }),
        ),
      },
    });

    for (const name of levels.slice(0, 4)) {
      await press(row(name));
      expect(row(name).props.accessibilityState).toEqual({ expanded: true });
      expect(app.pathname()).toBe('/library');
    }
    await press(row('Cinq'));

    expect(app.pathname()).toBe('/list');
    expect(topTitle('library')).toBe('Cinq');
  });

  test('what a tile unfolds is edged with its colour, « Tout » first', async () => {
    await showShelves({ content: { categories: [CUISINE, MAISON, MENAGE] } });
    expect(shelves().queryAllByTestId('tile-panel')).toEqual([]);

    await unfold('Maison');

    const [panel, ...others] = shelves().getAllByTestId('tile-panel');
    expect(others).toEqual([]);
    expect(styleOf(panel!)).toMatchObject({
      borderWidth: 2,
      borderColor: categoryColour(OCHRE.color, 'light', '#000000'),
      backgroundColor: tokens.colors.light.surface,
    });
    expect(categoryFill(OCHRE.color).fill).not.toBe(styleOf(panel!).borderColor);
    const [whole, menage] = within(panel!).getAllByRole('button');
    expect([whole, menage].map((shown) => nameOf(shown!))).toEqual(['Tout Maison', 'Ménage']);
    // Set in as everywhere, with a line between them.
    expect([whole, menage].map((shown) => styleOf(shown!).paddingLeft)).toEqual([40, 40]);
    expect(styleOf(whole!).borderTopWidth).toBe(0);
    expect(Number(styleOf(menage!).borderTopWidth)).toBeGreaterThan(0);
  });

  test('in the dark theme, a tile keeps its colour and its panel is edged with the dark one', async () => {
    jest.spyOn(ReactNative, 'useColorScheme').mockReturnValue('dark');
    await showShelves({ content: { categories: [CUISINE, MAISON, MENAGE] } });

    await unfold('Maison');

    expect(styleOf(row('Maison')).backgroundColor).toBe(categoryFill(OCHRE.color).fill);
    const panel = styleOf(shelves().getByTestId('tile-panel'));
    const edge = categoryColour(OCHRE.color, 'dark', '#000000');
    expect(edge).not.toBe(categoryColour(OCHRE.color, 'light', '#000000'));
    expect(panel).toMatchObject({
      borderColor: edge,
      backgroundColor: tokens.colors.dark.surface,
    });
  });

  test('a root merged, then one deleted, by a sync while unfolded takes its panel away', async () => {
    const app = await showShelves({ content: { categories: [CUISINE, TECH, DEV, VOYAGES] } });
    const panels = () => shelves().queryAllByTestId('tile-panel').length;
    const foldAll = () => shelves().queryByRole('button', { name: 'Tout replier' });
    await unfold('Tech');
    expect([panels(), foldAll() !== null]).toEqual([1, true]);

    // Tech is merged into Cuisine on the server: Dev goes there, folded as Cuisine is.
    await app.syncs({ categories: [{ ...DEV, parent_id: 3 }], deletedCategories: [9] }, 'T3');
    expect(lines()).toEqual([['Cuisine', 'Voyages']]);
    expect(names()).toEqual(['Cuisine', 'Voyages']);
    expect([panels(), foldAll()]).toEqual([0, null]);

    await unfold('Cuisine');
    expect(names()).toEqual(['Cuisine', 'Voyages', 'Tout Cuisine', 'Dev']);
    await app.syncs({ deletedCategories: [1, 3] }, 'T4');
    expect(lines()).toEqual([['Voyages']]);
    expect([panels(), foldAll()]).toEqual([0, null]);
  });

  test('a tile keeps its size and its place when it unfolds', async () => {
    const proposed = { parent_id: 9, status: 'proposed' } as const;
    await showShelves({
      content: { categories: [CUISINE, TECH, aCategory(8, 'Helm', proposed), VOYAGES] },
    });
    const placed = () => ({
      lines: lines(),
      sizes: ['Cuisine', 'Tech', 'Voyages'].map(sizeOf),
      weights: ['Cuisine', 'Tech'].map((name) =>
        allTexts(row(name))
          .filter((text) => !/ropos/.test(textOf(text)))
          .map((text) => styleOf(text).fontWeight),
      ),
    });
    const before = placed();

    await unfold('Tech');

    expect(names()).toContain('Helm');
    expect(placed()).toEqual(before);
  });
});

describe('The tree has its order, its counts and its setting in', () => {
  test('The unfolded tree follows the order of the user', async () => {
    const roots: Category[] = [
      aCategory(8, 'Actus'),
      aCategory(3, 'Cuisine', { position: 2 }),
      aCategory(9, 'Tech', { position: 1 }),
    ];
    await showShelves({
      content: {
        categories: [
          aCategory(4, 'Dev', { parent_id: 9 }),
          ...roots,
          aCategory(5, 'Cloud', { parent_id: 9 }),
        ],
      },
    });

    await unfold('Tech');
    expect(names()).toEqual(['Tech', 'Cuisine', 'Tout Tech', 'Cloud', 'Dev', 'Actus']);

    await setPhone(320);
    expect(names()).toEqual(['Tech', 'Tout Tech', 'Cloud', 'Dev', 'Cuisine', 'Actus']);
  });
});

test('the shortcuts two by two keep their order, on halves of the line', async () => {
  await showShelves({ content: { items: items(12, {}) } });
  const shortcuts = () => within(shelves().getByTestId('shortcuts')).getAllByRole('button');
  const line = () => styleOf(shelves().getByTestId('shortcuts'));
  const widths = () => new Set(shortcuts().map((shown) => styleOf(shown).flexBasis));
  expect(line().flexWrap).toBeUndefined();
  expect(widths()).toEqual(new Set([0]));

  await setPhone(375, 1.353);

  expect(line()).toMatchObject({ flexDirection: 'row', flexWrap: 'wrap' });
  // Two of them and their gap on a line, never three.
  expect(widths()).toEqual(new Set(['45%']));
  expect(shortcuts().map(nameOf)).toEqual(['À lire', 'En cours', 'Épinglés', 'À trier']);

  // Each on its own line, at the accessibility sizes.
  await setPhone(375, 2);
  expect(line().flexWrap).toBeUndefined();
  expect(widths()).toEqual(new Set([undefined]));
});

test('the shortcuts are laid out anew when the text leaves the accessibility sizes', async () => {
  await showShelves({ content: { items: items(12, {}) } });
  const row = () => shelves().getByTestId('shortcuts');
  await setPhone(402, 1.353);
  const kept = row();
  await setPhone(402);
  expect(row()).toBe(kept);

  await setPhone(402, 3.571);
  const lines = row();
  await setPhone(402);

  // iOS keeps the widths of the places it knows: jest does not lay out, so the places must be new.
  expect(row()).not.toBe(lines);
  expect(styleOf(row()).flexDirection).toBe('row');
});
