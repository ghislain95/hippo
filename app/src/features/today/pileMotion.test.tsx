// How the pile of « À lire » moves on Aujourd'hui (today-pile design D4, D5), on the real engine of
// Reanimated. The deck itself: `ui/motion/CardDeck.test.tsx`.
// What moves here, before the app, whose test library puts the mock of Reanimated back for what is loaded
// after it.
import '@/ui/motion/CardDeck';
import '@/ui/motion/useFan';
import {
  advance,
  aroundEachTest,
  drawn,
  hidden,
  layOut,
  PHONE,
  restAt,
  showAt,
  today,
} from './scene/__fixtures__/scene';

import { act, fireEvent, within } from 'expo-router/testing-library';
import { AccessibilityInfo } from 'react-native';
import { setFontScale } from '@/features/library/__fixtures__/entries';
import { aCategory, anItem } from '@/features/offline/__fixtures__/builders';
import { drawnStyle } from '@/testing/motion';
import { leaveCard, letGo, takeCard, touchCard } from '@/testing/pan';
import { holdPress, takeByScroll, wait } from '@/testing/press';
import { chooseInMenu, settle, styleOf, type App, type AppOptions } from '@/testing/renderApp';
import { categoryFill } from '@/ui/colour';
import { FAN, FAN_ROOM } from '@/ui/motion/pile';
import { themeFor } from '@/ui/theme/theme';

import {
  buttonUnder,
  cardOf,
  frontTitle,
  items,
  placeShown,
  sideWord,
  unanswered,
  wordsUnder,
} from './__fixtures__/reading';

jest.unmock('react-native-reanimated');

aroundEachTest();

type Host = ReturnType<typeof drawn>;

const COLOURS = ['#3F71D3', '#2F7D4A', '#BC5805'];
const TITLE = 57;
const CARD = 300;
const BLOCK = { y: 1_400, height: TITLE + FAN_ROOM + CARD + 60 };

const three = (): AppOptions => ({
  content: {
    items: items(3).map((item, index) => ({ ...item, category_id: index + 1 })),
    categories: COLOURS.map((display_color, index) =>
      aCategory(index + 1, `Rayon ${index + 1}`, { display_color }),
    ),
  },
});

const slots = () => within(drawn('reading-deck')).getAllByTestId(/^card:/, hidden);
const place = (host: Host, y: number, height: number) =>
  fireEvent(host, 'layout', { nativeEvent: { layout: { x: 0, y, width: PHONE.width, height } } });

/** Aujourd'hui, whose « À lire » is `BLOCK`, further down than the screen. */
async function show(options = three()): Promise<App> {
  const app = await showAt('09:00', options);
  await layOut('today-reading', BLOCK.y, BLOCK.height);
  await layOut('reading-head', 0, TITLE);
  await layOut('reading-part', TITLE, BLOCK.height - TITLE);
  await layOut('reading-deck', FAN_ROOM, CARD);
  for (const slot of slots()) {
    await place(slot, 0, CARD);
  }
  await advance(50);
  return app;
}

/** How far the page is scrolled when the pile is up by this share of the window, from the tab bar. */
const whenPileIsAt = (share: number) =>
  BLOCK.y + TITLE - (PHONE.height - PHONE.bar - PHONE.tabs) + share * PHONE.height;

/** How a view is moved, once every step of its transform is added up. */
function poseOf(host: Host) {
  const steps = (drawnStyle(host).transform ?? []) as Record<string, number | string>[];
  const sum = (name: string) =>
    steps.reduce((total, step) => total + parseFloat(String(step[name] ?? 0)), 0);
  return { up: -sum('translateY'), turn: sum('rotate') };
}
/** The room for the fan, above the first card. */
const roomAbove = () => styleOf(drawn('reading-deck').parent!).paddingTop;
const behind = () => [slots()[0]!, drawn('deck-edge')];

describe('The pile fans out as it comes up the screen', () => {
  test('The cards behind come out as the pile comes up', async () => {
    await show();
    await restAt(whenPileIsAt(0.05));
    for (const card of behind()) {
      expect(poseOf(card).turn).toBeCloseTo(0);
    }

    await restAt(whenPileIsAt(0.6));

    const [next, last] = behind().map(poseOf);
    expect(next!.turn).toBeCloseTo(FAN.turns[0]);
    expect(last!.turn).toBeCloseTo(FAN.turns[1]);
    expect(Math.sign(next!.turn)).toBe(-Math.sign(last!.turn));
    expect(last!.up).toBeGreaterThan(next!.up);
    expect(next!.up).toBeGreaterThan(0);
    // The last one is a sheet of the colour of its category.
    expect(drawnStyle(drawn('deck-edge'))).toMatchObject({
      backgroundColor: categoryFill(COLOURS[2]!).fill,
    });
    // Its highest corner is under the words of the title, which end above the gap of the block.
    const corner = Math.sin((FAN.turns[1] * Math.PI) / 180) * (PHONE.width / 2 - 16);
    expect(2 * FAN.rise + corner - FAN_ROOM).toBeLessThan(themeFor('light').spacing.md);
  });

  test('The pile does not fan out with reduced motion', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    await show();

    await restAt(whenPileIsAt(0.6));

    expect(today().queryByTestId('deck-edge', hidden)).toBeNull();
    expect(slots().map((slot) => poseOf(slot).turn)).toEqual([0, 0]);
    expect(roomAbove()).toBe(0);
  });

  test('neither does it at an accessibility size, nor for one item alone', async () => {
    await show();
    expect(roomAbove()).toBe(FAN_ROOM);

    await setFontScale(1.786);
    expect(roomAbove()).toBe(0);
    await setFontScale(1);

    await showAt('09:00', { content: { items: items(1) } });
    expect(roomAbove()).toBe(0);
  });

  test('the pile keeps its room down to one card', async () => {
    const [first, second] = items(2);
    const app = await show({ content: { items: [first!, second!] } });

    await app.syncs({ items: [{ ...second!, read_status: 'read', read_progress: 1 }] });
    await settle();

    expect([frontTitle(), placeShown()]).toEqual(['Élément 1', null]);
    expect(roomAbove()).toBe(FAN_ROOM);
  });
});

test('The card in front of « À lire » keeps its size under the finger', async () => {
  await show();
  const { surface } = themeFor('light').colors;
  const card = () => cardOf(frontTitle()!);

  await touchCard({ x: PHONE.width - 40, y: CARD / 2 });
  await holdPress(card());
  await wait(200);

  expect(within(card()).getByTestId('ink-drop', hidden)).toBeOnTheScreen();
  expect(styleOf(card()).backgroundColor).toBe(surface);
  expect(drawnStyle(card()).transform ?? []).toEqual([]);
  const lean = within(slots().at(-1)!).getByTestId('card-lean', hidden);
  const steps = Object.assign({}, ...(drawnStyle(lean).transform ?? [])) as Record<string, string>;
  expect(Math.abs(parseFloat(steps.rotateY ?? '0'))).toBeGreaterThan(1);
  await takeByScroll(card());
  await leaveCard();
  await settle();
});

describe('A card goes off by the side of what sent it', () => {
  /** How far on the right the card of « Élément 1 » is, a moment after it was sent. */
  async function sent(send: () => Promise<void>): Promise<number> {
    const card = String(slots().at(-1)!.props.testID);
    await send();
    await advance(120);
    const steps = (drawnStyle(drawn(card)).transform ?? []) as { translateX?: number }[];
    return steps.reduce((sum, { translateX = 0 }) => sum + translateX, 0);
  }
  const READ_LEFT = { right: 'pin', left: 'read' } as const;
  const pressed = (word: string) => async () => {
    await fireEvent.press(buttonUnder('Élément 1', word));
  };
  const nextPressed = async () => {
    await fireEvent.press(today().getByTestId('reading-next', hidden));
  };
  const inMenu = () => chooseInMenu('Élément 1', 'Marquer comme lu');

  test.each([
    ['« Suivante »', undefined, nextPressed, 'left'],
    ['the first button', undefined, pressed('Lu'), 'right'],
    ['the second button', READ_LEFT, pressed('Lu'), 'left'],
    ['the menu, as the swipe to the right', undefined, inMenu, 'right'],
    ['the menu, as the swipe to the left', READ_LEFT, inMenu, 'left'],
    ['the menu, for what no swipe does', { right: 'pin', left: 'none' } as const, inMenu, 'right'],
  ])('%s', async (_, itemGestures, send, side) => {
    await show({ ...three(), ...unanswered, itemGestures });

    const across = await sent(send);

    expect(Math.abs(across)).toBeGreaterThan(20);
    expect(across > 0 ? 'right' : 'left').toBe(side);
  });
});

test('A card pinned by a swipe keeps the word of its side while it comes back', async () => {
  await show({ ...three(), ...unanswered });
  await takeCard(-0.5);
  await letGo();
  await settle(0);
  await advance(100);

  // Pinned already, as its button says.
  expect(wordsUnder('Élément 1')).toEqual(['Lu', 'Ne plus épingler']);
  expect(sideWord('left')?.word).toBe('Épingler');

  await advance(1_000);
  expect(sideWord('left')?.word).toBe('Ne plus épingler');
});

test('The room of the last card stays until the copy says that nothing is left', async () => {
  await show({ content: { items: items(1) }, ...unanswered });
  const room = () => styleOf(drawn('reading-room')).minHeight;
  await layOut('reading-room', 0, 412);
  expect(room()).toBeUndefined();

  await act(async () => {
    void fireEvent.press(buttonUnder('Élément 1', 'Lu'));
  });

  expect(frontTitle()).toBeNull();
  expect(room()).toBe(412);
  await settle(1_000);
  expect(today().queryByTestId('reading-room', hidden)).toBeNull();
});

describe('The copy changes under a finger', () => {
  const newer = () => anItem({ title: 'Tout neuf', created_at: '2026-12-01T09:00:00Z' });

  test('A newer item waits while a finger is on the card in front', async () => {
    const app = await show();
    await touchCard();

    await app.syncs({ items: [newer()] });
    await settle();
    expect([frontTitle(), placeShown()]).toEqual(['Élément 1', '2 sur 4']);

    await leaveCard();
    await settle();
    expect([frontTitle(), placeShown()]).toEqual(['Élément 1', '2 sur 4']);
  });

  test('the block takes no touch for 400 ms once a newer item came in front', async () => {
    const app = await show();
    const seen: string[] = [];
    const watch = setInterval(
      () => seen.push(`${frontTitle()} ${drawn('today-reading').props.pointerEvents}`),
      20,
    );

    await app.syncs({ items: [newer()] });
    await advance(400);
    clearInterval(watch);

    expect([...new Set(seen)]).toEqual(['Tout neuf none', 'Tout neuf auto']);
    const rested = seen.filter((shown) => shown === 'Tout neuf none').length * 20;
    expect(Math.abs(rested - 400)).toBeLessThanOrEqual(40);
  });
});
