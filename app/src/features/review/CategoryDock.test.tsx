// The row of the categories that received a card (review-deck design D10, filing-sheet design D8), on
// the app's real routes. The flight itself is proven on the brick (`ui/motion/CardDeck.test.tsx`), what
// moves in the row on the real engine (`alive.test.tsx`).
import { act, fireEvent, screen, within } from 'expo-router/testing-library';
import { Dimensions, StyleSheet } from 'react-native';

import {
  check,
  move,
  save,
  takeOut,
} from '@/features/classification/sheet/__fixtures__/filingSheet';
import { pressUndo, toastBottom, toastText } from '@/features/edition/__fixtures__/edition';
import { aCategory, anItem, type Item } from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { blend } from '@/testing/blend';
import { letGo, moveCard, takeCard } from '@/testing/pan';
import {
  allTexts,
  chooseAction,
  endTransition,
  press,
  setHeaderHeight,
  setSafeArea,
  settle,
  styleOf,
  textOf,
  type App,
} from '@/testing/renderApp';
import { writeAnswers } from '@/testing/fakeWrites';
import { raisedIn } from '@/testing/relief';
import { aReview } from '@/testing/review';
import { CATEGORY_PALETTE } from '@/ui/categoryPalette';
import { categoryColour, contrast } from '@/ui/colour';
import { LANDS_MS, movements, SPREAD_INK } from '@/ui/motion/movements';
import tokens from '@/ui/theme/tokens.json';

import {
  at,
  cardShown,
  fileIn,
  copyWithBlock,
  inDeck,
  itemCard,
  itemRow,
  pressCard,
  showAll,
  showCards,
  showReview,
} from './__fixtures__/review';

const { colors } = tokens;
const window = Dimensions.get('window');
const hidden = { includeHiddenElements: true };

const setWindow = (size: Partial<typeof window>) =>
  act(async () => Dimensions.set({ window: { ...window, fontScale: 1, ...size } }));

afterEach(async () => {
  await act(async () => Dimensions.set({ window }));
  jest.restoreAllMocks();
  await tearDown();
});

const [TECH, KUBERNETES, CUISINE, JARDIN] = [3, 7, 9, 5];
/** Tech first: the order of the user, not the one of names. */
const categories = [
  aCategory(CUISINE, 'Cuisine', { position: 2 }),
  aCategory(TECH, 'Tech', { position: 1 }),
  aCategory(KUBERNETES, 'Kubernetes', { parent_id: TECH }),
  aCategory(JARDIN, 'Jardin', { position: 0 }),
];
const filed = (title: string, category_id: number | null): Item =>
  anItem({ title, status: 'analyzed', category_id, analyzed_at: at('02:00') });
const helm = () => filed('Helm', KUBERNETES);
const tatin = () => filed('Tarte tatin', CUISINE);
const note = () => filed('Note', null);

const layOut = (testID: string, layout: { y: number; height: number }) =>
  fireEvent(screen.getByTestId(testID, hidden), 'layout', {
    nativeEvent: { layout: { x: 0, width: window.width, ...layout } },
  });

/** The review of `items`, the screen and its parts measured as iOS does. */
async function show(items: Item[], size: Partial<typeof window> = {}): Promise<App> {
  await setWindow(size);
  const app = await showReview(aReview({ items }), {
    content: copyWithBlock({ categories, items }),
  });
  await setSafeArea({ bottom: 34, height: window.height });
  if (screen.queryByTestId('review-bar') !== null) {
    // 70 with the gap the row keeps above it.
    await layOut('review-bar', { y: 1_000, height: 62 });
  }
  await layOut('card-deck', { y: 100, height: 800 });
  return app;
}

const dock = () => screen.queryByTestId('category-dock', hidden);
/** The count of each tile, by its category, in the order shown. */
const tiles = () =>
  within(screen.getByTestId('category-dock', hidden))
    .queryAllByTestId(/^dock-tile:/, hidden)
    .map((tile) => [Number(String(tile.props.testID).split(':')[1]), textOf(countIn(tile))]);
/** The number of a tile, the first text in it: digits may roll over it. */
const countIn = (tile: Parameters<typeof styleOf>[0]) =>
  allTexts(within(tile).getByTestId('dock-count', hidden))[0]!;

/** How long this category waits before it comes, in ms. */
const waits = (id: number) => {
  const tile = within(screen.getByTestId(`dock-tile:${id}`, hidden));
  return styleOf(tile.getByTestId('dock-arrival', hidden)).animationDelay;
};

/** What the page leaves to the card, and where what floats under it is. */
const places = () => {
  const { contentContainerStyle } = screen.getByTestId('review-screen').props;
  const { minHeight, paddingBottom } = StyleSheet.flatten(contentContainerStyle);
  const { bottom, height } = styleOf(dock()!);
  return {
    minHeight,
    paddingBottom,
    row: [bottom, height],
    fade: styleOf(screen.getByTestId('page-fade', hidden)).height,
    buttons: styleOf(screen.getByTestId('review-bar', hidden)).bottom,
  };
};

describe('A card passed goes to its category, shown once it received one', () => {
  test('Only the categories that received a card are shown', async () => {
    await show([note(), helm(), tatin()]);
    expect(tiles()).toEqual([]);

    await pressCard('Bien rangé');
    expect([cardShown(), tiles()]).toEqual(['Helm', []]);
    await pressCard('Bien rangé');

    expect([cardShown(), tiles()]).toEqual(['Tarte tatin', [[TECH, '1']]]);
  });

  test('A category arrives without moving a card', async () => {
    await show([helm(), tatin()]);
    const empty = places();
    // The room of a row, and what is under it.
    expect(empty.row[1]).toBe(tokens.sizes.dockTile);
    expect(empty.paddingBottom).toBe(16 + 70 + tokens.sizes.dockTile);

    await pressCard('Bien rangé');
    expect([tiles(), places()]).toEqual([[[TECH, '1']], empty]);
    await pressCard('Précédente');
    expect([tiles(), places()]).toEqual([[], empty]);
  });

  test('The last ones that received a card are kept when there is no room', async () => {
    const roots = Array.from({ length: 7 }, (_, index) =>
      aCategory(index + 20, `Rayon ${index + 1}`, { position: index }),
    );
    // The first ones of the library are passed last.
    const items = roots.toReversed().map(({ id, name }) => filed(`Dans ${name}`, id));
    await setWindow({});
    await showReview(aReview({ items }), { content: copyWithBlock({ categories: roots, items }) });
    await layOut('card-deck', { y: 100, height: 800 });

    for (let card = 0; card < 7; card += 1) {
      await pressCard('Bien rangé');
    }

    expect(tiles()).toEqual([20, 21, 22, 23, 24, 25].map((id) => [id, '1']));
  });

  test('a category waits for the card that flies to it, and for nothing else', async () => {
    const roots = Array.from({ length: 7 }, (_, index) =>
      aCategory(index + 20, `Rayon ${index + 1}`, { position: index }),
    );
    const items = roots.map(({ id, name }) => filed(`Dans ${name}`, id));
    // The first one is not in the row any more when a finger aims at it again.
    items.push(filed('Encore dans Rayon 1', 20));
    await setWindow({});
    await showReview(aReview({ items }), { content: copyWithBlock({ categories: roots, items }) });
    await layOut('card-deck', { y: 100, height: 800 });
    for (let card = 0; card < 7; card += 1) {
      await pressCard('Bien rangé');
    }
    expect(tiles().map(([id]) => id)).toEqual([21, 22, 23, 24, 25, 26]);
    expect(waits(26)).toBe(LANDS_MS);

    await takeCard(0.4);
    expect(tiles()[0]).toEqual([20, '1']);
    expect(waits(20)).toBe(0);
    await letGo(-900);
    await settle();
    expect(tiles()[0]).toEqual([21, '1']);
    expect(waits(21)).toBe(0);

    // The seventh gives its place back.
    await pressCard('Précédente');
    expect(tiles()[0]).toEqual([20, '1']);
    expect(waits(20)).toBe(0);
  });

  test('a category given back to a card passed comes at once: nothing flies to it', async () => {
    await show([helm(), tatin()]);
    await pressCard('Bien rangé');
    await showAll();
    await chooseAction(itemRow('Helm'), 'Corriger…');
    await settle();
    await takeOut('Kubernetes');
    await save();
    await settle();
    await showCards();
    await layOut('card-deck', { y: 100, height: 800 });
    expect([cardShown(), tiles()]).toEqual(['Tarte tatin', []]);

    await pressUndo();
    await settle();

    expect([cardShown(), tiles()]).toEqual(['Tarte tatin', [[TECH, '1']]]);
    expect(waits(TECH)).toBe(0);
  });

  test('Précédente takes the card back from its category', async () => {
    await show([helm(), tatin()]);
    await pressCard('Bien rangé');
    expect(tiles()).toEqual([[TECH, '1']]);

    await fireEvent.press(screen.getByRole('button', { name: 'Précédente' }));

    // From the middle of the row, where Tech was alone.
    expect(comesFrom()).toBe(0);
    await settle();
    expect(cardShown()).toBe('Helm');
    expect(tiles()).toEqual([]);
  });

  test('a card goes to the tile of its item and back, by the right from À trier', async () => {
    await show([note(), helm(), tatin()]);
    const back = async () => {
      await fireEvent.press(screen.getByRole('button', { name: 'Précédente' }));
      const from = comesFrom();
      await settle();
      return [cardShown(), from];
    };
    for (let card = 0; card < 3; card += 1) {
      await pressCard('Bien rangé');
    }

    // Two tiles of 56 points, in the middle of the width: Tech, then Cuisine; then Tech alone.
    expect(await back()).toEqual(['Tarte tatin', 28]);
    expect(await back()).toEqual(['Helm', 0]);
    expect(await back()).toEqual(['Note', window.width * 1.15]);
  });

  test('A corrected item goes to its new category', async () => {
    const app = await show([helm(), tatin()]);
    // Without network, it is shown as corrected at once.
    app.writes.networkOff = true;
    app.server.fallback = () => answers.noAnswer();
    await pressCard('Corriger');
    await settle();
    expect(tiles()).toEqual([]);

    await fileIn('Cuisine');
    await settle();

    expect(cardShown()).toBe('Tarte tatin');
    expect(tiles()).toEqual([[CUISINE, '1']]);
  });

  test('The row leaves its room to the card', async () => {
    await show([helm(), tatin()], { fontScale: 1.786 });
    expect(dock()).toBeNull();
    await pressCard('Bien rangé');
    expect(cardShown()).toBe('Tarte tatin');

    await pressCard('Précédente');
    await setWindow({ height: 560 });
    expect(dock()).toBeNull();
    await pressCard('Bien rangé');
    expect(cardShown()).toBe('Tarte tatin');
  });

  test('the row has every card as the last one lands', async () => {
    await show([helm(), tatin()]);
    for (let card = 0; card < 2; card += 1) {
      await takeCard(0.5);
      await letGo();
    }
    await settle();

    // It leaves with the night (`end/night.test.tsx`).
    expect(screen.getByText('Tout est vu')).toBeVisible();
    expect(tiles()).toEqual([
      [TECH, '1'],
      [CUISINE, '1'],
    ]);
  });

  test('the message of a filing stands above the row, as long as there is one', async () => {
    await show([helm(), tatin()]);
    await press(itemCard()!);
    await settle();
    await press(screen.getByRole('button', { name: /^Ranger, / }));
    await settle();
    await check('Jardin');
    await save(/^Ranger dans /);
    await press(
      within(screen.getByTestId('fiche-review-bar')).getByRole('button', { name: 'Bien rangé' }),
    );
    await settle();
    await endTransition();

    // The home indicator and the usual gap, without room for the tabs, then the buttons and the row.
    const usual = 34 + tokens.spacing.sm;
    expect([cardShown(), tiles().length]).toEqual(['Tarte tatin', 1]);
    expect(toastText()).toMatch(/^Rangé dans /);
    expect(toastBottom()).toBe(usual + 70 + tokens.sizes.dockTile);

    await pressCard('Bien rangé');
    expect(screen.getByText('Tout est vu')).toBeVisible();
    expect(toastBottom()).toBe(usual + tokens.sizes.dockTile);
    // The night takes the row away.
    await settle(600);
    expect(toastBottom()).toBe(usual);
  });

  test('The category a card would go to appears and stands out', async () => {
    await show([note(), tatin(), helm(), helm()]);
    /** Each tile: its count, the colour of its edge, how much its icon is seen, the one of its number. */
    const looks = () =>
      tiles().map(([id, count]) => {
        const tile = within(screen.getByTestId(`dock-tile:${id}`, hidden));
        return [
          id,
          count,
          styleOf(tile.getByTestId('dock-plate', hidden)).borderColor,
          styleOf(tile.getByTestId('dock-icon', hidden)).opacity,
          styleOf(countIn(screen.getByTestId(`dock-tile:${id}`, hidden))).color,
        ];
      });
    const { accent, background, text, textMuted } = colors.light;
    const cuisine = [CUISINE, '1', background, 1, text];
    // An item of À trier goes to none.
    await takeCard(0.4);
    expect(looks()).toEqual([]);
    await letGo();
    await settle();
    await pressCard('Bien rangé');
    expect(looks()).toEqual([cuisine]);

    await takeCard(0.3);
    expect(looks()).toEqual([cuisine]);
    await moveCard(0.34);
    const faded = [CUISINE, '1', background, 0.5, textMuted];
    expect(looks()).toEqual([[TECH, '0', accent, 1, text], faded]);
    // Let go on its way back: `CardDeck.test.tsx` proves that crossing the third again is enough.
    await letGo(-900);
    expect(looks()).toEqual([cuisine]);

    // On the way to its tile, then no more.
    await takeCard(0.4);
    await letGo();
    expect(looks()).toEqual([[TECH, '1', accent, 1, text], faded]);
    await settle();
    expect(looks()).toEqual([[TECH, '1', background, 1, text], cuisine]);

    // « Corriger » sends the card nowhere.
    await takeCard(-0.4);
    expect(looks()).toEqual([[TECH, '1', background, 1, text], cuisine]);
  });

  test('a card thrown before the third goes to a category that comes for it', async () => {
    await show([helm(), tatin()]);

    await takeCard(0.1);
    expect(tiles()).toEqual([]);
    await letGo(900);

    expect(tiles()).toEqual([[TECH, '1']]);
  });

  test('The tile a card would go to grows', async () => {
    await show([tatin(), helm()]);
    await pressCard('Bien rangé');
    /** How large the plate of each tile is, and how it gets there. */
    const plates = () =>
      Object.fromEntries(
        tiles().map(([id]) => {
          const tile = within(screen.getByTestId(`dock-tile:${id}`, hidden));
          const { transform } = styleOf(tile.getByTestId('dock-plate', hidden));
          return [id, (transform as [{ scale: number }])[0].scale];
        }),
      );
    expect(plates()).toEqual({ [CUISINE]: 1 });

    await takeCard(0.34);
    expect(plates()).toEqual({ [TECH]: 1.08, [CUISINE]: 1 });
    const [plate] = screen.getAllByTestId('dock-plate', hidden);
    expect(styleOf(plate!)).toMatchObject({
      transitionProperty: 'transform',
      transitionDuration: movements.press.duration,
    });
    // Two plates that touch their tile leave each other their edge.
    expect((tokens.sizes.dockTile - 2 * tokens.spacing.xxs) * 0.08).toBeLessThan(
      4 * tokens.spacing.xxs,
    );

    await letGo(-900);
    await settle();
    expect(plates()).toEqual({ [CUISINE]: 1 });
  });

  test('A number is legible over the ink that spreads', () => {
    for (const scheme of ['light', 'dark'] as const) {
      const { accent, background, surface, text } = colors[scheme];
      const inks = CATEGORY_PALETTE.map(({ stored }) => categoryColour(stored, scheme, accent));
      for (const ink of [...inks, accent]) {
        for (const ground of [background, surface]) {
          expect(contrast(text, blend(ink, ground, SPREAD_INK))).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
  });

  test('its numbers and its edge are seen in both themes, fading or not', () => {
    for (const { accent, background, surface, text, textMuted } of [colors.light, colors.dark]) {
      expect(contrast(textMuted, background)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(text, surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(accent, background)).toBeGreaterThanOrEqual(3);
    }
  });

  test('the row goes down where the buttons were with the last card, and up again', async () => {
    await show([helm(), tatin()]);
    const place = () => {
      const { bottom, transform } = styleOf(dock()!);
      return [bottom, transform];
    };
    const [bottom] = place();
    expect(place()).toEqual([bottom, [{ translateY: 0 }]]);
    await pressCard('Bien rangé');
    await pressCard('Bien rangé');
    expect(place()).toEqual([bottom, [{ translateY: 70 }]]);
    const pace = (node: Parameters<typeof styleOf>[0]) => {
      const { transitionProperty, transitionDuration, transitionTimingFunction } = styleOf(node);
      return { transitionProperty, transitionDuration, transitionTimingFunction };
    };
    expect(pace(dock()!)).toMatchObject({
      transitionProperty: 'transform',
      transitionDuration: 280,
    });
    // The buttons go further at the same pace: they are under the row all the way, down and up.
    const buttons = screen.getByTestId('review-bar-way', hidden);
    expect(pace(buttons)).toEqual(pace(dock()!));
    expect(styleOf(buttons).transform).toEqual([{ translateY: 34 + 62 + tokens.spacing.lg }]);

    await pressCard('Précédente');
    expect(place()).toEqual([bottom, [{ translateY: 0 }]]);
  });

  test('the row is at its place before the buttons are laid out', async () => {
    await setWindow({});
    const items = [helm(), tatin()];
    await showReview(aReview({ items }), { content: copyWithBlock({ categories, items }) });
    // iOS still counts the tabs, which are not there.
    await setSafeArea({ bottom: 34, inTabs: 83, height: window.height });
    await setHeaderHeight(116);
    await layOut('card-deck', { y: 100, height: 800 });
    const places = () => [
      styleOf(dock()!).bottom,
      styleOf(screen.getByTestId('page-fade', hidden)).height,
      // What the native bars leave of the screen: the card fills it.
      StyleSheet.flatten(screen.getByTestId('review-screen').props.contentContainerStyle).minHeight,
    ];
    const { sizes, spacing } = tokens;

    const drawn = places();
    const bottom = 34 + 52 + spacing.sm;
    expect(drawn).toEqual([
      bottom,
      bottom + sizes.dockTile + spacing.xxl,
      window.height - 116 - 34,
    ]);
    await layOut('review-bar', { y: 1_000, height: 52 });
    expect(places()).toEqual(drawn);
  });

  test('A write that waits moves nothing', async () => {
    const proposed = aCategory(12, 'Balcon', { status: 'proposed', item_count: 1 });
    await setWindow({});
    const app = await showReview(aReview({ items: [helm()], proposed_categories: [proposed] }), {
      content: copyWithBlock({ categories: [...categories, proposed], items: [helm()] }),
    });
    /** What is in the flow of the page above the cards, by its text. */
    const above = () => {
      const [status] = screen.getAllByTestId('review-status', hidden);
      return [
        allTexts(within(status!).getByTestId('review-status-room', hidden)).map(textOf),
        styleOf(within(status!).getByTestId('review-status-pending', hidden)).position,
      ];
    };
    const before = above();
    const count = () => screen.getAllByTestId('review-status-room', hidden)[0];
    expect(count()).toHaveProp('accessibilityElementsHidden', false);
    const held = app.writes.hold();
    app.writes.answer(held.answer);

    await press(screen.getByRole('button', { name: 'Accepter Balcon' }));

    expect(screen.getByText('Envoi au serveur…')).toBeVisible();
    expect(above()).toEqual(before);
    expect(before[1]).toBe('absolute');
    // VoiceOver reads what is seen: not the count under it.
    expect(count()).toHaveProp('accessibilityElementsHidden', true);
    await act(async () => held.release(writeAnswers.ok({ ...proposed, status: 'active' })));
    await settle();
  });

  test('The row of categories stays over the fade', async () => {
    await show([helm(), tatin()]);
    const { background } = colors.light;
    /** What is drawn at the bottom of the screen, in order, then how high the fade is. */
    const drawn = () => {
      const found = screen.getAllByTestId(/^(review-screen|page-fade|category-dock)$/, hidden);
      const fade = styleOf(screen.getByTestId('page-fade', hidden));
      expect(fade.backgroundImage).toBe(
        `linear-gradient(to top, ${background} 34px, ${background}00)`,
      );
      return [found.map((node) => node.props.testID), fade.height];
    };
    const row = tokens.sizes.dockTile;
    const over = ['review-screen', 'page-fade', 'category-dock'];

    expect(drawn()).toEqual([over, 34 + 70 + row + tokens.spacing.xxl]);
    await pressCard('Bien rangé');
    expect(drawn()).toEqual([over, 34 + 70 + row + tokens.spacing.xxl]);
    await pressCard('Bien rangé');

    // It goes with the buttons, as high as it was.
    expect(screen.getByText('Tout est vu')).toBeVisible();
    const whole = 34 + 70 + row + tokens.spacing.xxl;
    expect(drawn()).toEqual([over, whole]);
    expect(styleOf(screen.getByTestId('page-fade', hidden)).transform).toEqual([
      { translateY: whole },
    ]);
    // It has no ground from side to side: each tile has its own.
    const { backgroundColor, borderTopWidth } = styleOf(dock()!);
    expect([backgroundColor, borderTopWidth]).toEqual([undefined, undefined]);
    const plates = screen.getAllByTestId('dock-plate', hidden);
    expect(plates.map((plate) => styleOf(plate).backgroundColor)).toEqual([background, background]);
    expect(raisedIn(dock()!)).toEqual([]);
  });

  test('is a picture: silent for VoiceOver, without touch, over nothing of the last lines', async () => {
    await show([helm(), tatin()]);

    expect(dock()).toHaveProp('accessibilityElementsHidden', true);
    expect(dock()).toHaveProp('pointerEvents', 'none');
    const { contentContainerStyle } = screen.getByTestId('review-screen').props;
    const { paddingBottom } = styleOf({ props: { style: contentContainerStyle } } as never);
    const { height, bottom } = styleOf(dock()!);
    // Above the bar, and the content scrolls clear of both.
    expect(Number(paddingBottom)).toBe(16 + 70 + Number(height));
    expect(Number(bottom)).toBeGreaterThanOrEqual(70);
    await press(screen.getByRole('button', { name: 'Liste' }));
    expect(dock()).toBeNull();
  });

  test('a review of proposals alone has no row, one of À trier keeps its room', async () => {
    const proposed = aCategory(12, 'Balcon', { status: 'proposed', item_count: 1 });
    await showReview(aReview({ proposed_categories: [proposed] }), {
      content: copyWithBlock({ categories: [...categories, proposed] }),
    });
    await layOut('card-deck', { y: 100, height: 800 });
    expect(dock()).toBeNull();
    await screen.unmount();

    // A category may be given to it from its card, which must not move then.
    await show([note()]);
    expect([dock() === null, tiles()]).toEqual([false, []]);
    const empty = places();
    await pressCard('Corriger');
    await settle();
    await move('Cuisine');
    await press(screen.getByRole('button', { name: 'Ranger dans Cuisine' }));
    expect([cardShown(), places()]).toEqual(['Note', empty]);
  });
});

/** Where the card in front starts from, sideways, as « Précédente » brings it back. */
function comesFrom(): number | undefined {
  const [slot] = inDeck()
    .getAllByTestId(/^card:/, hidden)
    .filter((node) => node.props.pointerEvents === 'auto');
  const steps = styleOf(slot!).transform as { translateX?: number }[];
  return steps.find(({ translateX }) => translateX !== undefined)?.translateX;
}
