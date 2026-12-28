// The title of a fiche that lifts, is written, then goes back (item-title design D6 to D9), on the app's real
// routes and the real engine of Reanimated. What it writes is in `title.test.tsx`.
import { DeviceEventEmitter, Dimensions, View } from 'react-native';

import { drawnStyle, givenAnimation } from '@/testing/motion';
// What moves here, before the app, whose test library puts the mock of Reanimated back for what is loaded
// after it.
import '@/features/fiche/editing/PassageLayer';
import '@/ui/art/MarginStroke';
import '@/ui/art/MascotPeek';
import '@/ui/motion/Entrance';
import '@/ui/motion/Rise';

import { act, fireEvent, screen, within } from 'expo-router/testing-library';

import {
  aFiche,
  FIVE,
  IPHONE,
  layOut,
  layOutBar,
  scrollTo,
} from '@/features/fiche/__fixtures__/ending';
import { openFiche } from '@/features/fiche/__fixtures__/fiche';
import {
  button,
  field,
  HIPPO,
  layer,
  MINE,
  mine,
  offline,
  openTitled,
  settleLayer,
  startWriting,
  stroke,
  titleHeading,
  titleShown,
  touchTitle,
  type,
} from '@/features/fiche/__fixtures__/titleChange';
import { setFontScale } from '@/features/library/__fixtures__/entries';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import {
  chooseFromMenu,
  goBack,
  inLibraryList,
  layOutFiche,
  moveKeyboard,
  press,
  settle,
  styleOf,
} from '@/testing/renderApp';
import { resetSettings, tellSetting } from '@/testing/settings';
import { movements, PEEK } from '@/ui/motion/movements';

jest.unmock('react-native-reanimated');

const hidden = { includeHiddenElements: true };
const advance = (ms: number) => act(async () => jest.advanceTimersByTime(ms));

type Box = { x: number; y: number; width: number; height: number };
const PLACE: Box = { x: 16, y: 320, width: 361, height: 41 };
/** Where iOS has the title of the fiche; every other view is at the corner of the screen. */
function placeTitle(box: Partial<Box> = {}): void {
  const place = { ...PLACE, ...box };
  jest
    .spyOn(
      (View as unknown as { prototype: { getBoundingClientRect: () => Box } }).prototype,
      'getBoundingClientRect',
    )
    .mockImplementation(function (this: { props?: { accessibilityRole?: string } }) {
      return this.props?.accessibilityRole === 'header'
        ? place
        : { x: 0, y: 0, width: 0, height: 0 };
    });
}

const card = () => screen.getByTestId('lifted-passage', hidden);
/** Where the text of the card is on the screen, and how large it is. */
function cardNow(): { y: number; scale: number; shadow: number; veil: number } {
  const [{ translateY }, { scale }] = drawnStyle(card()).transform as unknown as [
    { translateY: number },
    { scale: number },
  ];
  return {
    // Its padding is around the text.
    y: Number(styleOf(card()).top) + Number(styleOf(card()).paddingVertical) + translateY,
    scale,
    shadow: Number(drawnStyle(screen.getByTestId('lifted-passage-ground', hidden)).opacity),
    veil: Number(drawnStyle(screen.getByTestId('passage-veil', hidden)).opacity),
  };
}
/** How much larger one of the width of the page is, lifted. */
const LARGER = 1 + 4 / (PLACE.width + 16);
/** Until what goes back leaves: once iOS has let the keyboard go. */
const FRAMES = 40;
const pill = () => screen.queryByTestId('passage-actions', hidden);
/** How far over its place what goes with the keyboard is. */
const barRise = (testID = 'edit-bar-keyboard') =>
  0 - Number(drawnStyle(screen.getByTestId(testID, hidden)).transform![0]!.translateY);
const mascots = () => screen.queryAllByTestId('mascot-peek', hidden);
const mascotAbove = () =>
  PEEK.frame -
  Number(drawnStyle(screen.getByTestId('mascot-peeking', hidden)).transform![0]!.translateY);
const strokeDrawn = () => {
  const [step] = drawnStyle(within(stroke()!).getByTestId('margin-stroke-frame', hidden))
    .transform as unknown as [{ translateY: string }];
  return 1 + parseFloat(step.translateY) / 100;
};
/** iOS lays out « C'est bon », which the mascot comes from behind. */
const layOutKeep = () =>
  fireEvent(button("C'est bon"), 'layout', {
    nativeEvent: { layout: { x: 180, y: 0, width: 181, height: 52 } },
  });

async function open(...asked: Parameters<typeof openTitled>) {
  const app = await openTitled(...asked);
  await layOutFiche({ templateBottom: 3_000, titleBottom: 361, ...IPHONE });
  return app;
}
const window = Dimensions.get('window');

beforeEach(async () => {
  resetSettings();
  await setFontScale(1);
  await act(async () =>
    Dimensions.set({ window: { ...window, height: IPHONE.height, fontScale: 1 } }),
  );
  placeTitle();
});

afterEach(async () => {
  await act(async () => Dimensions.set({ window }));
  jest.restoreAllMocks();
  await tearDown();
});

describe('A passage lifts from its very place, and goes back to it', () => {
  test('its size and its shadow alone change, in the time of what comes in', async () => {
    await open();
    await fireEvent.press(within(titleHeading()).getByText(HIPPO));

    expect(cardNow()).toEqual({ y: PLACE.y, scale: 1, shadow: 0, veil: 0 });
    expect(styleOf(card())).toMatchObject({ left: PLACE.x - 8, width: PLACE.width + 16 });
    // The title of the fiche has left it its place in the same turn.
    expect(styleOf(titleHeading()).opacity).toBe(0);

    await advance(60);
    expect(cardNow().scale).toBeGreaterThan(1.005);
    await advance(movements.enter.duration);
    // As wide as the page, by two points on each side.
    expect(cardNow()).toEqual({ y: PLACE.y, scale: LARGER, shadow: 1, veil: 0.68 });

    // The fiche moved meanwhile: it goes where its title is now.
    placeTitle({ y: 290 });
    await fireEvent.press(button('Fermer'));
    await advance(FRAMES + movements.enter.duration);
    expect(cardNow()).toEqual({ y: 290, scale: 1, shadow: 0, veil: 0 });
    expect(layer()!.props.pointerEvents).toBe('none');
    await settleLayer();
    expect(layer()).toBeNull();
    expect(styleOf(titleHeading()).opacity).toBe(1);
  });

  test('one half under the bar of iOS comes down from it', async () => {
    await open();
    placeTitle({ y: 80 });
    await touchTitle();
    await settle();
    expect(cardNow().y).toBe(IPHONE.headerHeight + 8 + 7);
  });

  test('one scrolled far away comes from right above the screen', async () => {
    await open();
    placeTitle({ y: -2_400 });
    await chooseFromMenu('Modifier le titre');
    expect(Number(styleOf(card()).top)).toBeGreaterThan(-PLACE.height - 80);
    await settle();
    expect(cardNow().y).toBe(IPHONE.headerHeight + 8 + 7);
  });

  test('what can be done with it comes out of the card, where there is room', async () => {
    await open();
    await touchTitle();
    expect(styleOf(pill()!).transformOrigin).toBe('50% 0%');
    expect(Number(styleOf(pill()!).top)).toBeGreaterThan(PLACE.y + PLACE.height);
    expect(givenAnimation(pill()!)).toMatchObject({
      animationName: { from: { transform: [{ scale: 0.05 }] } },
      animationDuration: movements.enter.duration,
    });
    // iOS draws no glass under an opacity.
    for (let view = within(pill()!).getByTestId('glass').parent; view; view = view.parent) {
      expect(drawnStyle(view).opacity ?? 1).toBe(1);
    }
    await press(button('Modifier'));
    await settle();
    expect(pill()).toBeNull();

    await press(button('Annuler'));
    await settleLayer();
    placeTitle({ y: 560, height: 220 });
    await touchTitle();
    expect(styleOf(pill()!).transformOrigin).toBe('50% 100%');
    // From its bottom: how high it is, iOS alone knows.
    expect(IPHONE.height - Number(styleOf(pill()!).bottom)).toBeLessThan(560);
  });

  test('what Hippo had written lies over a card that leaves it too little room', async () => {
    // Room for « Modifier » under it, not for two rows.
    const tall = { y: 140, height: 590 };
    await open(mine);
    placeTitle(tall);
    await touchTitle();
    expect(styleOf(pill()!).transformOrigin).toBe('50% 100%');
    expect(IPHONE.height - Number(styleOf(pill()!).bottom)).toBeGreaterThan(tall.y + tall.height);

    await press(button('Remettre'));
    await settleLayer();
    await touchTitle();
    expect(styleOf(pill()!).transformOrigin).toBe('50% 0%');
  });

  test('the accents of its first capitals are not cut in its field', async () => {
    await open();
    await startWriting();
    const room = Number(styleOf(field()!).paddingTop);
    expect(room).toBeGreaterThan(0);
    expect(styleOf(field()!).marginTop).toBe(0);
    expect(styleOf(screen.getByTestId('passage-field-frame', hidden))).toMatchObject({
      marginTop: -room,
      overflow: 'hidden',
    });
  });
});

describe('The keyboard, the bar and the card move together', () => {
  const HEIGHT = 336;
  const rise = (height: number, duration = 380) =>
    act(async () => {
      DeviceEventEmitter.emit('keyboardWillChangeFrame', {
        duration,
        easing: 'keyboard',
        endCoordinates: { screenX: 0, screenY: IPHONE.height - height, width: 400, height: HEIGHT },
      });
    });

  test('in the time iOS gives, all along the way', async () => {
    await open();
    // At the lowest it can be.
    placeTitle({ y: 800 });
    await startWriting();
    await layOutKeep();
    await settle();
    const [before, rest] = [cardNow().y, barRise()];
    expect(rest).toBe(0);

    await rise(HEIGHT);
    let last = 0;
    for (let spent = 0; spent < 380; spent += 40) {
      await advance(40);
      const up = barRise();
      expect(up).toBeGreaterThanOrEqual(last);
      expect(barRise('edit-mascot')).toBe(up);
      last = up;
    }
    // 8 points over the keyboard; the bar stood on the home indicator.
    expect(last).toBeCloseTo(HEIGHT + 8 - IPHONE.tabBarHeight, 5);
    // As much for the card, whose place is under the keyboard.
    expect(before - cardNow().y).toBeCloseTo(last, 5);

    await rise(0);
    await advance(400);
    expect(barRise()).toBe(0);
  });

  test('a title that nothing covers stays where it is', async () => {
    await open();
    await startWriting();
    await settle();
    await moveKeyboard(HEIGHT);
    await settle();
    expect(cardNow().y).toBe(PLACE.y);
  });

  test('a long title scrolls in its field, between the two', async () => {
    await open();
    placeTitle({ y: 200, height: 900 });
    await startWriting();
    await moveKeyboard(HEIGHT);
    await settle();
    const { maxHeight } = styleOf(field()!);
    const [top, bar] = [cardNow().y, IPHONE.height - HEIGHT - 8 - 52];
    expect(top).toBe(IPHONE.headerHeight + 8 + 7);
    expect(top + Number(maxHeight)).toBeLessThan(bar);
    expect(top + Number(maxHeight)).toBeGreaterThan(bar - 40);
  });
});

describe('A title just kept goes back once the fiche shows it', () => {
  test('what the new words push moves under the veil', async () => {
    const app = await open();
    await startWriting();
    await settle(1_100);
    await type(MINE);
    // The fiche cannot be read again: it is waited for, not for ever.
    app.breakCopy(true);
    await press(button("C'est bon"));
    await advance(300);
    expect(cardNow()).toMatchObject({ scale: LARGER, veil: 0.68 });
    expect(field()).toBeNull();
    expect(within(layer()!).getByText(MINE, hidden)).toBeTruthy();

    await advance(200);
    await advance(FRAMES + movements.enter.duration / 2);
    expect(cardNow().scale).toBeLessThan(LARGER);
    expect(cardNow().veil).toBeLessThan(0.68);
    await settleLayer();
    expect(layer()).toBeNull();
  });
});

describe('The mascot', () => {
  test('looks over « C’est bon » while one writes, and jumps once the title is kept', async () => {
    await open();
    await startWriting();
    await layOutKeep();
    await settle(1_100);
    expect(mascots()).toHaveLength(1);
    expect(mascotAbove()).toBeCloseTo(PEEK.eyes, 5);

    await type(MINE);
    await press(button("C'est bon"));
    await advance(160);
    expect(mascotAbove()).toBeGreaterThan(PEEK.whole);
    expect(screen.getAllByTestId('peek-bubbles', hidden).length).toBeGreaterThan(0);
    // The bar still hides where it is cut.
    const down = () => {
      const [step] = styleOf(screen.getByTestId('edit-bar-way', hidden)).transform as [
        { translateY: number },
      ];
      return step.translateY;
    };
    expect(down()).toBe(0);

    await settleLayer();
    expect(mascots()).toEqual([]);
    expect(layer()).toBeNull();
  });

  test('never with the one of the end of the fiche', async () => {
    await openFiche([aFiche(FIVE)], offline);
    const end = await layOut();
    await layOutBar('fiche-reading-bar', 52);
    await scrollTo(end - 700);
    await settle(3_000);
    expect(mascots()).toHaveLength(1);

    await chooseFromMenu('Modifier le titre');
    await layOutKeep();
    const seen: number[] = [];
    for (let spent = 0; spent < 1_400; spent += 40) {
      await advance(40);
      seen.push(mascots().length);
    }
    expect(Math.max(...seen)).toBe(1);
    expect(within(layer()!).getByTestId('mascot-peek', hidden)).toBeTruthy();

    await press(button('Annuler'));
    for (let spent = 0; spent < 1_400; spent += 40) {
      await advance(40);
      expect(mascots().length).toBeLessThanOrEqual(1);
    }
    // Back with its button, to its eyes.
    expect(mascots()).toHaveLength(1);
    expect(mascotAbove()).toBeCloseTo(PEEK.eyes, 0);
  });

  test('stays away from a title that leaves no room for its eyes over the bar', async () => {
    placeTitle({ height: 560 });
    await open();
    await startWriting();
    await layOutKeep();
    await moveKeyboard(336);
    await settle(1_100);
    expect(mascots()).toEqual([]);

    // Nor to jump once it is kept.
    await type(MINE);
    await press(button("C'est bon"));
    await advance(160);
    expect(mascots()).toEqual([]);
    await settleLayer();
    expect(layer()).toBeNull();
  });

  test('does not come at the accessibility text sizes', async () => {
    await open();
    await setFontScale(2);
    await settle();
    placeTitle({ height: 120 });
    await startWriting();
    await layOutKeep();
    await settle(1_000);
    expect(mascots()).toEqual([]);
    await type(MINE);
    await press(button("C'est bon"));
    await settleLayer();
    expect(titleShown()).toBe(MINE);
    expect(layer()).toBeNull();
  });
});

describe('The stroke in the margin', () => {
  test('The stroke is drawn once', async () => {
    await open();
    await startWriting();
    await type(MINE);
    await press(button("C'est bon"));
    // The title lands first.
    await advance(100);
    expect(strokeDrawn()).toBe(0);
    const way: number[] = [];
    for (let spent = 0; spent < 1_000; spent += 50) {
      await advance(50);
      way.push(strokeDrawn());
    }
    expect(way).toEqual(way.toSorted((one, other) => one - other));
    expect(way.filter((part) => part > 0 && part < 1).length).toBeGreaterThan(8);
    expect(way.at(-1)).toBe(1);

    await goBack();
    await press(inLibraryList().getByRole('button', { name: new RegExp(`^${MINE}`) }));
    expect(strokeDrawn()).toBe(1);
  });

  test('of a title changed another day is simply there', async () => {
    await open(mine);
    expect(strokeDrawn()).toBe(1);
  });
});

test('Reduced motion', async () => {
  await open();
  await act(async () => tellSetting('reduceMotionChanged', true));
  await fireEvent.press(within(titleHeading()).getByText(HIPPO));
  // At its place at once, and only what fades does.
  expect(cardNow()).toMatchObject({ scale: LARGER, veil: 0 });
  expect(givenAnimation(pill()!)).toBeNull();
  await advance(movements.fade.duration);
  expect(cardNow().veil).toBe(0.68);

  await press(button('Modifier'));
  await layOutKeep();
  expect(givenAnimation(screen.getByTestId('edit-bar', hidden))).toBeNull();
  await moveKeyboard(336);
  expect(barRise()).toBe(336 + 8 - IPHONE.tabBarHeight);
  await settle(1_000);
  expect(mascots()).toEqual([]);

  await type(MINE);
  await press(button("C'est bon"));
  expect(strokeDrawn()).toBe(1);
  await settleLayer();
  expect(layer()).toBeNull();
  expect(titleShown()).toBe(MINE);
});
