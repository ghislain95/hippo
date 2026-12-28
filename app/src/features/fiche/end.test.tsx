// The end of a fiche (living-fiche design D7, D8; RG-75, RG-149): the check its ring draws, and the mascot
// that looks over the bar, then stays (fiche-end design D5, RG-162). On the app's real routes and the real
// engine of Reanimated; each of the mascot's movements is proven on the brick: `ui/art/MascotPeek.test.tsx`.
import { AccessibilityInfo, StyleSheet } from 'react-native';

import { drawnStyle, givenAnimation } from '@/testing/motion';
// What moves here, before the app, whose test library puts the mock of Reanimated back for what is
// loaded after it.
import '@/ui/art/MascotPeek';
import '@/ui/motion/Entrance';
import '@/ui/motion/Rise';
import '@/ui/motion/Unrolled';

import { act, screen, within } from 'expo-router/testing-library';
import { toastText } from '@/features/edition/__fixtures__/edition';

import {
  accepted,
  aFiche,
  FIVE,
  INK,
  inProgress,
  IPHONE,
  layOut,
  layOutBar,
  layOutInk,
  read,
  scrollTo,
  TITLE,
} from '@/features/fiche/__fixtures__/ending';
import { openFiche } from '@/features/fiche/__fixtures__/fiche';
import { setFontScale } from '@/features/library/__fixtures__/entries';
import { aCover } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { queued, unanswered } from '@/features/today/__fixtures__/reading';
import { copyWithBlock, itemCard, showReview } from '@/features/review/__fixtures__/review';
import {
  chooseFromMenu,
  ficheMenu,
  ficheProgress,
  goBack,
  inLibraryList,
  layOutFiche,
  press,
  scrollCommands,
  scrollFiche,
  settle,
  styleOf,
  topTitle,
} from '@/testing/renderApp';
import { aReview } from '@/testing/review';
import { resetSettings } from '@/testing/settings';
import { PEEK } from '@/ui/motion/movements';

jest.unmock('react-native-reanimated');

const hidden = { includeHiddenElements: true };
/** Further than the end of the template, whatever floats over the bottom. */
const PAST = 900;

const mascot = () => screen.queryByTestId('mascot-peek', hidden);
/** How high the top of the mascot is over the edge, in points; under 0, it is below it. */
function top(): number {
  const [place] = drawnStyle(screen.getByTestId('mascot-peeking', hidden)).transform!;
  return PEEK.frame - Number(place!.translateY);
}
/** How much of the mascot is over the edge, in points; 0 when nothing of it is. */
const above = () => (mascot() === null ? 0 : Math.max(top(), 0));
/** The edge it looks over, from the lower one of the screen: its frame goes on `SUNK` points under it. */
const edge = () => Number(styleOf(mascot()!).bottom) + SUNK;
/** Half the height of a button of the bar. */
const SUNK = 26;
/** Whether « J'ai lu » is in ink. */
const inInk = () => styleOf(screen.getByTestId('finish-ink', hidden)).opacity === 1;
const advance = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
/** The most of it that is seen during this time. */
async function highest(ms: number): Promise<number> {
  let most = above();
  for (let spent = 0; spent < ms; spent += 50) {
    await advance(50);
    most = Math.max(most, above());
  }
  return most;
}
/** The parts of the mascot that the engine moves by themselves. */
const moving = () =>
  within(mascot()!)
    .queryAllByTestId(/^mascot-/, hidden)
    .filter((part) => givenAnimation(part) !== null);
const eyeClosed = () =>
  drawnStyle(within(mascot()!).getByTestId('mascot-eyelid', hidden)).opacity === 1;
const pressRead = async () => {
  await act(async () =>
    screen.getByRole('button', { name: "J'ai lu" }).props.onClick({ nativeEvent: {} }),
  );
};
const isOpen = () => screen.queryByTestId('fiche-scroll') !== null;
const ring = () =>
  within(screen.getByTestId('fiche-reading-bar')).getByTestId('progress-ring', hidden);
/** What Reanimated was given of the way the check is drawn. */
const checkWay = (): Record<string, unknown> => ({
  ...StyleSheet.flatten(within(ring()).getByTestId('unrolled', hidden).props.jestInlineStyle),
});
/** How much of the check is hidden: '0%' once drawn. */
const checkLeft = () => {
  const { transform } = styleOf(within(ring()).getByTestId('unrolled', hidden));
  return (transform as [{ translateX: string }])[0].translateX;
};

beforeEach(async () => {
  resetSettings();
  await setFontScale(1);
});

afterEach(async () => {
  await setFontScale();
  jest.restoreAllMocks();
  await tearDown();
});

describe('The end of a fiche is told by its ring and by the mascot', () => {
  test('The mascot looks over the bar once', async () => {
    // What is recorded stays in the queue: the server of the tests does not hold it.
    await openFiche([aFiche(FIVE)], {
      writes: (writes) => {
        writes.networkOff = true;
      },
    });
    const end = await layOut();
    await layOutBar('fiche-reading-bar', 52);
    await scrollTo(1_000);
    expect(mascot()).toBeNull();

    await scrollTo(end - 700);
    expect(edge()).toBe(52 + IPHONE.tabBarHeight);

    expect(await highest(1_500)).toBeCloseTo(PEEK.whole, 0);
    await advance(1_500);
    expect(above()).toBeCloseTo(PEEK.eyes, 5);

    await scrollTo(1_000);
    await advance(1_000);
    expect(above()).toBe(0);
    await scrollTo(end - 700);
    expect(await highest(3_000)).toBeCloseTo(PEEK.eyes, 5);
    expect(above()).toBeCloseTo(PEEK.eyes, 5);

    await goBack();
    await settle();
    await press(inLibraryList().getByTestId('item-row'));
    await scrollTo(await layOut());
    expect(ficheProgress()).toBe(100);
    expect(mascot()).toBeNull();
  });

  test('The mascot stays, and rests after a minute', async () => {
    await openFiche([aFiche()], unanswered);
    await scrollTo(await layOut());
    await advance(3_000);
    expect(moving().map(({ props }) => props.testID)).toEqual(['mascot-bobbing']);

    let blinks = 0;
    const watch = async (ms: number) => {
      for (let spent = 0; spent < ms; spent += 100) {
        await advance(100);
        blinks += eyeClosed() ? 1 : 0;
      }
    };
    await watch(20_000);
    expect(blinks).toBeGreaterThan(2);
    await advance(40_000);
    blinks = 0;
    await watch(20_000);
    expect(blinks).toBe(0);
    await advance(9 * 60_000);
    expect(moving()).toEqual([]);
    expect(above()).toBeCloseTo(PEEK.eyes, 5);
  });

  test("The mascot jumps when J'ai lu is pressed", async () => {
    const app = await openFiche([aFiche()], unanswered);
    await scrollTo(await layOut());
    await advance(3_000);

    await pressRead();
    await settle(100);
    // What the button does is done before.
    expect((await queued(app)).map(({ body }) => body)).toEqual([
      expect.objectContaining({ read_status: 'read' }),
    ]);
    expect(isOpen()).toBe(true);
    expect(within(mascot()!).getAllByTestId('peek-bubbles', hidden)).toHaveLength(3);
    expect(await highest(300)).toBeGreaterThan(PEEK.whole);
    await settle(500);
    expect(isOpen()).toBe(false);
    expect(toastText()).toBe('Lu.');
  });

  test('left while it jumps, the fiche closes one screen', async () => {
    const app = await openFiche([aFiche()], unanswered);
    await scrollTo(await layOut());
    await advance(3_000);
    await pressRead();
    await settle(100);
    await goBack();
    const under = app.pathname();
    await settle(2_000);
    expect(app.pathname()).toBe(under);
    expect(toastText()).toBe('Lu.');
  });

  test('Nothing waits where the mascot is not', async () => {
    await openFiche([aFiche()], unanswered);
    const end = await layOut();
    await scrollTo(end / 2);
    await pressRead();
    await settle(50);
    expect(isOpen()).toBe(false);
    await tearDown();

    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    await openFiche([aFiche()], unanswered);
    await scrollTo(await layOut());
    expect(ficheProgress()).toBe(100);
    await pressRead();
    await settle(50);
    expect(isOpen()).toBe(false);
  });

  test('The mascot comes at the end of a fiche resumed', async () => {
    await openFiche([aFiche(FIVE, inProgress)], accepted);
    const end = await layOut();
    scrollCommands();
    await press(screen.getByRole('button', { name: 'Reprendre à 40 %' }));
    const [{ y }] = scrollCommands() as [{ y: number }];
    await scrollFiche(y, { ...IPHONE, drag: false });
    expect(mascot()).toBeNull();

    await scrollTo(end);
    expect(await highest(1_500)).toBeCloseTo(PEEK.whole, 0);
  });

  test('The mascot does not come for a fiche already finished', async () => {
    await openFiche([aFiche(FIVE, read)], accepted);
    await scrollTo(await layOut());
    expect(ficheProgress()).toBe(100);
    expect(mascot()).toBeNull();
    await tearDown();

    // Its end shows without scrolling.
    await openFiche([aFiche(FIVE.slice(0, 1))], accepted);
    await layOutFiche({ templateTop: 200, templateBottom: 500, ...IPHONE });
    await scrollTo(300);
    expect(mascot()).toBeNull();
    await tearDown();

    await openFiche([aFiche(FIVE)], accepted);
    await layOut();
    await press(screen.getByRole('button', { name: /^Sommaire, / }));
    scrollCommands();
    const sheet = within(screen.getByTestId('contents-scroll'));
    await press(sheet.getByRole('button', { name: /^Suite/ }));
    const [{ y }] = scrollCommands() as [{ y: number }];
    // As far as the end.
    await scrollFiche(y + 300, { ...IPHONE, drag: false });
    expect(mascot()).toBeNull();
    await tearDown();

    // « Ne plus reprendre » makes it « Lu », and is no end either.
    await openFiche([aFiche(FIVE, inProgress)], accepted);
    await layOut();
    await chooseFromMenu('Ne plus reprendre');
    await settle();
    expect(ficheMenu().getByRole('button', { name: 'Marquer comme non lu' })).toBeVisible();
    expect(mascot()).toBeNull();
  });

  test('no mascot for an end that is not recorded: it would come again', async () => {
    const item = aFiche(FIVE);
    const app = await openFiche([
      { ...item, fiche: undefined, status: 'extracted', analyzed_at: null },
    ]);
    await app.syncs({ items: [item] });
    await scrollTo(await layOut());
    expect(ficheProgress()).toBe(100);
    expect(mascot()).toBeNull();
    await tearDown();

    await openFiche([aFiche(FIVE)], accepted);
    const end = await layOut();
    await chooseFromMenu('Marquer comme non lu');
    await settle();
    await scrollTo(end);
    expect(ficheProgress()).toBe(100);
    expect(mascot()).toBeNull();
  });

  test('The mascot comes without a bar, and in the review', async () => {
    await openFiche([aFiche(FIVE.slice(0, 1))], accepted);
    await layOutFiche({ templateTop: 200, templateBottom: 1_600, ...IPHONE });
    await layOutInk();
    expect(screen.queryByTestId('fiche-reading-bar')).toBeNull();
    await scrollTo(PAST);
    // Over « J'ai lu », alone there.
    expect(within(screen.getByTestId('fiche-finish-bar')).getAllByRole('button')).toHaveLength(1);
    await layOutBar('fiche-finish-bar', 60);
    expect(edge()).toBe(60 + IPHONE.tabBarHeight);
    expect(await highest(1_500)).toBeCloseTo(PEEK.whole, 0);
    await tearDown();

    const item = aFiche(FIVE);
    await showReview(aReview({ items: [item] }), { content: copyWithBlock({ items: [item] }) });
    await press(itemCard()!);
    await settle();
    const end = await layOut();
    await layOutBar('fiche-review-bar', 90);
    await scrollTo(end);
    expect(edge()).toBe(90 + IPHONE.tabBarHeight);
    // It stays there too.
    await advance(30_000);
    expect(above()).toBeCloseTo(PEEK.eyes, 5);
  });

  test('« Garder à lire » does not send the mascot away', async () => {
    await openFiche([aFiche(FIVE)], accepted);
    const end = await layOut();
    await scrollTo(end);
    await advance(3_000);
    await press(
      within(screen.getByTestId('next-block')).getByRole('button', { name: 'Garder à lire' }),
    );
    await settle();
    expect(above()).toBeCloseTo(PEEK.eyes, 0);
    await scrollTo(end - 1_000);
    await advance(1_000);
    expect(top()).toBeLessThan(-SUNK);
    await scrollTo(end);
    await advance(2_000);
    expect(top()).toBeCloseTo(PEEK.eyes, 0);
  });

  test('in the review, a fiche without a reading bar has it over « Bien rangé » too', async () => {
    const item = aFiche(FIVE.slice(0, 1));
    await showReview(aReview({ items: [item] }), { content: copyWithBlock({ items: [item] }) });
    await press(itemCard()!);
    await settle();
    await layOutFiche({ templateTop: 200, templateBottom: 1_600, ...IPHONE });
    await layOutBar('fiche-review-bar', 60);
    await layOutInk(60);
    await scrollTo(PAST);
    expect(screen.queryByRole('button', { name: /^Sommaire, / })).toBeNull();
    const { left, width } = styleOf(mascot()!) as Record<string, number>;
    const pass = INK['Bien rangé'];
    expect(left! + width! / 2).toBe(16 + pass.x + pass.width / 2);
    expect(await highest(1_500)).toBeCloseTo(PEEK.whole, 0);
  });

  test('Neither reduced motion nor the largest texts show the mascot', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    await openFiche([aFiche(FIVE)], accepted);
    await scrollTo(await layOut());
    expect(checkLeft()).toBe('0%');
    expect(checkWay()).not.toHaveProperty('transitionDuration');
    expect(mascot()).toBeNull();
    await tearDown();

    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(false);
    await openFiche([aFiche(FIVE)], accepted);
    await setFontScale(1.786);
    await scrollTo(await layOut());
    expect(ficheProgress()).toBe(100);
    expect(mascot()).toBeNull();
  });

  test('The mascot looks from behind the ink button', async () => {
    const width = 402;
    /** Its frame: where it is cut, from the sides and the lower edge of the screen. */
    const frame = () => {
      const { left, bottom, width: wide } = styleOf(mascot()!) as Record<string, number>;
      return { middle: left! + wide! / 2, right: left! + wide!, bottom };
    };
    await openFiche([aFiche(FIVE)], accepted);
    const end = await layOut();
    await layOutBar('fiche-reading-bar', 52);
    await scrollTo(end);
    // The middle of « J'ai lu » once open, though it is laid out round; its cut, halfway up the ink.
    const read = INK["J'ai lu"];
    expect(frame().middle).toBe(16 + read.x + read.width / 2);
    expect(frame().bottom).toBe(IPHONE.tabBarHeight + 52 / 2);
    expect(frame().right).toBeLessThanOrEqual(width);
    // Drawn before the bar, which is over it.
    const drawn = screen
      .root!.queryAll(({ props }) => ['mascot-peek', 'fiche-reading-bar'].includes(props.testID))
      .map(({ props }) => props.testID);
    expect(drawn).toEqual(['mascot-peek', 'fiche-reading-bar']);
    await tearDown();

    const item = aFiche(FIVE);
    await showReview(aReview({ items: [item] }), { content: copyWithBlock({ items: [item] }) });
    await press(itemCard()!);
    await settle();
    await layOut();
    await layOutBar('fiche-review-bar', 60);
    await layOutInk(60);
    await scrollTo(end);
    const pass = INK['Bien rangé'];
    expect(frame().middle).toBe(16 + pass.x + pass.width / 2);
    expect(frame().bottom).toBe(IPHONE.tabBarHeight + 60 / 2);
  });

  test('the button stays in ink until the mascot is under it', async () => {
    await openFiche([aFiche(FIVE)], accepted);
    const end = await layOut();
    await scrollTo(end);
    await advance(3_000);
    expect(inInk()).toBe(true);

    await scrollTo(end - 1_000);
    await advance(50);
    expect(top()).toBeGreaterThan(-SUNK);
    expect(inInk()).toBe(true);
    // Its bob goes on with it: taken away there, it would jump by what it is of it.
    expect(moving().map(({ props }) => props.testID)).toEqual(['mascot-bobbing']);

    await advance(300);
    expect(top()).toBeLessThan(-SUNK);
    expect(inInk()).toBe(false);
    expect(moving()).toEqual([]);

    // Back at the end, the ink first.
    await scrollTo(end);
    expect(inInk()).toBe(true);
    await advance(200);
    expect(top()).toBeLessThan(-SUNK);
    await advance(1_000);
    expect(top()).toBeCloseTo(PEEK.eyes, 5);
  });

  test('a jump of the « Sommaire » away from the end sends it under too', async () => {
    await openFiche([aFiche(FIVE)], accepted);
    await scrollTo(await layOut());
    await advance(3_000);
    await press(screen.getByRole('button', { name: /^Sommaire, / }));
    scrollCommands();
    const sheet = within(screen.getByTestId('contents-scroll'));
    await press(sheet.getByRole('button', { name: /^Contexte/ }));
    const [{ y }] = scrollCommands() as [{ y: number }];
    await scrollFiche(y, { ...IPHONE, drag: false });
    await advance(1_000);
    expect(top()).toBeLessThan(-SUNK);
    expect(inInk()).toBe(false);
  });

  test('The ring draws a check as it closes', async () => {
    await openFiche([aFiche(FIVE)], accepted);
    const end = await layOut();
    expect(checkLeft()).toBe('-100%');
    await scrollTo(end - 1_000);
    expect(checkLeft()).toBe('-100%');

    await scrollTo(end);
    expect(ficheProgress()).toBe(100);
    expect(checkLeft()).toBe('0%');
    expect(checkWay()).toMatchObject({
      transitionProperty: 'transform',
      transitionDuration: 360,
    });

    await scrollTo(end - 1_000);
    expect(ficheProgress()).toBeLessThan(100);
    expect(checkLeft()).toBe('-100%');
  });

  test('VoiceOver meets neither the check nor the mascot', async () => {
    await openFiche([aFiche(FIVE)], accepted);
    const end = await layOut();
    const read = () => screen.getAllByRole('button').map(({ props }) => props.accessibilityLabel);
    const before = read().length;
    await scrollTo(end);

    expect(await highest(1_500)).toBeCloseTo(PEEK.whole, 0);
    expect(read()).toHaveLength(before);
    expect(screen.queryByTestId('mascot-peek')).toBeNull();
    expect(mascot()!.props.pointerEvents).toBe('none');
    expect(within(ring()).queryByTestId('unrolled')).toBeNull();
    // What says it.
    expect(screen.getByRole('button', { name: /^Sommaire, 5 sections, lu à 100 %/ })).toBeVisible();
  });

  // An analysis keeps the status (RG-62): the end of a fiche not yet « Lu » is still to come.
  test.each([
    ['comes', 'one not finished', inProgress, 1],
    ['does not come', 'one already read', read, 0],
  ])('the mascot %s when another analysis replaces %s', async (_, __, status, times) => {
    const item = aFiche(FIVE, status);
    const app = await openFiche([item], accepted);
    await layOut();
    await scrollTo(1_000);
    await app.syncs({ items: [{ ...item, analyzed_at: '2026-12-01T03:00:00Z' }] });
    const end = await layOut();
    await scrollTo(1_000);
    expect(mascot()).toBeNull();
    await scrollTo(end);
    expect(ficheProgress()).toBe(100);
    expect(screen.queryAllByTestId('mascot-peek', hidden)).toHaveLength(times);
  });
});

describe('What moves in a fiche', () => {
  test('Nothing that lived has left the fiche', async () => {
    await openFiche([aFiche(FIVE, { cover: aCover('C1') })], accepted);
    const end = await layOut();

    // The first screen arrives in turn.
    for (const testID of ['fiche-header', 'fiche-origin', 'fiche-lead']) {
      expect(givenAnimation(screen.getByTestId(testID))).not.toBeNull();
    }
    // The cover stretches, leaves slower, and darkens.
    expect(styleOf(screen.getByTestId('cover-frame', hidden))).toHaveProperty('transform');
    expect(styleOf(screen.getByTestId('cover-picture', hidden))).toHaveProperty('transform');
    expect(styleOf(screen.getByTestId('cover-shade', hidden))).toHaveProperty('opacity');
    // Each section enters, its title behind a line, a stroke under it, its text pale.
    const parts = screen.getAllByTestId(/^fiche-anchor-section:/);
    expect(parts).toHaveLength(FIVE.length);
    for (const part of parts) {
      expect(styleOf(part)).toHaveProperty('opacity');
      expect(within(part).getByTestId('ink-stroke', hidden)).toBeTruthy();
      expect(within(part).getAllByTestId('inked')).toHaveLength(1);
    }
    // The bar rises, its ring turns and closes, the title slides into the native bar.
    expect(givenAnimation(screen.getByTestId('fiche-reading-bar'))).not.toBeNull();
    expect(topTitle('library')).not.toBe(TITLE);
    await scrollTo(end);
    expect(ficheProgress()).toBe(100);
    expect(checkLeft()).toBe('0%');
    expect(topTitle('library')).toBe(TITLE);
    expect(mascot()).not.toBeNull();
  });
});
