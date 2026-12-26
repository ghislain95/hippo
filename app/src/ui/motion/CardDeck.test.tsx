// The cards that follow a finger and leave (review-deck design D8, D9, D12), on the real engine of
// Reanimated: what each one looks like at each moment. jest's window is 750 points wide.
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { impactAsync } from 'expo-haptics';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Dimensions, StyleSheet, Text } from 'react-native';
import { getByGestureTestId } from 'react-native-gesture-handler/jest-utils';

import { drawnStyle } from '@/testing/motion';
import { letGo, moveCard, takeCard, touchCard } from '@/testing/pan';
import { themeFor } from '@/ui/theme/theme';
import { useReducedMotion } from '@/ui/useReducedMotion';

import { CardDeck, NOT_MEASURED, type CardGoal } from './CardDeck';
import { GestureRoot } from './GestureRoot';
import { useScrollPosition, type ScrollPosition } from './scroll';

jest.unmock('react-native-reanimated');
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(async () => undefined),
  ImpactFeedbackStyle: { Light: 'light' },
}));

const { width: WIDTH } = Dimensions.get('window');
const HEIGHT = 500;
const hidden = { includeHiddenElements: true };
const cardsOf = (count: number) =>
  Array.from({ length: count }, (_, index) => ({ key: String.fromCharCode(97 + index) }));

let scroll: ScrollPosition;
const onRight = jest.fn();
const onLeft = jest.fn();
const onAim = jest.fn();
const onTouch = jest.fn();

type Props = {
  front: number;
  cards?: { key: string }[];
  goal?: CardGoal | null;
  goesLeft?: boolean;
  right?: (card: { key: string }) => void;
};
const four = cardsOf(4);

function Deck({ front, cards = four, goal = null, goesLeft = true, right = onRight }: Props) {
  // As the screen it is in, which read the setting of iOS before.
  useReducedMotion();
  const position = useScrollPosition(-100);
  const [box, setBox] = useState(NOT_MEASURED);
  useEffect(() => {
    scroll = position;
  }, [position]);
  return (
    <CardDeck
      cards={cards}
      front={front}
      position={position}
      topInset={100}
      box={box}
      onBox={setBox}
      sidesOf={() => ({
        right: { word: 'Bien rangé', color: 'success' },
        left: goesLeft ? { word: 'Corriger', color: 'accent' } : null,
      })}
      goalOf={() => goal}
      onRight={right}
      onLeft={onLeft}
      onAim={onAim}
      onTouch={onTouch}
      renderCard={(card) => <Text>{card.key}</Text>}
      renderEnd={() => <Text>Fin</Text>}
    />
  );
}

const advance = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
/** The card named so, as it is drawn now; null once it is not. */
const slot = (key: string) => screen.queryByTestId(`card:${key}`, hidden);
const drawn = () => screen.queryAllByTestId(/^card:/, hidden).map((node) => node.props.testID);

/** Where a card is, from its transform: what each step moves, turns or shrinks, summed. */
function look(key: string) {
  const { opacity, transform = [] } = drawnStyle(slot(key)!);
  const sum = (name: string) =>
    transform.reduce((total, step) => total + (parseFloat(String(step[name] ?? 0)) || 0), 0);
  const scale = transform.reduce((product, step) => product * (step.scale ?? 1), 1);
  return {
    x: sum('translateX'),
    y: sum('translateY'),
    turn: sum('rotate'),
    scale,
    opacity,
  };
}
const AT_REST = { x: 0, y: 0, turn: 0, scale: 1, opacity: 1 };

const layOut = async (key: string, height = HEIGHT) => {
  await fireEvent(slot(key)!, 'layout', {
    nativeEvent: { layout: { x: 0, y: 0, width: WIDTH - 32, height } },
  });
};

async function show(props: Props) {
  const view = await render(<Deck {...props} />, { wrapper: GestureRoot });
  await advance(400);
  return { to: (next: Props) => view.rerender(<Deck {...next} />) };
}

const reduceMotion = (reduced: boolean) =>
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(reduced);

beforeEach(() => {
  jest.useFakeTimers();
  onRight.mockClear();
  onLeft.mockClear();
  onAim.mockClear();
  onTouch.mockClear();
  reduceMotion(false);
});

afterEach(() => jest.useRealTimers());

describe('A card follows the finger', () => {
  test('the card is where the finger is, and turns four degrees at most', async () => {
    await show({ front: 0 });

    await takeCard(0.1);
    await advance(16);
    expect(look('a')).toMatchObject({ x: 75, y: 0, scale: 1, opacity: 1 });
    expect(look('a').turn).toBeCloseTo(0.4);

    await moveCard(-0.5);
    await advance(16);
    // Past the third, 250 points, it resists: nothing leaves on that side.
    expect(look('a').x).toBeCloseTo(-250 - 125 * 0.35);
    expect(look('a').turn).toBeLessThan(-1);
    await moveCard(2);
    await advance(16);
    expect(look('a').turn).toBe(4);
  });

  test('the word of the side shows with the distance, whole past the third', async () => {
    await show({ front: 0 });
    const word = (side: string) =>
      drawnStyle(screen.getByTestId(`card-word:${side}`, hidden)).opacity;
    expect([word('right'), word('left')]).toEqual([0, 0]);

    await takeCard(1 / 6);
    await advance(16);
    expect(word('right')).toBeCloseTo(0.45);
    expect(word('left')).toBe(0);
    await moveCard(0.33);
    await advance(16);
    expect(word('right')).toBeGreaterThan(0.85);
    expect(word('right')).toBeLessThan(0.9);
    await moveCard(1 / 3);
    await advance(16);
    expect(word('right')).toBe(1);
    await moveCard(-0.4);
    await advance(16);
    expect([word('right'), word('left')]).toEqual([0, 1]);
  });

  test('a card thrown after a few points says whole what it does', async () => {
    await show({ front: 0 });
    await takeCard(0.08);
    await letGo(900);
    await advance(16);

    expect(drawnStyle(screen.getByTestId('card-word:right', hidden)).opacity).toBe(1);
  });

  test('a word is written in its colour', async () => {
    await show({ front: 0 });
    const { colors } = themeFor('light');
    const colourOf = (word: string) =>
      StyleSheet.flatten(screen.getByText(word, hidden).props.style).color;

    expect([colourOf('Bien rangé'), colourOf('Corriger')]).toEqual([colors.success, colors.accent]);
  });

  test('a card with nothing on the left does not move there, and says nothing', async () => {
    await show({ front: 0, goesLeft: false });
    expect(screen.queryByTestId('card-word:left', hidden)).toBeNull();

    await takeCard(-0.4);
    await advance(16);
    expect(look('a')).toEqual(AT_REST);
    await letGo(-900);
    await advance(400);
    expect(look('a')).toEqual(AT_REST);
    expect(onLeft).not.toHaveBeenCalled();
  });

  test('the pan leaves the scroll, a second finger and the left edge alone, on the UI thread', async () => {
    await show({ front: 0 });
    const { config } = getByGestureTestId('card-pan') as unknown as {
      config: Record<string, unknown>;
    };

    expect(config).toMatchObject({
      enabled: true,
      maxPointers: 1,
      hitSlop: { left: -8 },
      activeOffsetXStart: -12,
      activeOffsetXEnd: 12,
      failOffsetYStart: -12,
      failOffsetYEnd: 12,
    });
    for (const name of ['onActivate', 'onUpdate', 'onDeactivate']) {
      expect((config[name] as { __workletHash?: number }).__workletHash).toEqual(
        expect.any(Number),
      );
    }
  });

  test('The next card rises with the finger', async () => {
    await show({ front: 0 });
    await layOut('b');
    /** How much smaller the next card is, and how much of it shows under the one in front. */
    const behind = () => {
      const { y, scale } = look('b');
      return [Number((1 - scale).toFixed(4)), Math.round(y + scale * HEIGHT - HEIGHT)];
    };
    expect(behind()).toEqual([0.05, 12]);

    await takeCard(1 / 6);
    await advance(16);
    expect(behind()).toEqual([0.025, 6]);
    await moveCard(0.5);
    await advance(16);
    expect(behind()).toEqual([0, 0]);
    await moveCard(0.1);
    await advance(16);
    expect(behind()[0]).toBeCloseTo(0.035);
    await letGo();
    await advance(1_000);
    expect(behind()).toEqual([0.05, 12]);

    // « Corriger » shows no other card.
    await takeCard(-0.3);
    await advance(16);
    expect(behind()).toEqual([0.05, 12]);
  });

  test('a light tap answers each time a third is crossed, never more', async () => {
    const { to } = await show({ front: 0 });
    const ticks = jest.mocked(impactAsync);
    ticks.mockClear();

    await takeCard(0.2);
    expect(ticks).not.toHaveBeenCalled();
    await moveCard(0.4);
    await moveCard(0.5);
    expect(ticks).toHaveBeenCalledTimes(1);
    await moveCard(0.1);
    expect(ticks).toHaveBeenCalledTimes(2);
    await moveCard(-0.4);
    expect(ticks).toHaveBeenCalledTimes(3);
    await letGo();
    await advance(1_000);
    expect(ticks).toHaveBeenCalledTimes(3);

    // Passed, then called back: the third is still to cross.
    await takeCard(0.4);
    await letGo();
    await to({ front: 1 });
    await advance(50);
    await to({ front: 0 });
    await advance(1_000);
    expect(ticks).toHaveBeenCalledTimes(4);
    await takeCard(0.1);
    expect(ticks).toHaveBeenCalledTimes(4);
  });

  test('a finger on the card in front is told at once, before it moves', async () => {
    const { to } = await show({ front: 0 });

    await touchCard();
    expect(onTouch.mock.calls).toEqual([[{ key: 'a' }]]);

    await to({ front: 1 });
    await advance(1_000);
    await takeCard(0.1);
    await moveCard(0.2);
    await letGo();
    expect(onTouch.mock.calls).toEqual([[{ key: 'a' }], [{ key: 'b' }]]);
  });

  test('a card taken past the third aims, until it comes back or is gone', async () => {
    const { to } = await show({ front: 0 });
    const aims = () => {
      const { calls } = onAim.mock;
      const said = calls.map(([{ key }, aimed]: [{ key: string }, boolean]) => [key, aimed]);
      calls.length = 0;
      return said;
    };
    aims();
    await takeCard(0.4);
    expect(aims()).toEqual([['a', true]]);
    await moveCard(0.2);
    expect(aims()).toEqual([['a', false]]);
    await moveCard(-0.4);
    expect(aims().at(-1) ?? ['a', false]).toEqual(['a', false]);
    await letGo();
    await advance(1_000);
    aims();

    await takeCard(0.4);
    await letGo();
    expect(aims().every(([, aimed]) => aimed)).toBe(true);
    await to({ front: 1 });
    await advance(200);
    expect(aims().filter(([key]) => key === 'a')).toEqual([]);
    await advance(200);
    expect(aims().at(-1)).toEqual(['a', false]);
  });

  test('a card let go too early comes back by itself, without going past its place', async () => {
    await show({ front: 0 });
    await takeCard(0.25);
    await letGo();

    const places: number[] = [];
    for (let frame = 0; frame < 60; frame += 1) {
      await advance(16);
      places.push(look('a').x);
    }
    expect(places[0]).toBeGreaterThan(0);
    expect(Math.min(...places)).toBeGreaterThanOrEqual(0);
    expect(look('a')).toEqual(AT_REST);
    expect([onRight, onLeft].map((side) => side.mock.calls.length)).toEqual([0, 0]);
  });

  test('a card taken again on its way back stays under the finger', async () => {
    await show({ front: 0 });
    await takeCard(0.3);
    await letGo();
    await advance(64);
    const { x } = look('a');
    expect(x).toBeGreaterThan(20);

    await takeCard(0.1);
    await advance(16);

    expect(look('a').x).toBeCloseTo(x + 75, 0);
  });

  test('a card caught on its way back and moved towards its place does not go', async () => {
    const { to } = await show({ front: 1 });
    await to({ front: 0 });
    await advance(48);
    expect(look('a').x).toBeGreaterThan(WIDTH / 3);

    await takeCard(-0.02);
    await letGo();
    await advance(1_000);

    expect(onRight).not.toHaveBeenCalled();
    expect(look('a')).toEqual(AT_REST);
  });

  test('a card taken to the left says it once, and comes back', async () => {
    await show({ front: 0 });
    await takeCard(-0.5);
    await letGo();
    await advance(1_000);

    expect(onLeft.mock.calls).toEqual([[four[0]]]);
    expect(onRight).not.toHaveBeenCalled();
    expect(look('a')).toEqual(AT_REST);
  });
});

describe('A card passed leaves over the next one', () => {
  test('the next card waits behind, smaller and lower, silent, without touch', async () => {
    await show({ front: 0 });
    await layOut('b');
    await advance(400);

    // Its lower edge is 12 points under the one of the card in front.
    const { y, scale, opacity } = look('b');
    expect([scale, opacity]).toEqual([0.95, 1]);
    expect(y + scale * HEIGHT).toBeCloseTo(HEIGHT + 12);
    expect(slot('b')).toHaveProp('pointerEvents', 'none');
    expect(slot('b')).toHaveProp('accessibilityElementsHidden', true);
    expect(slot('a')).toHaveProp('pointerEvents', 'auto');
    expect(slot('a')).toHaveProp('accessibilityElementsHidden', false);
  });

  test('passed by a button, it goes out by the right, the next one usable at once', async () => {
    const { to } = await show({ front: 0 });

    await to({ front: 1 });
    expect(drawn()).toEqual(['card:c', 'card:b', 'card:a']);
    expect(slot('b')).toHaveProp('pointerEvents', 'auto');
    expect(slot('b')).toHaveProp('accessibilityElementsHidden', false);
    expect(slot('a')).toHaveProp('pointerEvents', 'none');
    expect(slot('a')).toHaveProp('accessibilityElementsHidden', true);

    await advance(150);
    expect(look('a').x).toBeGreaterThan(50);
    expect(look('a').opacity).toBe(1);
    await advance(110);
    expect(look('a').x).toBeGreaterThan(WIDTH * 0.95);
    await advance(60);
    expect(drawn()).toEqual(['card:c', 'card:b']);
    expect(look('b')).toEqual(AT_REST);
  });

  test('let go past the third, it goes on from the finger without waiting for the screen', async () => {
    const { to } = await show({ front: 0 });
    await takeCard(0.4);
    await letGo(900);

    // The screen has not passed it yet.
    const places = [300];
    for (let frame = 0; frame < 4; frame += 1) {
      await advance(16);
      places.push(look('a').x);
    }
    expect(places).toEqual(places.toSorted((a, b) => a - b));
    expect(places.at(-1)).toBeGreaterThan(350);
    expect(onRight.mock.calls).toEqual([[four[0]]]);

    const { x } = look('a');
    await to({ front: 1 });
    await advance(16);
    expect(look('a').x).toBeGreaterThan(x);
    await advance(200);
    expect(look('a').x).toBeGreaterThan(WIDTH);
  });

  test('let go towards a tile, it keeps the push of the finger, then turns to it', async () => {
    const goal = { x: -140, y: 600, scale: 0.08 };
    const { to } = await show({ front: 0, goal });
    await takeCard(0.4);
    await letGo(900);
    await to({ front: 1, goal });

    const places = [300];
    for (let frame = 0; frame < 17; frame += 1) {
      await advance(16);
      places.push(look('a').x);
    }
    // Still to the right on the first images, and never at a standstill nor a jump after.
    expect(places[1]).toBeGreaterThan(305);
    expect(places[2]).toBeGreaterThan(places[1]!);
    const steps = places.slice(1).map((place, index) => Math.abs(place - places[index]!));
    expect(Math.max(...steps)).toBeLessThan(80);
    expect(places.at(-1)).toBeCloseTo(-140, -1);
    expect(look('a').scale).toBeCloseTo(0.08, 1);
  });

  test('let go, the next card finishes its way without waiting for the screen, and keeps it', async () => {
    const { to } = await show({ front: 0 });
    await layOut('b');
    await takeCard(0.08);
    await letGo(900);
    await advance(100);
    const { scale } = look('b');
    expect(scale).toBeGreaterThan(0.985);

    await to({ front: 1 });
    await advance(16);
    expect(look('b').scale).toBeGreaterThanOrEqual(scale);
    await advance(400);
    expect(look('b')).toEqual(AT_REST);
    expect(look('c').scale).toBe(0.95);
  });

  test('let go, then « Précédente » before anything is drawn, it comes back in sight', async () => {
    const { to } = await show({ front: 1 });
    await takeCard(0.5);
    await letGo();
    // Passed then brought back in one go: nothing changes for the deck.
    await to({ front: 1 });
    await advance(700);

    expect(look('b')).toEqual(AT_REST);
    expect(look('c').scale).toBe(0.95);
  });

  test('it keeps its height, even when iOS says it only once', async () => {
    const { to } = await show({ front: 0 });
    await layOut('a');
    // Behind, it already has the frame it will have in front: iOS says nothing more of it.
    await layOut('b');
    await to({ front: 1 });
    await advance(400);
    await to({ front: 2 });
    await advance(16);

    expect(StyleSheet.flatten(slot('b')!.props.style)).toMatchObject({
      position: 'absolute',
      height: HEIGHT,
    });
  });

  test('a card sent back behind shows its edge there', async () => {
    const { to } = await show({ front: 1 });
    await layOut('b');
    await to({ front: 0 });
    await advance(400);

    const { y, scale } = look('b');
    expect(y + scale * HEIGHT).toBeCloseTo(HEIGHT + 12);
  });

  test('it tells the screen of now, and the word it left with is gone when it comes back', async () => {
    const [before, now] = [jest.fn(), jest.fn()];
    const { to } = await show({ front: 0, right: before });
    await takeCard(0.4);
    await to({ front: 0, right: now });
    await letGo();
    expect([before.mock.calls.length, now.mock.calls.length]).toEqual([0, 1]);

    await to({ front: 1 });
    await advance(50);
    await to({ front: 0 });
    await advance(500);
    const [word] = screen.getAllByTestId('card-word:right', hidden);
    expect(drawnStyle(word!).opacity).toBe(0);
  });

  test('a card read down stays where it is while the screen goes back to its top', async () => {
    const { to } = await show({ front: 0 });
    await act(async () => scroll.set(300));

    await to({ front: 1 });
    await advance(16);
    const before = look('a').y;
    await act(async () => scroll.set(-100));
    await advance(16);

    // 400 points higher in the screen, as much lower than its content: it has not moved for the eye.
    expect(look('a').y - before).toBeCloseTo(-400);
  });

  test('it shrinks and fades into its goal', async () => {
    const goal = { x: -200, y: 600, scale: 0.1 };
    const { to } = await show({ front: 0, goal });

    await to({ front: 1, goal });
    await advance(150);
    const half = look('a');
    expect(half.x).toBeLessThan(0);
    expect(half.y).toBeGreaterThan(0);
    expect(half.scale).toBeLessThan(0.9);
    await advance(125);
    const end = look('a');
    expect(end.x).toBeCloseTo(-200, 0);
    expect(end.y).toBeCloseTo(600, 0);
    expect(end.scale).toBeCloseTo(0.1, 1);
    expect(end.opacity).toBeLessThan(0.1);
  });

  test('it is seen whole until it reaches its goal', async () => {
    const goal = { x: -200, y: 600, scale: 0.1 };
    const { to } = await show({ front: 0, goal });
    await to({ front: 1, goal });

    for (let frame = 0; frame < 17; frame += 1) {
      await advance(16);
      const { x, opacity } = look('a');
      if (x / goal.x < 0.85) {
        expect(opacity).toBe(1);
      } else {
        expect(opacity).toBeLessThan(1);
      }
    }
  });

  test('a goal that moves meanwhile, or a screen drawn again, does not send it a second time', async () => {
    const { to } = await show({ front: 0, goal: { x: -200, y: 600, scale: 0.1 } });
    await to({ front: 1, goal: { x: -200, y: 600, scale: 0.1 } });
    await advance(150);

    await to({ front: 1, goal: { x: -100, y: 600, scale: 0.1 } });
    await advance(125);

    expect(look('a').x).toBeCloseTo(-200, 0);
  });

  test('the card after comes out of the shadow, never at once', async () => {
    const { to } = await show({ front: 0 });

    await to({ front: 1 });
    await advance(16);
    expect(look('c').opacity).toBeLessThan(0.3);
    await advance(400);
    expect(look('c')).toMatchObject({ opacity: 1, scale: 0.95 });
  });

  test('a second pass removes the card that was leaving at once', async () => {
    const { to } = await show({ front: 0 });
    await to({ front: 1 });
    await advance(100);

    await to({ front: 2 });

    expect(drawn()).toEqual(['card:d', 'card:c', 'card:b']);
    expect(slot('c')).toHaveProp('pointerEvents', 'auto');
    await advance(400);
    expect(drawn()).toEqual(['card:d', 'card:c']);
  });

  test('the last card leaves over the end', async () => {
    const { to } = await show({ front: 3 });
    expect(drawn()).toEqual(['card:d']);

    await to({ front: 4 });

    expect(screen.getByText('Fin')).toBeOnTheScreen();
    expect(drawn()).toEqual(['card:d']);
    await advance(400);
    expect(drawn()).toEqual([]);
  });

  test('the card before comes back the way it left, over the one shown', async () => {
    const { to } = await show({ front: 1 });

    await to({ front: 0 });

    expect(drawn()).toEqual(['card:b', 'card:a']);
    expect(look('a').x).toBeGreaterThan(WIDTH);
    expect(slot('a')).toHaveProp('pointerEvents', 'auto');
    await advance(100);
    expect(look('a').x).toBeLessThan(WIDTH / 2);
    await advance(300);
    expect(look('a')).toEqual(AT_REST);
    expect(look('b').scale).toBe(0.95);
  });

  test('a card called back while it leaves turns round from where it is', async () => {
    const { to } = await show({ front: 0 });
    await to({ front: 1 });
    await advance(150);
    const { x } = look('a');

    await to({ front: 0 });
    await advance(16);
    expect(look('a').x).toBeLessThan(x);
    expect(look('a').x).toBeGreaterThan(0);
    await advance(400);

    expect(look('a')).toEqual(AT_REST);
    expect(drawn()).toEqual(['card:b', 'card:a']);
  });

  test('thrown to a tile, then called back in flight, it is exactly in its place, its tile let go', async () => {
    const goal = { x: -140, y: 600, scale: 0.08 };
    const { to } = await show({ front: 0, goal });
    await takeCard(0.4);
    await letGo(900);
    await to({ front: 1, goal });
    await advance(60);
    const said = () => onAim.mock.calls.filter(([{ key }]) => key === 'a').map(([, aims]) => aims);
    expect(said().at(-1)).toBe(true);
    onAim.mockClear();

    await to({ front: 0, goal });
    expect(said()).toEqual([false]);
    await advance(1_000);

    // The push of the finger is gone too: it would keep it aside for good.
    expect(look('a')).toEqual(AT_REST);
    expect(said()).not.toContain(true);
  });

  test('called back, it does not jump by what the screen was scrolled', async () => {
    const { to } = await show({ front: 0 });
    await act(async () => scroll.set(300));
    await to({ front: 1 });
    await act(async () => scroll.set(-100));
    await advance(32);
    const { y } = look('a');
    expect(y).toBeCloseTo(-400);

    await to({ front: 0 });
    await advance(16);

    expect(look('a').y).toBeLessThan(-250);
    await advance(400);
    expect(look('a')).toEqual(AT_REST);
  });
});

describe('Whatever the number of cards', () => {
  test('three are drawn at most', async () => {
    const cards = cardsOf(1_000);
    const { to } = await show({ front: 0, cards });
    const counts = [drawn().length];
    for (let front = 1; front <= 3; front += 1) {
      await to({ front, cards });
      counts.push(drawn().length);
      await advance(50);
      counts.push(drawn().length);
    }

    expect(Math.max(...counts)).toBe(3);
  });

  test('another review starts without anything leaving', async () => {
    const { to } = await show({ front: 2 });

    await to({ front: 0, cards: cardsOf(2) });

    expect(drawn()).toEqual(['card:b', 'card:a']);
    expect(look('a')).toEqual(AT_REST);
  });
});

describe('With reduced motion', () => {
  beforeEach(() => reduceMotion(true));

  test('With reduced motion a card fades in place', async () => {
    const goal = { x: -200, y: 600, scale: 0.1 };
    const { to } = await show({ front: 0, goal });
    // Nothing smaller behind.
    expect(look('b')).toEqual(AT_REST);

    await to({ front: 1, goal });
    await advance(80);
    const { opacity, ...place } = look('a');
    expect(opacity).toBeGreaterThan(0);
    expect(opacity).toBeLessThan(1);
    expect(place).toEqual({ x: 0, y: 0, turn: 0, scale: 1 });
    await advance(100);
    expect(drawn()).toEqual(['card:c', 'card:b']);

    // By the finger, it follows it flat, and fades where it was let go.
    await takeCard(0.4);
    await advance(16);
    expect(look('b')).toEqual({ ...AT_REST, x: 300 });
    // The next one does not rise: it is flat behind.
    expect(look('c')).toEqual(AT_REST);
    await letGo(900);
    await to({ front: 2, goal });
    await advance(80);
    expect(look('b')).toMatchObject({ x: 300, y: 0, turn: 0, scale: 1 });
    expect(look('b').opacity).toBeLessThan(1);
  });

  test('a card let go too early is at its place at once', async () => {
    await show({ front: 0 });
    await takeCard(0.2);
    await letGo();
    await advance(16);

    expect(look('a')).toEqual(AT_REST);
  });
});
