// The cards that follow a finger and leave (review-deck design D8, D9, D12), on the real engine of
// Reanimated: what each one looks like at each moment. jest's window is 750 points wide.
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { impactAsync } from 'expo-haptics';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Dimensions, StyleSheet, Text } from 'react-native';
import { getByGestureTestId } from 'react-native-gesture-handler/jest-utils';

import { drawnStyle, resetReducedMotion } from '@/testing/motion';
import { interruptCard, leaveCard, letGo, moveCard, takeCard, touchCard } from '@/testing/pan';
import { layersOf, levelOf } from '@/testing/relief';
import { themeFor } from '@/ui/theme/theme';
import { useReducedMotion } from '@/ui/useReducedMotion';

import { CardDeck, NOT_MEASURED, type CardGoal, type CardMove, type Sides } from './CardDeck';
import { GestureRoot } from './GestureRoot';
import { FAN } from './pile';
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
/** How much the pile is fanned out, for one that is. */
let fanned: ScrollPosition;
const onRight = jest.fn();
const onLeft = jest.fn();
const onAim = jest.fn();
const onTouch = jest.fn();
/** Asked where a card goes: its key, and how it leaves or comes back when it is told. */
const onGoal = jest.fn();

type Props = {
  front: number;
  cards?: { key: string }[];
  goal?: CardGoal | 'left' | null;
  goesLeft?: boolean;
  /** Its sides, but those of the review. */
  sides?: Sides;
  /** The pile fans out, its last sheet in this colour. */
  colour?: string;
  right?: (card: { key: string }) => void;
  move?: CardMove | null;
};
const four = cardsOf(4);
/** The colour of the lower edge of each card in the pile aside. */
const EDGES: Record<string, string> = { a: 'red', b: 'green', c: 'blue', d: 'gold', e: 'grey' };

/**
 * What each card looks like, by its key, once React has drawn and run its effects of layout but none of
 * the others, where Reanimated gives a style its new function (`useAnimatedStyle`): iOS may draw then.
 */
let between: Record<string, ReturnType<typeof look>>[] = [];
function Between() {
  // Those that clean up run before any that starts.
  useEffect(() => () => {
    requestAnimationFrame(() => {
      const keys = drawn().map((name) => name.replace('card:', ''));
      between.push(
        Object.fromEntries(
          [...keys, ...(edge() === null ? [] : ['edge'])].map((key) => [key, look(key)]),
        ),
      );
    });
  });
  return null;
}

function Deck({
  front,
  cards = four,
  goal = null,
  goesLeft = true,
  sides,
  colour,
  right = onRight,
  move,
}: Props) {
  // As the screen it is in, which read the setting of iOS before.
  useReducedMotion();
  const position = useScrollPosition(-100);
  const open = useScrollPosition();
  const [box, setBox] = useState(NOT_MEASURED);
  useEffect(() => {
    scroll = position;
    fanned = open;
  }, [open, position]);
  return (
    <CardDeck
      cards={cards}
      front={front}
      move={move}
      edgeColourOf={({ key }) => (key === 'z' ? undefined : EDGES[key])}
      position={position}
      topInset={100}
      box={box}
      onBox={setBox}
      sidesOf={() =>
        sides ?? {
          right: { word: 'Bien rangé', color: 'success' },
          left: goesLeft ? { word: 'Corriger', color: 'accent' } : null,
        }
      }
      fan={colour === undefined ? undefined : open}
      colourOf={colour === undefined ? undefined : () => colour}
      goalOf={(card, way) => {
        onGoal(card.key, way);
        return goal;
      }}
      onRight={right}
      onLeft={onLeft}
      onAim={onAim}
      onTouch={onTouch}
      renderCard={(card, takesFocus) => (
        <>
          <Text testID={takesFocus ? 'takes-focus' : undefined}>{card.key}</Text>
          <Between />
        </>
      )}
      renderEnd={() => <Text>Fin</Text>}
    />
  );
}

const advance = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
/** The card named so, as it is drawn now; null once it is not. */
const slot = (key: string) => screen.queryByTestId(`card:${key}`, hidden);
const drawn = () => screen.queryAllByTestId(/^card:/, hidden).map((node) => node.props.testID);

/** The empty sheet behind the next card, over the one that leaves if any; null without any. */
const edge = () => screen.queryAllByTestId('deck-edge', hidden).at(-1) ?? null;

/** Where a card is, or the `edge`, from its transform: what each step moves, turns or shrinks, summed. */
function look(key: string) {
  const { opacity, transform = [] } = drawnStyle(key === 'edge' ? edge()! : slot(key)!);
  const sum = (name: string) =>
    transform.reduce((total, step) => total + (parseFloat(String(step[name] ?? 0)) || 0), 0);
  const product = transform.reduce((all, step) => all * (step.scale ?? 1), 1);
  const scale = Math.round(product * 1e9) / 1e9;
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
  await fireEvent(key === 'edge' ? edge()! : slot(key)!, 'layout', {
    nativeEvent: { layout: { x: 0, y: 0, width: WIDTH - 32, height } },
  });
};

async function show(props: Props) {
  const view = await render(<Deck {...props} />, { wrapper: GestureRoot });
  await advance(400);
  return { to: (next: Props) => view.rerender(<Deck {...next} />) };
}

const window = Dimensions.get('window');

const reduceMotion = (reduced: boolean) =>
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(reduced);

beforeEach(() => {
  jest.useFakeTimers();
  resetReducedMotion();
  // jest starts at an accessibility text size, where the pile shows no edge.
  Dimensions.set({ window: { ...window, fontScale: 1 } });
  onRight.mockClear();
  onLeft.mockClear();
  onAim.mockClear();
  onTouch.mockClear();
  onGoal.mockClear();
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
    for (const name of ['onBegin', 'onActivate', 'onUpdate', 'onDeactivate', 'onFinalize']) {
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
    expect(behind()).toEqual([0.05, 8]);

    await takeCard(1 / 6);
    await advance(16);
    expect(behind()).toEqual([0.025, 4]);
    await moveCard(0.5);
    await advance(16);
    expect(behind()).toEqual([0, 0]);
    await moveCard(0.1);
    await advance(16);
    expect(behind()[0]).toBeCloseTo(0.035);
    await letGo();
    await advance(1_000);
    expect(behind()).toEqual([0.05, 8]);

    // « Corriger » shows no other card.
    await takeCard(-0.3);
    await advance(16);
    expect(behind()).toEqual([0.05, 8]);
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

/** How the card in front leans, in degrees, and how large it is; flat, it has no perspective left. */
function lean() {
  const [view] = screen.getAllByTestId('card-lean', hidden).slice(-1);
  const steps = Object.assign({}, ...(drawnStyle(view!).transform ?? [])) as Record<
    string,
    unknown
  >;
  const angle = (name: string) => Math.round(parseFloat(String(steps[name] ?? 0)) * 100) / 100 + 0;
  return {
    top: angle('rotateX'),
    right: angle('rotateY'),
    scale: Number(steps.scale),
    eye: steps.perspective ?? null,
  };
}
const FLAT = { top: 0, right: 0, scale: 1, eye: null };
/** How much of the shadow of what is held is seen. */
const heldShadow = () =>
  drawnStyle(screen.getAllByTestId('card-shadow-held', hidden).at(-1)!).opacity;

describe('The card held leans towards the finger', () => {
  // jest's window is wide: a card of the size the deck gives it, 500 points high.
  const [LEFT, TOP] = [
    { x: 0, y: HEIGHT / 2 },
    { x: (WIDTH - 32) / 2, y: 0 },
  ];
  const showCard = async (props: Partial<Props> = {}) => {
    const deck = await show({ front: 0, ...props });
    await layOut('a');
    return deck;
  };

  test('The card leans towards the corner that is held', async () => {
    await showCard();
    expect([lean(), heldShadow()]).toEqual([FLAT, 0]);

    await touchCard({ x: 0, y: 0 });
    await advance(600);
    // The top goes away from the eye, and so does the left: what is under the finger goes down.
    expect(lean()).toEqual({ top: 6.5, right: -6.5, scale: 1.025, eye: 900 });
    expect(heldShadow()).toBe(1);
    // The card itself has not moved: it leans in its place.
    expect(look('a')).toEqual(AT_REST);

    await leaveCard();
    await advance(100);
    expect(lean().top).toBeGreaterThan(0);
    expect(lean().top).toBeLessThan(3);
    await advance(300);
    expect([lean(), heldShadow()]).toEqual([FLAT, 0]);
  });

  test('A scroll that starts on the card does not make it lean', async () => {
    await showCard();
    await touchCard();

    await advance(100);
    expect(lean()).toEqual(FLAT);
    await leaveCard();

    for (let ms = 0; ms < 400; ms += 40) {
      await advance(40);
      expect([lean(), heldShadow()]).toEqual([FLAT, 0]);
    }
  });

  test('A card taken sideways leans on with the finger', async () => {
    await showCard();
    await takeCard(0, LEFT);
    await advance(300);
    const leans = [lean().right];
    for (const share of [0.1, 0.2, 0.3]) {
      await moveCard(share);
      await advance(16);
      leans.push(lean().right);
    }
    expect(leans[0]).toBe(-6.5);
    expect(leans).toEqual(leans.toSorted((a, b) => a - b));
    expect(leans.at(-1)).toBeCloseTo(0.05 * 0.3 * WIDTH - 6.5);
    await moveCard(0.95, 200);
    await advance(16);
    // Its edge would come too near on a card so wide; `cardPan.test.ts` has the 16 degrees.
    expect(lean().right).toBeLessThanOrEqual(16);
    expect(lean().top).toBe(-8);

    await moveCard(0.2);
    await letGo();
    await advance(1_000);
    expect([lean(), look('a')]).toEqual([FLAT, AT_REST]);
  });

  test('taken at once, it leans without waiting', async () => {
    await showCard();
    await takeCard(0.05, TOP);
    await advance(60);
    expect(lean().top).toBeGreaterThan(1);
  });

  test('taken away by iOS, or sent away, it is flat again', async () => {
    const { to } = await showCard();
    await takeCard(0.1, TOP);
    await advance(300);
    await interruptCard();
    await advance(400);
    expect(lean()).toEqual(FLAT);

    await takeCard(0.4, TOP);
    await advance(300);
    expect(lean().top).toBe(6.5);
    await letGo(900);
    await to({ front: 1 });
    await advance(240);
    expect(lean()).toEqual(FLAT);
  });

  test('held again on its way back to flat, it does not jump', async () => {
    await showCard();
    await touchCard({ x: 0, y: 0 });
    await advance(600);
    await leaveCard();
    await advance(48);
    const { top } = lean();

    await touchCard({ x: 0, y: HEIGHT });
    await advance(16);
    expect(Math.abs(lean().top - top)).toBeLessThan(2.5);
    await advance(600);
    expect(lean().top).toBe(-6.5);
  });

  test('before it is measured, a card held stays flat', async () => {
    await show({ front: 0 });
    await touchCard({ x: 40, y: 40 });
    await advance(600);
    expect(lean()).toMatchObject({ top: 0, right: 0 });
  });

  test('The card of the review goes up under the finger', async () => {
    await showCard();
    const shadows = () => {
      const [card] = screen.getAllByTestId('card-shadow', hidden).slice(-1);
      const [above] = screen.getAllByTestId('card-shadow-held', hidden).slice(-1);
      return [card!, above!].map((view) => [levelOf(view), layersOf(view)]);
    };
    const before = shadows();
    expect(before.map(([level, layers]) => [level, (layers as unknown[]).length])).toEqual([
      ['card', 1],
      ['held', 1],
    ]);

    await touchCard();
    const seen = [heldShadow()];
    for (let ms = 0; ms < 400; ms += 40) {
      await advance(40);
      seen.push(heldShadow());
      expect(shadows()).toEqual(before);
    }
    expect([seen[0], seen.at(-1)]).toEqual([0, 1]);
    expect(seen.some((part) => part! > 0 && part! < 1)).toBe(true);
    // Its own never changes.
    const own = screen.getAllByTestId('card-shadow', hidden).at(-1)!;
    expect(own.props.jestAnimatedStyle?.value ?? {}).toEqual({});
    await leaveCard();
  });

  test('sent behind by a button, a finger still on it, it is flat again', async () => {
    const { to } = await show({ front: 1 });
    await layOut('b');
    await touchCard({ x: WIDTH - 32, y: 0 });
    await advance(600);
    const leans = () => {
      const [step] = drawnStyle(within(slot('b')!).getByTestId('card-lean', hidden)).transform!;
      return 'perspective' in step!;
    };
    expect(leans()).toBe(true);

    // « Précédente », by another finger: iOS has not told the first one is given up.
    await to({ front: 0 });
    await advance(400);

    expect(leans()).toBe(false);
    await leaveCard();
  });
});

describe('The rest of the pile shows', () => {
  /** How much of it shows under the card in front, in points. */
  const shows = (key: string) => {
    const { y, scale } = look(key);
    return Math.round((y + scale * HEIGHT - HEIGHT) * 10) / 10;
  };

  test('The rest of the pile shows by its edge', async () => {
    const cards = cardsOf(3);
    const { to } = await show({ front: 0, cards });
    for (const key of ['b', 'edge']) {
      await layOut(key);
    }
    expect([shows('b'), shows('edge')]).toEqual([8, 16]);

    // The whole pile goes up by one place, however far the finger goes.
    await takeCard(1 / 6);
    await advance(16);
    expect([shows('b'), shows('edge')]).toEqual([4, 12]);
    await moveCard(0.5);
    await advance(16);
    expect([shows('b'), shows('edge')]).toEqual([0, 8]);
    await moveCard(0.1);
    await letGo();
    await advance(1_000);
    expect([shows('b'), shows('edge')]).toEqual([8, 16]);

    await to({ front: 1, cards });
    await advance(400);
    await layOut('c');
    expect([shows('c'), edge()]).toEqual([8, null]);
  });

  test('let go past the third, the pile goes on from where the finger had it', async () => {
    const { to } = await show({ front: 0 });
    for (const key of ['b', 'edge']) {
      await layOut(key);
    }
    await takeCard(0.4);
    await advance(16);
    expect(shows('edge')).toBe(8);
    await letGo(900);
    await advance(16);

    // « c » takes the place of the edge, which is then the one of « d ».
    await to({ front: 1 });
    const sizes = [look('c').scale];
    for (let frame = 0; frame < 20; frame += 1) {
      await advance(16);
      sizes.push(look('c').scale);
      expect(look('c').opacity).toBe(1);
    }
    expect(sizes.map((size) => Number(size.toFixed(3)))).toEqual(sizes.map(() => 0.95));
    expect(look('edge')).toMatchObject({ opacity: 1, scale: 0.9 });
  });

  test('let go past the third, the new edge comes out of nothing too', async () => {
    const { to } = await show({ front: 0 });
    await takeCard(0.4);
    await letGo(900);
    await advance(16);
    await to({ front: 1 });

    // In its place already, the finger having taken the pile up: unseen there.
    const seen = [look('edge').opacity];
    for (let frame = 0; frame < 16; frame += 1) {
      await advance(16);
      seen.push(look('edge').opacity);
    }
    expect([seen[0], seen.at(-1)]).toEqual([0, 1]);
    expect(seen[2]).toBeGreaterThan(0);
    expect(seen[2]).toBeLessThan(1);
  });

  test('a card behind is at its place from its first image, before iOS tells its size', async () => {
    const { to } = await show({ front: 0 });
    await fireEvent(screen.getByTestId('card-deck'), 'layout', {
      nativeEvent: { layout: { x: 16, y: 100, width: WIDTH - 32, height: HEIGHT } },
    });

    await to({ front: 1 });
    // From the place of the edge, and the edge from one place deeper.
    expect([shows('c'), shows('edge')]).toEqual([16, 24]);
    await advance(400);
    expect([shows('c'), shows('edge')]).toEqual([8, 16]);

    await to({ front: 0 });
    expect(shows('edge')).toBe(8);
  });

  test('« Précédente » pushes the pile back', async () => {
    const { to } = await show({ front: 1 });
    expect(look('edge').scale).toBe(0.9);

    await to({ front: 0 });
    /** The edge that was there, then the new one: where the next card was, behind the one that comes. */
    const edges = () =>
      screen.getAllByTestId('deck-edge', hidden).map((host) => drawnStyle(host).opacity);
    expect(edges()).toEqual([1, 1]);
    await advance(100);
    const [old, now] = edges() as [number, number];
    expect(old).toBeGreaterThan(0);
    expect(old).toBeLessThan(1);
    expect(now).toBe(1);
    await advance(300);
    expect(edges()).toEqual([1]);
    expect([look('b').scale, look('edge').scale]).toEqual([0.95, 0.9]);
  });

  test('The edge of the pile is silent and leaves its room to large texts', async () => {
    await show({ front: 0 });
    expect(edge()).toHaveProp('accessibilityElementsHidden', true);
    expect(edge()).toHaveProp('pointerEvents', 'none');
    expect(edge()!.children).toEqual([]);
    expect(layersOf(edge()!)).toEqual([]);
    await screen.unmount();

    await act(async () => Dimensions.set({ window: { ...window, fontScale: 2 } }));
    await show({ front: 0 });
    expect(edge()).toBeNull();
    // The card after the next then comes out of nothing, as nothing was there.
    expect(look('b')).toMatchObject({ opacity: 1, scale: 0.95 });
  });
});

describe('A card passed leaves over the next one', () => {
  test('the next card waits behind, smaller and lower, silent, without touch', async () => {
    await show({ front: 0 });
    await layOut('b');
    await advance(400);

    // Its lower edge is 8 points under the one of the card in front.
    const { y, scale, opacity } = look('b');
    expect([scale, opacity]).toEqual([0.95, 1]);
    expect(y + scale * HEIGHT).toBeCloseTo(HEIGHT + 8);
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
    expect(y + scale * HEIGHT).toBeCloseTo(HEIGHT + 8);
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

  test('the card after takes the place of the edge that showed, and its own from there', async () => {
    const { to } = await show({ front: 0 });
    const edge = look('edge');
    expect(edge).toMatchObject({ opacity: 1, scale: 0.9 });

    await to({ front: 1 });
    expect(look('c')).toMatchObject({ opacity: 1, scale: 0.9 });
    // Another edge comes out of nothing behind it.
    expect(look('edge').opacity).toBe(0);
    await advance(400);
    expect(look('c')).toMatchObject({ opacity: 1, scale: 0.95 });
    expect(look('edge')).toEqual(edge);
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

/** As a card of « À lire »: one side takes it out, the other leaves it there. */
const reading: Sides = {
  right: { word: 'Épingler', color: 'warning', leaves: false },
  left: { word: 'Lu', color: 'accent', leaves: true },
};

describe('Each side has its way', () => {
  test('a card leaves by the left where its side does, over the next one', async () => {
    const { to } = await show({ front: 0, sides: reading });
    await takeCard(-0.5);
    await advance(16);
    // It follows the finger past the third, and the next one is at its place.
    expect(look('a').x).toBe(-375);
    expect(look('b')).toMatchObject({ y: 0, scale: 1 });
    await letGo(-900);
    expect([onLeft.mock.calls, onRight.mock.calls]).toEqual([[[{ key: 'a' }]], []]);
    await to({ front: 1, sides: reading, goal: 'left' });

    const places: number[] = [];
    while (slot('a') !== null) {
      places.push(look('a').x);
      await advance(16);
    }
    expect(places.every((x, index) => index === 0 || x <= places[index - 1]!)).toBe(true);
    expect(places.at(-1)).toBeLessThan(-WIDTH);
    expect(look('b')).toEqual(AT_REST);
  });

  test('a card that acts on the right without leaving resists there, and comes back', async () => {
    await show({ front: 0, sides: reading });
    await takeCard(0.5);
    await advance(16);
    expect(look('a').x).toBeCloseTo(250 + 125 * 0.35);
    // No other card is on its way.
    expect(look('b').scale).toBe(0.95);
    await letGo();
    expect([onRight.mock.calls, onLeft.mock.calls]).toEqual([[[{ key: 'a' }]], []]);
    await advance(1_000);
    expect(look('a')).toEqual(AT_REST);
    expect(drawn()).toEqual(['card:b', 'card:a']);
  });

  test('past the third it aims on the side where it leaves, never on the one where it stays', async () => {
    await show({ front: 0, sides: reading });
    const aims = () => onAim.mock.calls.splice(0).map(([, aimed]: [unknown, boolean]) => aimed);
    aims();
    await takeCard(-0.4);
    expect(aims()).toEqual([true]);
    await moveCard(0.4);
    expect(aims()).toEqual([false]);
    await letGo();
    expect(aims()).toEqual([false]);
  });

  test('called back from the left, the pile goes back with it', async () => {
    await show({ front: 0, sides: reading });
    await takeCard(-0.2);
    await advance(16);
    const taken = look('b').scale;
    await letGo(900);
    const sizes = [taken];
    for (let frame = 0; frame < 40; frame += 1) {
      await advance(16);
      sizes.push(look('b').scale);
    }
    // At once, and without going the other way first.
    expect(sizes[1]).toBeLessThan(taken);
    expect(sizes.every((size, index) => index === 0 || size <= sizes[index - 1]! + 1e-6)).toBe(
      true,
    );
    expect(look('b').scale).toBeCloseTo(0.95);
  });

  test('a card with nothing on the right does not move there', async () => {
    await show({ front: 0, sides: { ...reading, right: null } });
    expect(screen.queryByTestId('card-word:right', hidden)).toBeNull();

    await takeCard(0.4);
    await advance(16);
    expect(look('a')).toEqual(AT_REST);
    await letGo(900);
    expect(onRight).not.toHaveBeenCalled();
  });

  test('what is around the card has the finger on a side where it does nothing', async () => {
    const limits = () => {
      const { config } = getByGestureTestId('card-pan') as unknown as {
        config: Record<string, number | undefined>;
      };
      return ['activeOffsetXStart', 'activeOffsetXEnd', 'failOffsetXStart', 'failOffsetXEnd'].map(
        (name) =>
          Number.isFinite(config[name])
            ? Math.sign(config[name]!) * Math.min(Math.abs(config[name]!), 1_000)
            : null,
      );
    };
    const { to } = await show({ front: 0, sides: { ...reading, left: null } });
    expect(limits()).toEqual([null, 12, -12, null]);
    await to({ front: 0, sides: { ...reading, right: null } });
    expect(limits()).toEqual([-12, null, null, 12]);
    // Never taken: it only leans while it is held.
    await to({ front: 0, sides: { right: null, left: null } });
    expect(limits()).toEqual([-1_000, 1_000, -12, 12]);
  });

  test('passed by a button, it goes off by the left when it is told so, and comes back from there', async () => {
    const { to } = await show({ front: 0, goal: 'left' });
    await to({ front: 1, goal: 'left' });
    await advance(160);
    expect(look('a').x).toBeLessThan(0);
    await advance(1_000);
    expect(slot('a')).toBeNull();

    await to({ front: 0, goal: 'left' });
    expect(look('a').x).toBeLessThan(-WIDTH);
    await advance(1_000);
    expect(look('a')).toEqual(AT_REST);
  });
});

describe('The cards that follow may change', () => {
  const named = (...keys: string[]) => keys.map((key) => ({ key }));
  /** The cards VoiceOver is sent to. */
  const focusing = () =>
    screen.queryAllByTestId('takes-focus', hidden).map((node) => node.props.children);

  test('the card on its way out goes on when those behind change', async () => {
    const { to } = await show({ front: 0, cards: named('a', 'b', 'c') });
    await to({ front: 1, cards: named('a', 'b', 'c', 'd') });
    await advance(120);
    const before = look('a').x;
    expect(before).toBeGreaterThan(0);

    // Another card came last, then another in front.
    await to({ front: 1, cards: named('a', 'b', 'd', 'e') });
    await advance(16);
    expect(look('a').x).toBeGreaterThan(before);
    expect(drawn()).toEqual(['card:d', 'card:b', 'card:a']);
    await to({ front: 1, cards: named('a', 'z', 'b', 'd') });
    await advance(16);
    expect(look('a').x).toBeGreaterThan(before);
    expect(drawn()).toEqual(['card:b', 'card:z', 'card:a']);
    expect(look('z')).toEqual(AT_REST);
    expect(focusing()).toEqual([]);

    await advance(1_000);
    expect(drawn()).toEqual(['card:b', 'card:z']);
    expect(look('b').scale).toBe(0.95);
  });

  test('a card called back comes back over cards that changed', async () => {
    const { to } = await show({ front: 0, cards: named('a', 'b', 'c') });
    await to({ front: 1, cards: named('a', 'b', 'c') });
    await advance(1_000);
    await to({ front: 0, cards: named('a', 'b', 'd') });

    expect(look('a').x).toBeGreaterThan(WIDTH);
    expect(focusing()).toEqual(['a']);

    // Another one takes its place meanwhile: it is simply there.
    await advance(50);
    await to({ front: 0, cards: named('z', 'a', 'b') });
    await advance(16);
    expect(look('z')).toEqual(AT_REST);
    expect(focusing()).toEqual([]);
    await advance(1_000);
    expect(drawn()).toEqual(['card:a', 'card:z']);
    expect(look('a').scale).toBe(0.95);
  });
});

describe('A pile fans out', () => {
  const SHEET = '#336699';
  const open = async (share: number) => {
    await act(async () => fanned.set(share));
    await advance(16);
  };

  test('the cards behind come out above the one in front, turned each to its side', async () => {
    await show({ front: 0, colour: SHEET });
    for (const key of ['b', 'edge']) {
      await layOut(key);
    }
    // Closed, they are smaller, behind it, and nothing of them goes past it.
    expect(look('b')).toMatchObject({ y: 0, turn: 0, scale: 0.95 });
    expect(look('edge')).toMatchObject({ y: 0, turn: 0, scale: 0.9 });
    expect(StyleSheet.flatten(edge()!.props.style).backgroundColor).toBe(SHEET);

    await open(0.5);
    expect(look('b').y).toBeCloseTo(-FAN.rise / 2);
    expect(look('b').turn).toBeCloseTo(FAN.turns[0] / 2);
    await open(1);
    expect(look('b').y).toBeCloseTo(-FAN.rise);
    expect(look('b').turn).toBeCloseTo(FAN.turns[0]);
    expect(look('edge').y).toBeCloseTo(-2 * FAN.rise);
    expect(look('edge').turn).toBeCloseTo(FAN.turns[1]);
    expect(look('a')).toEqual(AT_REST);
  });

  test('a card taken away, the next one straightens as it comes to its place', async () => {
    const { to } = await show({ front: 0, colour: SHEET });
    await open(1);
    await takeCard(1 / 6);
    await advance(16);
    expect(look('b').y).toBeCloseTo(-FAN.rise / 2);
    expect(look('b').turn).toBeCloseTo(FAN.turns[0] / 2);
    await moveCard(0.4);
    await letGo(900);
    await to({ front: 1, colour: SHEET });
    await advance(1_000);
    expect(look('b')).toEqual(AT_REST);
    expect(look('c').turn).toBeCloseTo(FAN.turns[0]);
  });

  test('a card a finger took by a corner turns around its centre once it is behind', async () => {
    const { to } = await show({ front: 1, colour: SHEET });
    await layOut('b');
    await open(1);
    await takeCard(0.1, { x: 20, y: HEIGHT - 20 });
    await letGo();
    await advance(1_000);
    await to({ front: 0, colour: SHEET });
    await advance(1_000);

    // What it turns around, from its top: the sum of what is moved before the turn.
    const { transform = [] } = drawnStyle(slot('b')!);
    const turn = transform.findIndex(
      ({ rotate }) => ![undefined, '0deg'].includes(rotate as never),
    );
    const down = transform
      .slice(0, turn)
      .reduce((total, step) => total + Number(step.translateY ?? 0), 0);
    const across = transform
      .slice(0, turn)
      .reduce((total, step) => total + Number(step.translateX ?? 0), 0);
    expect(transform[turn]).toEqual({ rotate: `${FAN.turns[0]}deg` });
    expect(down).toBeCloseTo(HEIGHT / 2 - FAN.rise);
    expect(across).toBeCloseTo(0);
  });

  test('nothing is drawn as the page scrolls, but for a card on its way out', async () => {
    await show({ front: 0, colour: SHEET });
    const before = look('a');
    await act(async () => scroll.set(400));
    await advance(16);
    expect(look('a')).toEqual(before);
  });

  test('it stays closed with reduced motion, and at the accessibility sizes', async () => {
    reduceMotion(true);
    await show({ front: 0, colour: SHEET });
    await open(1);
    expect([look('b'), edge()]).toEqual([AT_REST, null]);

    reduceMotion(false);
    resetReducedMotion();
    await act(async () => Dimensions.set({ window: { ...window, fontScale: 2 } }));
    await show({ front: 0, colour: SHEET });
    await open(1);
    expect(look('b')).toMatchObject({ y: 0, turn: 0 });
    expect(edge()).toBeNull();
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
    expect(screen.getAllByTestId('deck-edge', hidden)).toHaveLength(1);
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

  test('With reduced motion the held card stays flat', async () => {
    await show({ front: 0 });
    await layOut('a');
    expect(edge()).toBeNull();
    await touchCard();
    await advance(600);
    expect([lean(), heldShadow()]).toEqual([FLAT, 0]);
    await leaveCard();
    await takeCard(0.2);
    await advance(300);
    expect([lean(), heldShadow()]).toEqual([FLAT, 0]);
    await letGo();
  });

  test('a card let go too early is at its place at once', async () => {
    await show({ front: 0 });
    await takeCard(0.2);
    await letGo();
    await advance(16);

    expect(look('a')).toEqual(AT_REST);
  });
});

describe('The pile steps aside to let a card go under it', () => {
  /** The cards of a pile, in the order of `keys`, `a` being in front. */
  const pile = (keys: string) => [...keys].map((key) => ({ key }));
  /** Put off: the first one of `keys` goes last. */
  const putOff = (keys: string): Props => ({
    front: 0,
    cards: pile(keys.slice(1) + keys[0]),
    move: { key: keys[0]!, way: 'under' },
  });
  const level = (key: string) => StyleSheet.flatten(slot(key)!.props.style).zIndex;
  /** Where the resting pile has a card, this deep. */
  const resting = (depth: number) => ({
    x: 0,
    y: expect.closeTo(depth * (8 + 0.05 * HEIGHT), 6),
    turn: 0,
    scale: Number((1 - 0.05 * depth).toFixed(4)),
    opacity: 1,
  });
  const strips = () =>
    screen
      .queryAllByTestId('shuffle-strip', hidden)
      .map((node) => [
        String(StyleSheet.flatten(node.props.style).backgroundColor),
        drawnStyle(node).opacity,
      ]);
  const measured = async () => {
    await fireEvent(screen.getByTestId('card-deck'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 400, height: HEIGHT } },
    });
  };
  /** A pile laid out, `keys` in order. */
  const showPile = async (keys: string) => {
    const deck = await show({ front: 0, cards: pile(keys) });
    await measured();
    for (const key of keys.slice(0, 2)) {
      await layOut(key);
    }
    if (edge() !== null) {
      await layOut('edge');
    }
    return deck;
  };

  test('the card is drawn out on the left, over the others, then goes under them', async () => {
    const { to } = await showPile('abcde');

    await to(putOff('abcde'));
    await advance(360);
    expect(look('a').x).toBeCloseTo(-0.41 * 400, 0);
    expect(look('a').scale).toBeCloseTo(0.64, 2);
    expect([look('b').x, look('c').x, look('edge').x]).toEqual(
      [0, 0, 0].map(() => expect.closeTo(0.23 * 400, 0)),
    );
    expect(level('a')).toBeGreaterThan(level('b')!);
    expect(level('b')).toBeGreaterThan(level('c')!);
    // Four edges, each in the colour of its card.
    expect(strips().sort()).toEqual([
      ['blue', 1],
      ['gold', 1],
      ['green', 1],
      ['red', 1],
    ]);

    await advance(80);
    expect(level('a')).toBeLessThan(level('c')!);

    await advance(600);
    await layOut('c');
    expect(drawn()).toEqual(['card:c', 'card:b']);
    expect(look('b')).toEqual(AT_REST);
    expect(look('c')).toEqual(resting(1));
    expect(look('edge')).toEqual(resting(2));
    expect(strips()).toEqual([]);
    expect(level('b')).toBeUndefined();
  });

  test('nothing jumps as the seats are given, nor as they are taken back', async () => {
    const { to } = await showPile('abcd');
    const before = [look('a'), look('b')];
    await to(putOff('abcd'));
    await advance(16);
    [look('a'), look('b')].forEach((now, index) => {
      expect(now.x).toBeCloseTo(before[index]!.x, 0);
      expect(now.y).toBeCloseTo(before[index]!.y, 0);
      expect(now.scale).toBeCloseTo(before[index]!.scale, 2);
    });

    await advance(760);
    const last = [look('b'), look('edge')];
    await advance(200);
    [look('b'), look('edge')].forEach((now, index) => {
      expect(now.x).toBeCloseTo(last[index]!.x, 0);
      expect(now.y).toBeCloseTo(last[index]!.y, 0);
      expect(now.scale).toBeCloseTo(last[index]!.scale, 2);
    });
  });

  test('nor in an image drawn before the seats reach the UI thread', async () => {
    const { to } = await showPile('abcde');
    const shown = () => {
      const keys = drawn().map((name) => name.replace('card:', ''));
      return Object.fromEntries(keys.map((key) => [key, look(key)]));
    };
    /** Goes on by frames for `ms`: how far the furthest card was then from where it was a frame before. */
    const jumps = async (ms: number) => {
      const seen: number[] = [];
      let before = shown();
      for (let at = 0; at < ms; at += 8) {
        between = [];
        await advance(8);
        for (const [key, now] of between.flatMap((image) => Object.entries(image))) {
          const was = before[key] ?? now;
          seen.push(Math.abs(now.x - was.x), Math.abs(now.y - was.y));
        }
        before = shown();
      }
      expect(seen).not.toEqual([]);
      return Math.max(...seen);
    };
    const away = { front: 0, cards: pile('bcdea') };
    const back: Props = { front: 0, cards: pile('abcde'), move: { key: 'a', way: 'over' } };

    // It starts, then ends.
    await to({ ...away, move: { key: 'a', way: 'under' } });
    expect(await jumps(40)).toBeLessThan(1);
    await advance(710);
    expect(await jumps(100)).toBeLessThan(1);
    await advance(5_000);
    await to(back);
    expect(await jumps(40)).toBeLessThan(1);
    await advance(510);
    expect(await jumps(100)).toBeLessThan(1);

    // Turned round, then another one put off, the pile being aside.
    await advance(5_000);
    await to({ ...away, move: { key: 'a', way: 'under' } });
    await advance(260);
    await to(back);
    expect(await jumps(40)).toBeLessThan(12);
    await advance(5_000);
    await to({ ...away, move: { key: 'a', way: 'under' } });
    await advance(300);
    await to(putOff('bcdea'));
    expect(await jumps(40)).toBeLessThan(12);
  });

  test('two cards change places', async () => {
    const { to } = await showPile('ab');

    await to(putOff('ab'));
    await advance(360);
    expect(look('a').x).toBeLessThan(-100);
    expect(look('b').x).toBeGreaterThan(50);
    await advance(1_000);

    expect(look('b')).toEqual(AT_REST);
    expect(look('a')).toEqual(resting(1));
  });

  test('brought back, it goes the same way round, over the others', async () => {
    const { to } = await showPile('abcde');
    await to(putOff('abcde'));
    await advance(6_000);

    await to({ front: 0, cards: pile('abcde'), move: { key: 'a', way: 'over' } });
    await layOut('a');
    await advance(16);
    // It comes from under the pile, where it is not seen.
    expect(look('a').opacity).toBeLessThan(0.1);
    await advance(296);
    expect(look('a').x).toBeCloseTo(-0.41 * 400, -1);
    expect(level('a')).toBeLessThan(level('b')!);
    await advance(40);
    expect(level('a')).toBeGreaterThan(level('b')!);
    await advance(270);

    expect(look('a')).toEqual(AT_REST);
    expect(look('b')).toEqual(resting(1));
    expect(drawn()).toEqual(['card:b', 'card:a']);
  });

  test('called back on its way, it turns round from where it is', async () => {
    const { to } = await showPile('abcde');
    await to(putOff('abcde'));
    await advance(345);
    const { x } = look('a');
    expect(x).toBeLessThan(-150);

    await to({ front: 0, cards: pile('abcde'), move: { key: 'a', way: 'over' } });
    await advance(16);
    expect(Math.abs(look('a').x - x)).toBeLessThan(5);
    await advance(800);
    expect(look('a')).toEqual(AT_REST);
  });

  test('a card passed meanwhile leaves at once, and the pile goes to its place', async () => {
    const { to } = await showPile('abcde');
    await to(putOff('abcde'));
    await advance(225);
    const aside = look('b');

    await to({ front: 1, cards: pile('bcdea'), move: null });
    await advance(16);
    expect(look('b').x).toBeGreaterThan(aside.x - 10);
    expect(slot('c')).toHaveProp('accessibilityElementsHidden', false);
    expect(drawn().length).toBeLessThanOrEqual(3);
    // The pile is back, then the one that leaves is gone.
    await advance(300);
    await advance(600);

    expect(drawn()).toEqual(['card:d', 'card:c']);
    expect(look('c')).toEqual(AT_REST);
    await layOut('d');
    expect(look('d')).toEqual(resting(1));
  });

  test('a card on its way out goes on as the next one is put off, or brought back', async () => {
    const goal = { x: 200, y: 400, scale: 0.2 };
    const { to } = await showPile('abcde');
    await to({ front: 1, goal, cards: pile('abcde') });
    await advance(100);
    const { y } = look('a');

    await to({ front: 1, goal, cards: pile('acdeb'), move: { key: 'b', way: 'under' } });
    await advance(50);
    expect(look('a').y).toBeGreaterThan(y);
    expect(level('a')).toBeGreaterThan(level('b')!);
    expect(drawn().sort()).toEqual(['card:a', 'card:b', 'card:c']);
    await to({ front: 1, goal, cards: pile('abcde'), move: { key: 'b', way: 'over' } });
    await advance(50);
    expect(look('a').scale).toBeLessThan(0.7);
    expect(drawn()).toHaveLength(3);

    await advance(300);
    expect(slot('a')).toBeNull();
    await advance(1_000);
    expect(drawn()).toEqual(['card:c', 'card:b']);
    expect(look('b')).toEqual(AT_REST);
  });

  test('one that goes out of the pile keeps its way as the next one is put off', async () => {
    const { to } = await showPile('abcd');
    await to({ front: 0, cards: pile('bcd'), move: { key: 'a', way: 'out' } });
    await advance(100);
    onGoal.mockClear();

    await to(putOff('bcd'));
    await advance(50);

    expect(slot('a')).not.toBeNull();
    expect(onGoal.mock.calls.filter(([key]) => key === 'a')).toContainEqual(['a', 'out']);
    expect(onGoal.mock.calls).not.toContainEqual(['a', undefined]);
  });

  test('one that dissolves keeps its goal, whatever is done to the next one', async () => {
    const fading = { x: 0, y: 40, scale: 0.72, dissolves: true };
    const { to } = await showPile('abcd');
    await to({
      front: 0,
      goal: fading,
      cards: pile('bcd'),
      move: { key: 'a', way: 'out' },
    });
    await advance(150);
    const opacity = Number(look('a').opacity);
    expect(opacity).toBeLessThan(0.9);

    await to({ ...putOff('bcd'), goal: { x: 0, y: -900, scale: 0.9 } });
    await advance(16);
    expect(look('a').opacity).toBeLessThanOrEqual(opacity);
    expect(look('a').y).toBeLessThan(41);
  });

  test.each([
    ['turned round on its way', 450],
    ['brought back once it was over', 6000],
  ])(
    'a card called back while the pile is still aside for one %s comes over it',
    async (_, wait) => {
      const { to } = await showPile('abcde');
      await to({ front: 1, cards: pile('abcde') });
      await advance(600);
      await to({ front: 1, cards: pile('acdeb'), move: { key: 'b', way: 'under' } });
      await advance(wait);
      await to({ front: 1, cards: pile('abcde'), move: { key: 'b', way: 'over' } });
      await advance(150);

      await to({ front: 0, cards: pile('abcde'), move: null });
      await advance(16);
      const all = screen.getAllByTestId(/^(card:|deck-edge)/, hidden);
      const called = all.findIndex((view) => view.props.testID === 'card:a');
      const heightOf = (view: (typeof all)[number]) =>
        Number(StyleSheet.flatten(view.props.style).zIndex ?? 0);
      expect(all.length).toBeGreaterThan(2);
      // Of two on the same level, the last drawn is over the other.
      all.forEach((view, rank) => {
        if (rank !== called) {
          expect(heightOf(all[called]!)).toBeGreaterThanOrEqual(heightOf(view));
          if (heightOf(view) === heightOf(all[called]!)) {
            expect(called).toBeGreaterThan(rank);
          }
        }
      });
    },
  );

  test.each(['the size of the text', '« Réduire les animations »'])(
    'the pile that %s closes meanwhile does not go on once it opens again',
    async (setting) => {
      const { to } = await showPile('abcde');
      const change = (closed: boolean) =>
        act(async () => {
          if (setting === 'the size of the text') {
            Dimensions.set({ window: { ...window, fontScale: closed ? 2 : 1 } });
          } else {
            jest
              .mocked(AccessibilityInfo.addEventListener)
              .mock.calls.forEach(([type, listener]) => {
                if (type === 'reduceMotionChanged') {
                  (listener as (reduced: boolean) => void)(closed);
                }
              });
          }
        });
      await to(putOff('abcde'));
      await advance(225);
      await change(true);
      await advance(50);
      expect(strips()).toEqual([]);
      expect(look('b')).toMatchObject({ x: 0, scale: 1 });

      await change(false);
      await advance(50);
      expect(strips()).toEqual([]);
      expect(slot('b')).toHaveProp('pointerEvents', 'auto');

      // Nor does the next one start from it.
      await to({ front: 0, cards: pile('abcde'), move: { key: 'a', way: 'over' } });
      await advance(24);
      expect(look('b').x).toBeLessThan(10);
      expect(look('a').opacity).toBeLessThan(0.1);
      await advance(1_000);
      expect(look('a')).toEqual(AT_REST);
    },
  );

  test('another one put off meanwhile starts with the pile already aside', async () => {
    const { to } = await showPile('abcde');
    await to(putOff('abcde'));
    await advance(300);
    expect(look('c').x).toBeCloseTo(0.23 * 400, 0);

    await to(putOff('bcdea'));
    await advance(16);
    expect(look('c').x).toBeCloseTo(0.23 * 400, 0);
    expect(slot('a')).toBeNull();
    await advance(1_100);

    expect(drawn()).toEqual(['card:d', 'card:c']);
    expect(look('c')).toEqual(AT_REST);
  });

  test('one soon after another goes faster, a later one does not', async () => {
    const { to } = await showPile('abcde');
    /** How long the pile is aside (ms), once this is done. */
    const lasts = async (next: Props) => {
      await to(next);
      let ms = 0;
      for (; strips().length > 0; ms += 10) {
        await advance(10);
      }
      return ms;
    };

    const first = await lasts(putOff('abcde'));
    await advance(2_000 - first);
    const second = await lasts(putOff('bcdea'));
    await advance(5_000 - second);
    const third = await lasts(putOff('cdeab'));

    // By steps of ten: 790 ms, then 64 % of it.
    expect(first).toBe(790);
    expect(second).toBe(510);
    expect(third).toBe(first);

    await advance(5_000);
    const back = await lasts({ front: 0, cards: pile('cdeab'), move: { key: 'c', way: 'over' } });
    expect(back).toBe(600);
  });

  test('no finger takes a card until the pile is back', async () => {
    const { to } = await showPile('abc');
    await to(putOff('abc'));
    await advance(225);
    expect(slot('b')).toHaveProp('pointerEvents', 'none');
    expect(() => getByGestureTestId('card-pan')).toThrow();

    await advance(1_000);
    expect(slot('b')).toHaveProp('pointerEvents', 'auto');
    expect(getByGestureTestId('card-pan')).toHaveProperty('config.enabled', true);
  });

  test('a card read down is drawn out from where it is seen, and ends at its place', async () => {
    const { to } = await showPile('ab');
    await act(async () => scroll.set(200));
    await to(putOff('ab'));
    // The screen goes back to its top for the next card.
    await act(async () => scroll.set(-100));
    await advance(16);
    expect(look('a').y).toBeLessThan(-200);

    await advance(1_500);
    expect(look('a')).toEqual(resting(1));
  });

  test('With reduced motion a card put off fades in place', async () => {
    reduceMotion(true);
    const { to } = await showPile('abc');

    await to(putOff('abc'));
    expect(slot('b')).toHaveProp('pointerEvents', 'auto');
    expect(look('b')).toEqual(AT_REST);
    await advance(100);
    const { opacity, ...place } = look('a');
    expect(place).toEqual({ x: 0, y: 0, turn: 0, scale: 1 });
    expect(opacity).toBeGreaterThan(0);
    expect(opacity).toBeLessThan(1);
    expect(strips()).toEqual([]);
    await advance(400);
    expect(slot('a')).toBeNull();
  });

  test('of two cards, the one that fades is not drawn twice, and waits behind', async () => {
    reduceMotion(true);
    const { to } = await showPile('ab');

    await to(putOff('ab'));
    expect(drawn()).toEqual(['card:b', 'card:a']);
    await advance(1_000);

    expect(drawn()).toEqual(['card:a', 'card:b']);
    expect(look('b')).toEqual(AT_REST);
  });

  test('at the accessibility sizes a card fades in its place, the pile staying', async () => {
    const { to } = await showPile('abc');
    await act(async () => Dimensions.set({ window: { ...window, fontScale: 2 } }));
    await to(putOff('abc'));
    await advance(150);

    expect(look('a')).toMatchObject({ x: 0, scale: 1 });
    expect(look('a').opacity).toBeLessThan(1);
    expect(strips()).toEqual([]);
    await advance(400);
    expect(slot('a')).toBeNull();
  });

  test('left meanwhile, the screen keeps no timer', async () => {
    const { to } = await showPile('abc');
    await advance(1_000);
    // The one of Reanimated for its next image.
    const atRest = jest.getTimerCount();
    await to(putOff('abc'));
    await advance(225);
    await screen.unmount();
    await advance(32);
    expect(jest.getTimerCount()).toBe(atRest);
  });
});

describe('A card leaves the pile, or comes back in it', () => {
  test('gone from the cards, it goes to its goal, the next one in its place', async () => {
    const goal = { x: 30, y: -400, scale: 0.9 };
    const { to } = await show({ front: 0, goal });
    await layOut('a');
    await layOut('b');

    await to({ front: 0, goal, cards: four.slice(1), move: { key: 'a', way: 'out' } });
    expect(slot('b')).toHaveProp('pointerEvents', 'auto');
    await advance(200);
    expect(look('a').y).toBeLessThan(-100);
    expect(look('a').scale).toBeLessThan(1);
    await advance(400);
    expect(slot('a')).toBeNull();
    expect(look('b')).toEqual(AT_REST);
    expect(screen.getByTestId('takes-focus')).toHaveTextContent('b');
  });

  test('one that dissolves fades all the way, from where it is seen', async () => {
    const goal = { x: 0, y: 40, scale: 0.72, dissolves: true };
    const { to } = await show({ front: 0, goal });
    await layOut('a');
    await act(async () => scroll.set(200));

    await to({ front: 0, goal, cards: four.slice(1), move: { key: 'a', way: 'out' } });
    await advance(140);
    const { opacity, scale, y } = look('a');
    expect(opacity).toBeLessThan(0.7);
    expect(opacity).toBeGreaterThan(0.1);
    expect(scale).toBeLessThan(0.95);
    expect(scale).toBeGreaterThan(0.72);
    expect(y).toBeGreaterThan(0);
    expect(y).toBeLessThan(40);
  });

  test('the last one leaves over the end, and comes back from where it went', async () => {
    const goal = { x: 0, y: -400, scale: 0.9 };
    const one = cardsOf(1);
    const { to } = await show({ front: 0, goal, cards: one });

    await to({ front: 0, goal, cards: [], move: { key: 'a', way: 'out' } });
    expect(screen.getByText('Fin')).toBeVisible();
    await advance(400);
    expect(slot('a')).toBeNull();

    await to({ front: 0, goal, cards: one, move: { key: 'a', way: 'in' } });
    await advance(16);
    expect(look('a').y).toBeLessThan(-200);
    await advance(400);
    expect(look('a')).toEqual(AT_REST);
  });

  test('what was done before the deck was shown does not move it', async () => {
    await show({ front: 0, move: { key: 'd', way: 'under' } });
    expect(drawn()).toEqual(['card:b', 'card:a']);
    expect(look('a')).toEqual(AT_REST);
  });
});
