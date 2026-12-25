// The row of the categories the cards go to (review-deck design D10), on the app's real routes. The
// flight itself is proven on the brick (`ui/motion/CardDeck.test.tsx`).
import { act, fireEvent, screen, within } from 'expo-router/testing-library';
import { Dimensions, StyleSheet } from 'react-native';

import { toastBottom, toastText } from '@/features/edition/__fixtures__/edition';
import { aCategory, anItem, type Item } from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { letGo, moveCard, takeCard } from '@/testing/pan';
import {
  allTexts,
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
import { aReview } from '@/testing/review';
import { contrast } from '@/ui/colour';
import tokens from '@/ui/theme/tokens.json';

import {
  at,
  cardShown,
  chooseCategory,
  copyWithBlock,
  itemCard,
  pressCard,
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
    .getAllByTestId(/^dock-tile:/, hidden)
    .map((tile) => [
      Number(String(tile.props.testID).split(':')[1]),
      allTexts(tile)
        .map((node) => textOf(node))
        .join(''),
    ]);

describe('A card passed goes to its category', () => {
  test('The row counts the cards passed by root category', async () => {
    await show([note(), helm(), tatin()]);
    expect(tiles()).toEqual([
      [TECH, '0'],
      [CUISINE, '0'],
    ]);

    await pressCard('Bien rangé');
    await pressCard('Bien rangé');

    expect(cardShown()).toBe('Tarte tatin');
    expect(tiles()).toEqual([
      [TECH, '1'],
      [CUISINE, '0'],
    ]);
  });

  test('Précédente takes the card back from its category', async () => {
    await show([helm(), tatin()]);
    await pressCard('Bien rangé');
    expect(tiles()[0]).toEqual([TECH, '1']);

    await pressCard('Précédente');

    expect(cardShown()).toBe('Helm');
    expect(tiles()[0]).toEqual([TECH, '0']);
  });

  test('a card goes to the tile of its item and back, by the right from À trier', async () => {
    await show([note(), helm(), tatin()]);
    /** Where the card shown starts from, sideways, when « Précédente » brings it back. */
    const comesFrom = async () => {
      await fireEvent.press(screen.getByRole('button', { name: 'Précédente' }));
      const [slot] = screen
        .getAllByTestId(/^card:/, hidden)
        .filter((node) => node.props.pointerEvents === 'auto');
      const steps = styleOf(slot!).transform as { translateX?: number }[];
      await settle();
      return steps.find(({ translateX }) => translateX !== undefined)?.translateX;
    };
    for (let card = 0; card < 3; card += 1) {
      await pressCard('Bien rangé');
    }

    // Two tiles of 56 points, in the middle of the width: Tech, then Cuisine.
    expect([cardShown(), await comesFrom()]).toEqual([null, 28]);
    expect([cardShown(), await comesFrom()]).toEqual(['Tarte tatin', -28]);
    expect([cardShown(), await comesFrom()]).toEqual(['Helm', window.width * 1.15]);
  });

  test('A corrected item goes to its new category', async () => {
    const app = await show([helm(), tatin()]);
    // Without network, it is shown as corrected at once.
    app.writes.networkOff = true;
    app.server.fallback = () => answers.noAnswer();
    await pressCard('Corriger');
    await settle();
    await chooseCategory('Kubernetes', 'Cuisine');

    await pressCard('Bien rangé');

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

  test('the row stays with the last page, then has every card', async () => {
    await show([helm(), tatin()]);
    for (let card = 0; card < 2; card += 1) {
      await takeCard(0.5);
      await letGo();
    }
    await settle();

    expect(screen.getByText('Tout est vu')).toBeVisible();
    expect(tiles()).toEqual([
      [TECH, '1'],
      [CUISINE, '1'],
    ]);
  });

  test('the message of a filing stands above the row, on the cards and on the last page', async () => {
    await show([helm(), tatin()]);
    await press(itemCard()!);
    await settle();
    await press(screen.getByRole('button', { name: /^Ranger, / }));
    await settle();
    await press(screen.getByRole('checkbox', { name: /^Jardin/ }));
    await settle();
    await press(screen.getByRole('button', { name: 'OK' }));
    await press(
      within(screen.getByTestId('fiche-review-bar')).getByRole('button', { name: 'Bien rangé' }),
    );
    await settle();
    await endTransition();

    // The home indicator and the usual gap, without room for the tabs, then the buttons and the row.
    const usual = 34 + tokens.spacing.sm;
    expect([cardShown(), tiles().length]).toEqual(['Tarte tatin', 2]);
    expect(toastText()).toMatch(/^Rangé dans /);
    expect(toastBottom()).toBe(usual + 70 + tokens.sizes.dockTile);

    await pressCard('Bien rangé');
    expect(screen.getByText('Tout est vu')).toBeVisible();
    expect(toastBottom()).toBe(usual + tokens.sizes.dockTile);
  });

  test('The tile a card would go to stands out', async () => {
    await show([note(), helm(), tatin()]);
    /** Each tile: the colour of its edge, how much its icon is seen, the colour of its number. */
    const looks = () =>
      [TECH, CUISINE].map((id) => {
        const tile = within(screen.getByTestId(`dock-tile:${id}`, hidden));
        return [
          styleOf(tile.getByTestId('dock-plate', hidden)).borderColor,
          styleOf(tile.getByTestId('dock-icon', hidden)).opacity,
          styleOf(tile.getByText(/^\d+$/, hidden)).color,
        ];
      });
    const { accent, background, text, textMuted } = colors.light;
    const usual = [background, 1, textMuted];
    // An item of À trier has no tile.
    await takeCard(0.4);
    expect(looks()).toEqual([usual, usual]);
    await letGo();
    await settle();

    await takeCard(0.3);
    expect(looks()).toEqual([usual, usual]);
    await moveCard(0.34);
    expect(looks()).toEqual([
      [accent, 1, text],
      [background, 0.5, textMuted],
    ]);
    // Let go on its way back: `CardDeck.test.tsx` proves that crossing the third again is enough.
    await letGo(-900);
    expect(looks()).toEqual([usual, usual]);

    // On the way to its tile, then no more.
    await takeCard(0.4);
    await letGo();
    expect(looks()[0]).toEqual([accent, 1, text]);
    await settle();
    expect(looks()).toEqual([[background, 1, text], usual]);

    // « Corriger » sends the card nowhere.
    await takeCard(-0.4);
    expect(looks()).toEqual([[background, 1, text], usual]);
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

    // On the last page, behind the row alone.
    expect(screen.getByText('Tout est vu')).toBeVisible();
    expect(drawn()).toEqual([over, 34 + row + tokens.spacing.xxl]);
    // It has no ground from side to side: each tile has its own.
    const { backgroundColor, borderTopWidth } = styleOf(dock()!);
    expect([backgroundColor, borderTopWidth]).toEqual([undefined, undefined]);
    const plates = screen.getAllByTestId('dock-plate', hidden);
    expect(plates.map((plate) => styleOf(plate).backgroundColor)).toEqual([background, background]);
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
    await press(screen.getByRole('button', { name: 'Tout voir' }));
    expect(dock()).toBeNull();
  });

  test('a review of proposals and of À trier has no row', async () => {
    await show([note()]);

    expect(dock()).toBeNull();
  });
});
