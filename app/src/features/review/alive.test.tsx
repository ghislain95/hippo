// What is alive in the review (filing-sheet, « What stays alive »): nothing of it leaves. On the app's
// real routes and on the real engine of Reanimated; each movement is proven whole on its brick.
import { impactAsync, notificationAsync } from 'expo-haptics';
import { AccessibilityInfo, Dimensions } from 'react-native';

import { drawnStyle, givenAnimation, resetReducedMotion } from '@/testing/motion';
// What moves here and on Aujourd'hui, under the review, before the app, whose test library puts the mock
// of Reanimated back for what is loaded after it.
import '@/features/today/scene/SceneStrip';
import '@/features/today/scene/TodayScene';
import '@/features/today/usePageScroll';
import '@/ui/art/InkStroke';
import '@/ui/art/InkThread';
import '@/ui/motion/ElasticReveal';
import '@/ui/motion/Arrival';
import '@/ui/motion/CardDeck';
import '@/ui/motion/Dimmed';
import '@/ui/motion/Entrance';
import '@/ui/motion/Grown';
import '@/ui/motion/HeldLight';
import '@/ui/motion/InkSpread';
import '@/ui/motion/Pressable';
import '@/ui/motion/RollingNumber';
import '@/ui/motion/Slide';
import '@/ui/motion/Swell';
import '@/ui/motion/TrackedScrollView';
import '@/ui/Screen';

import { act, fireEvent, screen, within } from 'expo-router/testing-library';
import { following } from '@/features/classification/__fixtures__/followedItem';
import {
  button,
  createLabel,
  field,
  kind,
  move,
} from '@/features/classification/sheet/__fixtures__/filingSheet';
import { aCategory, anItem, type Item } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { letGo, moveCard, takeCard } from '@/testing/pan';
import { holdPress, takeByScroll } from '@/testing/press';
import { allTexts, press, setSafeArea, settle, styleOf, textOf } from '@/testing/renderApp';
import { aReview } from '@/testing/review';
import { mascotsIn } from '@/ui/__fixtures__/state';
import { LANDS_MS, movements } from '@/ui/motion/movements';

import { at, cardShown, copyWithBlock, pressCard, showReview, today } from './__fixtures__/review';

jest.unmock('react-native-reanimated');
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(async () => undefined),
  ImpactFeedbackStyle: { Light: 'light' },
  notificationAsync: jest.fn(async () => undefined),
  NotificationFeedbackType: { Success: 'success' },
}));

const hidden = { includeHiddenElements: true };
const window = Dimensions.get('window');
const setWindow = (next: typeof window) => act(async () => Dimensions.set({ window: next }));
/** How many times the iPhone vibrated: at a threshold, then for what was finished. */
const vibrations = () =>
  [impactAsync, notificationAsync].map((vibrate) => jest.mocked(vibrate).mock.calls.length);

beforeEach(async () => {
  resetReducedMotion();
  jest.mocked(impactAsync).mockClear();
  jest.mocked(notificationAsync).mockClear();
  await setWindow({ ...window, fontScale: 1 });
});

afterEach(async () => {
  jest.restoreAllMocks();
  await setWindow(window);
  await tearDown();
});

const [TECH, KUBERNETES, CUISINE, JARDIN] = [3, 7, 9, 5];
const filed = (title: string, category_id: number): Item =>
  anItem({ title, status: 'analyzed', category_id, analyzed_at: at('02:00') });

/** The places iOS gives to the cards and to their buttons. */
async function layOut(): Promise<void> {
  await setSafeArea({ bottom: 34, height: window.height });
  for (const [testID, y, height] of [
    ['review-bar', 1_000, 52],
    ['card-deck', 100, 800],
  ] as const) {
    await fireEvent(screen.getByTestId(testID, hidden), 'layout', {
      nativeEvent: { layout: { x: 0, y, width: window.width - 32, height } },
    });
  }
}

/** The review of Helm, in Tech, then Tarte tatin, in Cuisine. */
async function show(): Promise<{ helm: Item; tatin: Item }> {
  const [helm, tatin] = [filed('Helm', KUBERNETES), filed('Tarte tatin', CUISINE)];
  await showReview(aReview({ items: [helm, tatin] }), {
    content: copyWithBlock({
      categories: [
        aCategory(TECH, 'Tech', { position: 0 }),
        aCategory(KUBERNETES, 'Kubernetes', { parent_id: TECH }),
        aCategory(CUISINE, 'Cuisine', { position: 1 }),
        aCategory(JARDIN, 'Jardin', { position: 2 }),
      ],
      items: [helm, tatin],
    }),
    ...following(tatin),
  });
  await layOut();
  return { helm, tatin };
}

type Host = ReturnType<typeof screen.getByTestId>;

/** Where an element is and how large, all the steps of its transform together. */
function look(element: Host) {
  const { opacity = 1, transform = [] } = drawnStyle(element);
  const sum = (name: string) => transform.reduce((total, step) => total + (step[name] ?? 0), 0);
  const scale = transform.reduce((product, step) => product * (step.scale ?? 1), 1);
  return { x: sum('translateX'), y: sum('translateY'), scale, opacity };
}

const cardOf = ({ id }: Item) => screen.queryByTestId(`card:item:${id}`, hidden);
const tileOf = (id: number) => screen.queryByTestId(`dock-tile:${id}`, hidden);
const inTile = (id: number, testID: string) => within(tileOf(id)!).getByTestId(testID, hidden);
/** The number of a tile, under the digits that roll over it. */
const countOf = (id: number) => textOf(allTexts(inTile(id, 'dock-count'))[0]!);
/** How a tile slides to its place, as the real engine was given it. */
const slides = (id: number) => {
  const { transform, transitionProperty, transitionDuration } = Object.assign(
    {},
    ...[tileOf(id)!.props.jestInlineStyle as object[]].flat(3),
  ) as Record<string, unknown>;
  return { transform, transitionProperty, transitionDuration };
};

/** What is drawn of the card and of its tile, 20 ms apart, until the card is gone. */
async function flight(card: Item, tile: number) {
  const steps: { card: ReturnType<typeof look>; tile: number }[] = [];
  for (let shown = cardOf(card); shown !== null; shown = cardOf(card)) {
    steps.push({ card: look(shown), tile: look(inTile(tile, 'dock-swell')).scale });
    await settle(20);
  }
  return steps;
}

/** The digits on their way in `root`: those that leave, then those that come, with how far they are. */
const rolling = (root: Host) =>
  within(root)
    .queryAllByTestId(/^digit-/, hidden)
    .map((digit) => {
      const [{ translateY }] = drawnStyle(digit).transform as [{ translateY: unknown }];
      return [digit.props.testID, Number.parseFloat(String(translateY)) / 100 + 0];
    });
const place = () => screen.getByTestId('review-place');

describe('A card passed goes to its category, shown once it received one', () => {
  test('What was alive in the review still is', async () => {
    const { helm, tatin } = await show();
    const behind = look(cardOf(tatin)!);
    expect(behind.scale).toBeLessThan(1);

    // The next card rises with the finger, and the iPhone vibrates at the threshold.
    await takeCard(0.2);
    const halfway = look(cardOf(tatin)!);
    expect(halfway.scale).toBeGreaterThan(behind.scale);
    expect([halfway.scale < 1, vibrations()]).toEqual([true, [0, 0]]);
    await moveCard(0.34);
    expect(look(cardOf(tatin)!)).toMatchObject({ y: 0, scale: 1 });
    expect(vibrations()).toEqual([1, 0]);
    // Held, it leans, in the light of the finger.
    await settle(40);
    const [lean] = within(cardOf(helm)!).getAllByTestId('card-lean', hidden);
    expect(drawnStyle(lean!).transform).toContainEqual({ perspective: 900 });
    const [light] = within(cardOf(helm)!).getAllByTestId('held-light', hidden);
    expect(drawnStyle(light!).opacity).toBeGreaterThan(0);
    // Its word says what the card does, and its category comes at once.
    const [word] = within(cardOf(helm)!).getAllByTestId('card-word:right', hidden);
    expect(drawnStyle(word!).opacity).toBe(1);
    expect(givenAnimation(inTile(TECH, 'dock-arrival'))).toMatchObject({ animationDelay: 0 });

    // The card flies to it, smaller and smaller; it grows as the card lands.
    await letGo();
    // The ink of its category is ready to spread there, and the place rolls to the next one.
    expect(inTile(TECH, 'ink-spread')).toBeOnTheScreen();
    expect(rolling(place())).toEqual([
      ['digit-leaves:1', 0],
      ['digit-comes:2', 1],
    ]);
    const thrown = await flight(helm, TECH);
    const landed = thrown.at(-1)!;
    expect(thrown[0]!.card.scale).toBeGreaterThan(0.9);
    expect(landed.card.scale).toBeLessThan(0.1);
    expect(Math.abs(landed.card.x - look(tileOf(TECH)!).x)).toBeLessThan(5);
    expect(landed.card.y).toBeGreaterThan(900);
    expect(thrown[0]!.tile).toBe(1);
    expect(landed.tile).toBeGreaterThan(1.1);
    await settle();
    expect(cardShown()).toBe('Tarte tatin');

    // Filed from its sheet, the second one does the same by itself.
    await pressCard('Corriger');
    await settle();
    await move('Jardin');
    await fireEvent.press(button('Ranger dans Jardin'));
    while (tileOf(JARDIN) === null) {
      await settle(20);
    }
    const alone = await flight(tatin, JARDIN);
    expect(alone.at(-1)!.card.scale).toBeLessThan(0.1);
    expect(Math.abs(alone.at(-1)!.card.x - look(tileOf(JARDIN)!).x)).toBeLessThan(5);
    // It had none: its category comes as it lands, and the other makes room.
    const { animationDelay, animationName } = givenAnimation(inTile(JARDIN, 'dock-arrival'))!;
    expect(animationName).toMatchObject({ from: { opacity: 0 }, to: { opacity: 1 } });
    expect(Number(animationDelay)).toBeGreaterThan(100);
    expect(Number(animationDelay)).toBeLessThan(movements.leave.duration);
    expect([slides(TECH), slides(JARDIN).transform]).toEqual([
      {
        transform: [{ translateX: -28 }],
        transitionProperty: 'transform',
        transitionDuration: movements.leave.duration,
      },
      [{ translateX: 28 }],
    ]);

    // The last page: the night, the mascot awake on it before it falls asleep, and one vibration.
    expect(screen.getByTestId('review-night', hidden)).toBeOnTheScreen();
    expect(today().getByText('Tout est vu')).toBeVisible();
    expect(mascotsIn(within(screen.getByTestId('review-screen')))).toMatchObject([
      { pose: 'awake' },
      { pose: 'asleep' },
    ]);
    expect(styleOf(screen.getByTestId('night-asleep', hidden)).opacity).toBe(0);
    expect(givenAnimation(screen.getByTestId('end:title', hidden))).toMatchObject({
      animationName: { from: { opacity: 0 }, to: { opacity: 1 } },
    });
    expect(vibrations()).toEqual([1, 1]);
  });

  test('the row shown again with its categories does not bring them in a second time', async () => {
    await show();
    await pressCard('Bien rangé');
    await settle();
    expect(givenAnimation(inTile(TECH, 'dock-arrival'))).not.toBeNull();

    await press(screen.getByRole('button', { name: 'Tout voir' }));
    await press(screen.getByRole('button', { name: 'En cartes' }));
    await layOut();

    expect(givenAnimation(inTile(TECH, 'dock-arrival'))).toBeNull();
  });

  test('With reduced motion a category is there at once', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    await show();

    await pressCard('Bien rangé');
    expect(look(tileOf(TECH)!).x).toBe(0);
    expect(givenAnimation(inTile(TECH, 'dock-arrival'))).toBeNull();
    await settle();
    await pressCard('Bien rangé');

    // Nothing grows, and the one there before is at its new place without going to it.
    expect([look(tileOf(TECH)!).x, look(tileOf(CUISINE)!).x]).toEqual([-28, 28]);
    expect(slides(TECH).transitionProperty).toBeUndefined();
    for (const id of [TECH, CUISINE]) {
      expect(givenAnimation(inTile(id, 'dock-arrival'))).toBeNull();
    }
    for (let ms = 0; ms < 400; ms += 40) {
      expect(look(inTile(CUISINE, 'dock-swell')).scale).toBe(1);
      expect(look(inTile(CUISINE, 'dock-plate')).scale).toBe(1);
      expect(screen.queryByTestId(/^(ink-spread|rolling-digits)$/, hidden)).toBeNull();
      await settle(40);
    }
  });
});

describe('The place of the card and the counts roll', () => {
  const pressed = (name: string) => fireEvent.press(screen.getByRole('button', { name }));

  test('The place rolls from a card to the next', async () => {
    const items = Array.from({ length: 12 }, (_, index) => filed(`Élément ${index + 1}`, CUISINE));
    await showReview(aReview({ items }), {
      content: copyWithBlock({ categories: [aCategory(CUISINE, 'Cuisine')], items }),
    });
    for (let card = 0; card < 8; card += 1) {
      await pressCard('Bien rangé');
    }
    await settle(1_000);
    expect([textOf(place()), rolling(place())]).toEqual(['9 sur 12', []]);

    await pressed('Bien rangé');
    expect(screen.getByText('10 sur 12')).toBeVisible();
    expect(rolling(place())).toEqual([
      ['digit-leaves:9', 0],
      ['digit-comes:0', 1],
      ['digit-comes:1', 1],
    ]);
    await settle(1_000);
    expect(rolling(place())).toEqual([]);

    await pressed('Précédente');
    expect(screen.getByText('9 sur 12')).toBeVisible();
    expect(rolling(place())).toEqual([
      ['digit-leaves:0', 0],
      ['digit-comes:9', -1],
    ]);
    await settle(1_000);
  });

  test('The count of a category rolls as the card lands', async () => {
    const items = ['Helm', 'Argo', 'Flux'].map((title) => filed(title, TECH));
    await showReview(aReview({ items }), {
      content: copyWithBlock({ categories: [aCategory(TECH, 'Tech')], items }),
    });
    await layOut();
    await pressCard('Bien rangé');
    await settle(1_000);

    await pressed('Bien rangé');
    expect(countOf(TECH)).toBe('2');
    await settle(LANDS_MS - 16);
    expect(rolling(tileOf(TECH)!)).toEqual([
      ['digit-leaves:1', 0],
      ['digit-comes:2', 1],
    ]);
    await settle(movements.leave.duration - LANDS_MS);
    const [[, left]] = rolling(tileOf(TECH)!) as [[string, number]];
    expect(left).toBeLessThan(-0.3);
    await settle(1_000);
    expect(rolling(tileOf(TECH)!)).toEqual([]);
  });
});

test('The ink of a category spreads as a card lands', async () => {
  const items = ['Helm', 'Argo', 'Flux'].map((title) => filed(title, TECH));
  await showReview(aReview({ items }), {
    content: copyWithBlock({ categories: [aCategory(TECH, 'Tech')], items }),
  });
  await layOut();
  const ink = () => within(tileOf(TECH)!).queryByTestId('ink-spread-circle', hidden);
  /** From when to when the ink is seen, in ms after the card was passed. */
  const spreads = () => {
    const { animationDelay, animationDuration, animationName } = givenAnimation(ink()!)!;
    expect(animationName).toMatchObject({ from: { opacity: 0.5 }, to: { opacity: 0 } });
    expect(drawnStyle(ink()!).opacity).toBe(0);
    return [animationDelay, Number(animationDelay) + Number(animationDuration)];
  };
  // The tile comes with its first card, then receives another.
  for (const card of ['Helm', 'Argo']) {
    expect(cardShown()).toBe(card);
    await fireEvent.press(screen.getByRole('button', { name: 'Bien rangé' }));
    expect(spreads()).toEqual([LANDS_MS, LANDS_MS + movements.ring.duration]);
    await settle(LANDS_MS + movements.ring.duration + 16);
    expect(ink()).toBeNull();
  }

  await fireEvent.press(screen.getByRole('button', { name: 'Précédente' }));
  expect([countOf(TECH), ink()]).toEqual(['1', null]);
  await settle();

  // Taken back before the ink has spread: no ink for a card that is not there.
  await fireEvent.press(screen.getByRole('button', { name: 'Bien rangé' }));
  await settle(100);
  expect(ink()).not.toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Précédente' }));
  expect(ink()).toBeNull();
  await settle(1_000);
  expect(ink()).toBeNull();
});

test('the mascot is asleep on « Rien de neuf » too', async () => {
  await showReview(aReview());

  expect(today().getByText('Rien de neuf')).toBeVisible();
  expect(mascotsIn(within(screen.getByTestId('review-screen')))).toMatchObject([
    { pose: 'asleep' },
  ]);
});

test('a drop of ink spreads in the kinds of the sheet and in « Créer », as in every button', async () => {
  await show();
  /** Whether one spreads in it, a finger on it. */
  const drops = async (control: Host) => {
    await holdPress(control);
    const drop = within(control).queryByTestId('ink-drop', hidden) !== null;
    await takeByScroll(control);
    return drop;
  };
  // Not on the glass of a floating bar.
  expect(await drops(screen.getByRole('button', { name: 'Corriger' }))).toBe(false);
  await pressCard('Corriger');
  await settle();
  for (const label of ['Catégorie', 'Type', 'Tags']) {
    expect(await drops(kind(label))).toBe(true);
  }

  await fireEvent.changeText(field(), 'Électricité');
  await settle(50);
  expect(await drops(button(createLabel('Électricité')))).toBe(true);
  await press(button('Annuler'));
});
