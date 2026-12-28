// The pile that steps aside as a card is put off (RG-148, review-later design D5), on the app's real routes
// and on the real engine of Reanimated; each part of it is proven on its brick (`CardDeck`, `shuffle`).
import { Dimensions, StyleSheet } from 'react-native';

import { drawnStyle, resetReducedMotion } from '@/testing/motion';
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
import '@/ui/motion/DrawnOut';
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
import { aCategory, anItem, type Item } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { setSafeArea, settle } from '@/testing/renderApp';
import { aReview } from '@/testing/review';

import { at, cardShown, copyWithBlock, place, pressCard, showReview } from './__fixtures__/review';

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

beforeEach(async () => {
  resetReducedMotion();
  await setWindow({ ...window, fontScale: 1 });
});

afterEach(async () => {
  jest.restoreAllMocks();
  await setWindow(window);
  await tearDown();
});

const TECH = 3;
const SIZE = { width: window.width - 32, height: 800 };
const layOut = (element: ReturnType<typeof screen.getByTestId>, y = 0) =>
  fireEvent(element, 'layout', { nativeEvent: { layout: { x: 0, y, ...SIZE } } });

/** The review of this many items, laid out as iOS does. */
async function show(count: number): Promise<Item[]> {
  const items = Array.from({ length: count }, (_, index) =>
    anItem({
      title: String.fromCharCode(65 + index),
      status: 'analyzed',
      category_id: TECH,
      analyzed_at: at('02:00'),
    }),
  );
  await showReview(aReview({ items }), {
    content: copyWithBlock({ categories: [aCategory(TECH, 'Tech')], items }),
  });
  await setSafeArea({ bottom: 34, height: window.height });
  await layOut(screen.getByTestId('card-deck', hidden), 100);
  for (const card of within(deck()).getAllByTestId(/^card:/, hidden)) {
    await layOut(card);
  }
  return items;
}

const deck = () => screen.getByTestId('card-deck', hidden);
const cardOf = ({ id }: Item) => screen.queryByTestId(`card:item:${id}`, hidden);

/** Where a card is and how large, all the steps of its transform together, and over which others. */
function look(item: Item) {
  const card = cardOf(item)!;
  const { opacity = 1, transform = [] } = drawnStyle(card);
  const sum = (name: string) =>
    transform.reduce((total, step) => total + (parseFloat(String(step[name] ?? 0)) || 0), 0);
  const scale = transform.reduce((product, step) => product * (step.scale ?? 1), 1);
  const { zIndex } = StyleSheet.flatten(card.props.style);
  return {
    x: sum('translateX'),
    y: sum('translateY'),
    turn: sum('rotate'),
    scale,
    opacity,
    zIndex,
  };
}
const IN_FRONT = { x: 0, y: 0, turn: 0, scale: 1, opacity: 1, zIndex: undefined };
const isAside = () => screen.queryAllByTestId('shuffle-strip', hidden).length > 0;

describe('The pile steps aside to let a card go under it', () => {
  test('The card is drawn out, then goes under the others', async () => {
    const [a, b, c] = (await show(5)) as [Item, Item, Item];
    expect(look(a)).toEqual(IN_FRONT);

    await pressCard('Plus tard');
    await settle(430);
    const [out, front] = [look(a), look(b)];
    expect(out.x).toBeLessThan(-0.3 * SIZE.width);
    expect(out.scale).toBeCloseTo(0.64, 1);
    expect(front.x).toBeGreaterThan(0.2 * SIZE.width);
    expect(out.zIndex).toBeGreaterThan(front.zIndex!);
    // Whole, and marked.
    expect(within(cardOf(a)!).getByText('Remise à plus tard', hidden)).toBeOnTheScreen();
    expect(drawnStyle(within(cardOf(a)!).getByTestId('later-mark', hidden)).opacity).toBeCloseTo(1);

    await settle(100);
    expect(look(a).zIndex).toBeLessThan(look(c).zIndex!);
    await settle(1_000);
    expect(cardOf(a)).toBeNull();
    expect(look(b)).toEqual(IN_FRONT);
    expect([cardShown(), place(), isAside()]).toEqual(['B', '1 sur 5', false]);
  });

  test('A pile of two exchanges its cards', async () => {
    const [a, b] = (await show(2)) as [Item, Item];
    const next = look(b);

    await pressCard('Plus tard');
    await settle(1_500);

    expect(look(b)).toEqual(IN_FRONT);
    expect(look(a)).toEqual({ ...next, y: expect.closeTo(next.y, 4) });
  });

  test('The buttons answer while the pile moves', async () => {
    const [a, b, c, d] = (await show(5)) as [Item, Item, Item, Item];
    await pressCard('Plus tard');
    await settle(300);
    expect(isAside()).toBe(true);

    await pressCard('Bien rangé');
    expect([cardShown(), place()]).toEqual(['C', '2 sur 5']);
    await settle(300);
    await settle(600);

    expect([cardOf(a), cardOf(b)]).toEqual([null, null]);
    expect(look(c)).toEqual(IN_FRONT);
    await layOut(cardOf(d)!);
    await settle(20);
    expect(look(d)).toMatchObject({ x: 0, scale: expect.closeTo(0.95, 6), zIndex: undefined });
    expect(isAside()).toBe(false);
  });

  test('A second card put off soon after goes faster', async () => {
    await show(5);
    /** Puts the card in front off; how long the pile is aside, in ms. */
    const putOff = async () => {
      await pressCard('Plus tard');
      let ms = 50;
      for (; isAside(); ms += 10) {
        await settle(10);
      }
      return ms;
    };

    const first = await putOff();
    await settle(2_000 - first);
    const second = await putOff();
    await settle(5_000 - second);
    const third = await putOff();

    expect(second).toBeLessThan(0.7 * first);
    expect(third).toBe(first);
  });
});
