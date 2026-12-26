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
import '@/ui/motion/Arrival';
import '@/ui/motion/CardDeck';
import '@/ui/motion/Dimmed';
import '@/ui/motion/Entrance';
import '@/ui/motion/Pressable';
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
import { press, setSafeArea, settle } from '@/testing/renderApp';
import { aReview } from '@/testing/review';
import { mascotsIn } from '@/ui/__fixtures__/state';
import { movements } from '@/ui/motion/movements';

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
    // Its word says what the card does, and its category comes at once.
    const [word] = within(cardOf(helm)!).getAllByTestId('card-word:right', hidden);
    expect(drawnStyle(word!).opacity).toBe(1);
    expect(givenAnimation(inTile(TECH, 'dock-arrival'))).toMatchObject({ animationDelay: 0 });

    // The card flies to it, smaller and smaller; it grows as the card lands.
    await letGo();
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

    // The last page: the mascot, awake, the first of what enters, and one vibration.
    expect(today().getByText('Tout est vu')).toBeVisible();
    expect(mascotsIn(within(screen.getByTestId('review-screen')))).toMatchObject([
      { pose: 'awake' },
    ]);
    expect(givenAnimation(screen.getByTestId('end:mascot', hidden))).toMatchObject({
      animationName: { from: { opacity: 0 }, to: { opacity: 1 } },
      animationDelay: 0,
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
      await settle(40);
    }
  });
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
