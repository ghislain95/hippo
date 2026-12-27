// What follows the scroll of « Plonger »: the night, the line, the mascot that dives along it and the
// one asleep at the bottom (dive delta, design D6, D7, D8), on the app's real routes and on the real
// engine of Reanimated.
import { AccessibilityInfo, useColorScheme } from 'react-native';

import { drawnStyle, givenAnimation } from '@/testing/motion';
import { followNativeScroll } from '@/testing/nativeScroll';

import '@/ui/motion/scroll';

import './DiveScene';
import './SurfaceButton';
import './DiveWater';
import './useArrived';
import './useJump';
import './useLight';

// After what is above, which has the real engine by then: `renderApp` loads a library that puts the
// mock back for what is loaded after it.
import { fireEvent } from 'expo-router/testing-library';
import type { Item } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { blend } from '@/testing/blend';
import {
  inTop,
  press,
  scrollCommands,
  settle,
  styleOf,
  topBar,
  topTitle,
  within,
} from '@/testing/renderApp';
import { mascotsIn } from '@/ui/__fixtures__/state';
import { contrast } from '@/ui/colour';

import {
  BAR,
  cardNamed,
  lineDrawnAt,
  scrollDive,
  setWindow,
  several,
  showDive,
  WINDOW,
} from './__fixtures__/dive';
import { NIGHT, waterOf } from './light';
import { MASCOT, partsOf } from './places';

jest.unmock('react-native-reanimated');

const hidden = { includeHiddenElements: true };
const page = () => inTop('library');
const drawn = (testID: string) => page().getByTestId(testID, hidden);

/** Three cards, two, one, then three: 720, 568, 304 and 720 points at the usual text size. */
const LIBRARY = (['2026-12-15', '2026-11-20', '2026-10-05', '2026-09-05'] as const).flatMap(
  (day, stop) =>
    several([3, 2, 1, 3][stop]!, `${day}T10:00:00`).map((item, card): Item => ({
      ...item,
      title: `Carte ${stop + 1}.${card + 1}`,
    })),
);
const CARDS = [3, 2, 1, 3];
const STOPS = [0, 720, 1_288, 1_592];
const BOTTOM = 2_312;
/** The middle of the mascot, under the bar: that of the first card at the top. */
const MIDDLE = 186;

let scrollNative: (y: number, ms?: number) => Promise<void>;

const show = async (width?: number) => {
  scrollNative = followNativeScroll();
  return showDive({ content: { items: LIBRARY } }, { width });
};

/** Scrolls as iOS does, slowly: what follows it on the UI thread, then the list. */
const scrollTo = async (y: number) => {
  await scrollNative(y, 1_000);
  await scrollDive(y);
};

/** Scrolls there and stays: what turns by itself has ended. */
const restAt = async (y: number) => {
  await scrollTo(y);
  await settle(400);
};

/** Where an element that follows the scroll is moved, by the name of its transform. */
const moved = (testID: string, name: string) =>
  Object.assign({}, ...(drawnStyle(drawn(testID)).transform ?? []))[name] as number | undefined;

const opacityOf = (testID: string) => drawnStyle(drawn(testID)).opacity;

/**
 * How opaque the night is. The water under the bar and that of the page are one element drawn twice,
 * with one style: jest tells it of the last one only.
 */
const darknessDrawn = () => {
  const nights = page().getAllByTestId('dive-night', hidden);
  expect(nights.map((night) => styleOf(night).backgroundColor)).toEqual([NIGHT, NIGHT]);
  return drawnStyle(nights.at(-1)!).opacity!;
};

/** The middle of the mascot that dives, from the left of the screen and from its top. */
const middleOfMascot = () => {
  const { left, top } = styleOf(drawn('dive-mascot')) as { left: number; top: number };
  const { width, height } = styleOf(within(drawn('dive-mascot')).getByTestId('mascot', hidden)) as {
    width: number;
    height: number;
  };
  expect(width).toBeCloseTo(MASCOT, 5);
  return { x: left + width / 2 + moved('dive-mascot', 'translateX')!, y: top + height / 2 };
};

/** The mascots that are seen, one at least a little. */
const mascotsSeen = () =>
  ['dive-mascot', 'dive-sleeper'].filter((testID) => (opacityOf(testID) ?? 1) > 0);

beforeEach(() => {
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(false);
  jest.mocked(useColorScheme).mockReturnValue('light');
});

afterEach(async () => {
  jest.restoreAllMocks();
  await setWindow();
  await tearDown();
});

describe('The mascot dives along the line and sleeps at the bottom', () => {
  test.each([320, 393, 440])('The mascot keeps to the line, %s points wide', async (width) => {
    await show(width);
    const { card } = partsOf(width, 1);

    // The middle of each card, once it is at the height of the mascot.
    const beside = STOPS.flatMap((y, stop) =>
      Array.from({ length: CARDS[stop]! }, (_, n) => ({
        at: y + n * 208,
        title: `Carte ${stop + 1}.${n + 1}`,
      })),
    );
    const everywhere = Array.from({ length: BOTTOM / 17 + 1 }, (_, n) => n * 17);
    for (const at of [...everywhere, ...beside.map((passed) => passed.at), BOTTOM].toSorted(
      (a, b) => a - b,
    )) {
      await scrollTo(at);
      const { x, y } = middleOfMascot();
      expect(y).toBeCloseTo(BAR + MIDDLE, 5);
      // The page of the line is under the bar, and leaves with the list.
      expect(styleOf(drawn('dive-line')).top).toBe(BAR);
      expect(moved('dive-line', 'translateY')).toBeCloseTo(-at, 5);
      expect([at, x]).toEqual([at, expect.closeTo(lineDrawnAt(at + MIDDLE)!, 1)]);

      const passed = beside.find((one) => one.at === at);
      if (passed !== undefined) {
        const onLeft = styleOf(cardNamed(passed.title)).alignSelf === 'flex-start';
        // From the card to the edge of the screen, on its other side.
        const [from, to] = onLeft ? [16 + card.width, width] : [0, width - 16 - card.width];
        expect(x - MASCOT / 2).toBeGreaterThan(from);
        expect(x + MASCOT / 2).toBeLessThan(to);
      }
    }
  });

  test('it is turned to where the line goes, and goes back up without turning over', async () => {
    await show();
    // To the left, to the right, to the left behind the cards of the first stop.
    await restAt(100);
    expect(moved('dive-mascot-turned', 'scaleX')).toBe(-1);
    await restAt(300);
    expect(moved('dive-mascot-turned', 'scaleX')).toBe(1);

    await restAt(100);
    expect(moved('dive-mascot-turned', 'scaleX')).toBe(-1);
  });

  test('it moves by the scroll alone: at rest, nothing moves', async () => {
    await show();
    await restAt(300);
    const there = middleOfMascot();

    await settle(5_000);

    expect(middleOfMascot()).toEqual(there);
    for (const body of page().getAllByTestId('mascot-body', hidden)) {
      expect(givenAnimation(body)).toBeNull();
    }
  });

  test('thrown faster than the eye follows, it leaves, and is back once the screen slows down', async () => {
    await show();
    expect(opacityOf('dive-mascot')).toBe(1);

    // Three thousand points a second.
    for (let y = 0; y <= 1_200; y += 48) {
      await scrollNative(y);
    }
    expect(opacityOf('dive-mascot')).toBe(0);

    await settle(400);
    expect(opacityOf('dive-mascot')).toBe(1);
  });

  test('two places told at almost the same time do not make it leave', async () => {
    await show();
    await scrollTo(200);
    // Ten points in 16 ms, eight of them told a millisecond after the others.
    for (const y of [210, 220, 230, 240]) {
      await scrollNative(y - 8, 15);
      await scrollNative(y, 1);
    }
    expect(opacityOf('dive-mascot')).toBe(1);
  });

  test('The mascot falls asleep at the bottom', async () => {
    await show();
    await restAt(BOTTOM - WINDOW.height);
    expect(mascotsSeen()).toEqual(['dive-mascot']);

    await restAt(BOTTOM);
    expect(mascotsSeen()).toEqual(['dive-sleeper']);
    // Where the one that dives was, which ends in the middle of the screen.
    const { x, y } = middleOfMascot();
    expect(x).toBeCloseTo(WINDOW.width / 2, 5);
    const asleep = within(drawn('dive-sleeper')).getByTestId('mascot', hidden);
    const { top } = styleOf(drawn('dive-sleeper')) as { top: number };
    expect(BAR + top + Number(styleOf(asleep).height) / 2).toBeCloseTo(y, 5);
    expect(styleOf(drawn('dive-sleeper'))).toMatchObject({
      left: 0,
      right: 0,
      alignItems: 'center',
    });

    // It breathes for a minute at most.
    const body = () => within(drawn('dive-sleeper')).getByTestId('mascot-body', hidden);
    expect(givenAnimation(body())).not.toBeNull();
    await settle(60_000);
    expect(givenAnimation(body())).toBeNull();

    // Back up by one screen: wherever the finger stops, there is one.
    for (let at = BOTTOM; at >= BOTTOM - WINDOW.height; at -= 12) {
      await restAt(at);
      expect([at, mascotsSeen().length]).toEqual([at, 1]);
    }
    expect(mascotsSeen()).toEqual(['dive-mascot']);
    expect(givenAnimation(body())).toBeNull();
  });

  test('« Plonger » has one mascot', async () => {
    const seen = () => mascotsSeen().flatMap((testID) => mascotsIn(within(drawn(testID))));
    await show();
    expect(seen()).toEqual([{ pose: 'diving', height: expect.any(Number) }]);
    await restAt(BOTTOM);
    expect(seen()).toEqual([{ pose: 'asleep', height: 140 }]);
    expect(mascotsIn(page())).toHaveLength(2);

    // Nothing to dive into: neither of the two, nor the one of a search without result.
    const pending = several(2, '2026-12-15T10:00:00', { status: 'queued', content_ok: null });
    await showDive({ content: { items: pending } });
    expect(page().getByRole('header', { name: "Rien au fond pour l'instant." })).toBeVisible();
    expect(mascotsIn(page())).toEqual([]);
  });

  test('it falls asleep a little before the very end, where a finger may stop', async () => {
    await show();
    await restAt(BOTTOM - 41);
    expect(mascotsSeen()).toEqual(['dive-mascot']);

    await restAt(BOTTOM - 40);
    expect(mascotsSeen()).toEqual(['dive-sleeper']);
  });

  test('the line leaves with a page pulled down, and the mascot stays', async () => {
    await show();
    const there = middleOfMascot();

    await scrollNative(-60, 1_000);

    expect(moved('dive-line', 'translateY')).toBe(60);
    expect(middleOfMascot()).toEqual(there);
    // It goes on above the first stop: nothing ends in what is opened.
    expect(lineDrawnAt(-60)).toBeCloseTo(there.x, 1);
  });

  test.each([
    [393, 1],
    [320, 1.353],
    [440, 0.823],
  ])(
    'its bed is above the texts of the bottom, %s points wide at %s times',
    async (width, fontScale) => {
      scrollNative = followNativeScroll();
      await showDive({ content: { items: LIBRARY } }, { width, fontScale });
      await restAt(100_000);

      const sleeper = drawn('dive-sleeper');
      const mascot = Number(styleOf(within(sleeper).getByTestId('mascot', hidden)).height);
      const end = styleOf(drawn('dive-line-end')) as { top: number; height: number };
      const bottom = within(page().getByTestId('dive-bottom'));
      const texts = Number(styleOf(page().getByTestId('dive-bottom')).paddingTop);
      // Both counted from the top of the bottom, where the end of the line starts.
      expect(Number(styleOf(sleeper).top) + mascot).toBeLessThan(end.height);
      expect(end.height).toBeLessThan(texts);
      expect(bottom.getByRole('header', { name: 'Le fond de ta mémoire' })).toBeVisible();
      expect(bottom.getByText(/^Ton plus ancien élément date/)).toBeVisible();
      expect(page().getByRole('button', { name: 'Remonter à la surface' })).toBeVisible();
    },
  );

  test('With reduced motion the mascot waits at the bottom', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    await show();

    for (const at of [0, 300, 1_000, BOTTOM - 100, BOTTOM]) {
      await restAt(at);
      expect(page().queryByTestId('dive-mascot', hidden)).toBeNull();
      expect(drawnStyle(drawn('dive-sleeper')).opacity ?? 1).toBe(1);
      for (const body of page().getAllByTestId('mascot-body', hidden)) {
        expect(givenAnimation(body)).toBeNull();
      }
    }
    // The light, which moves nothing, falls all the same.
    expect(darknessDrawn()).toBe(1);
  });

  test('all of it is hidden from VoiceOver', async () => {
    await show();
    for (const testID of ['dive-water', 'dive-strip', 'dive-line', 'dive-mascot', 'dive-sleeper']) {
      expect(page().queryByTestId(testID)).toBeNull();
      expect(drawn(testID).props.pointerEvents).toBe('none');
    }
  });

  test('At an accessibility size there is only the water of the surface', async () => {
    scrollNative = followNativeScroll();
    await showDive({ content: { items: LIBRARY } }, { fontScale: 2 });

    for (const testID of [
      'dive-line',
      'dive-mascot',
      'dive-sleeper',
      'dive-night',
      'dive-rays',
      'dive-dust',
      'dive-halo',
      'dive-wake',
    ]) {
      expect(page().queryAllByTestId(testID, hidden)).toEqual([]);
    }
    expect(page().getByText('Le fond de ta mémoire')).toBeVisible();
  });
});

describe('The light falls with the months', () => {
  test.each(['light', 'dark'] as const)(
    'what is written is readable wherever a finger stops, in the %s theme',
    async (scheme) => {
      jest.mocked(useColorScheme).mockReturnValue(scheme);
      await show();
      const darkness: number[] = [];

      for (let at = 0; at <= BOTTOM; at += 68) {
        await scrollTo(at);
        darkness.push(darknessDrawn());
        const water = blend(NIGHT, waterOf(scheme), darkness.at(-1)!);

        const written = [
          topBar('library').titleColor,
          ...page()
            .getAllByRole('header')
            .flatMap((heading) => within(heading).queryAllByText(/./))
            .map((text) => styleOf(text).color),
          styleOf(page().getByText('Le fond de ta mémoire')).color,
          styleOf(page().getByText(/^Ton plus ancien élément/)).color,
        ];
        expect(written.length).toBeGreaterThan(4);
        for (const colour of written) {
          expect(contrast(String(colour), water)).toBeGreaterThanOrEqual(4.5);
        }
      }
      expect(darkness[0]).toBe(0);
      expect(darkness.at(-1)).toBe(1);
      expect(darkness).toEqual(darkness.toSorted((a, b) => a - b));
    },
  );
});

describe('A far place is one short movement away', () => {
  /** The first stop, by its period: the climb to the surface is another movement (surface.test.tsx). */
  const toFirst = () => press(page().getByRole('button', { name: 'Cette semaine' }));

  test('the page leaves, lands out of sight, and comes in with the light of where it is', async () => {
    await show();
    await restAt(BOTTOM);
    expect(darknessDrawn()).toBe(1);

    await toFirst();
    // Leaving: nothing is scrolled yet.
    expect(opacityOf('dive-page')).toBeLessThan(1);
    expect(scrollCommands()).toEqual([]);
    await settle(150);
    expect(scrollCommands()).toEqual([{ y: 0, animated: false }]);
    expect(opacityOf('dive-page')).toBeLessThan(0.7);
    // iOS is there: the night has not jumped.
    await scrollNative(0);
    expect(darknessDrawn()).toBeGreaterThan(0.6);

    const lights: number[] = [];
    for (let ms = 0; ms < 500; ms += 50) {
      await settle(50);
      lights.push(darknessDrawn());
    }
    expect(lights).toEqual(lights.toSorted((a, b) => b - a));
    expect(lights.at(-1)).toBe(0);
    expect(opacityOf('dive-page')).toBe(1);
    expect(moved('dive-page', 'translateY')).toBe(0);
    expect(opacityOf('dive-mascot')).toBe(1);
    expect(topTitle('library')).toBe('Plonger');
  });

  test('a near one is scrolled to', async () => {
    await show();
    await press(page().getByRole('button', { name: 'Novembre' }));

    expect(scrollCommands()).toEqual([{ y: STOPS[1], animated: true }]);
    expect(opacityOf('dive-page') ?? 1).toBe(1);
  });

  test.each([
    ['from below, higher up', 0, 'Septembre', 1],
    ['from above, farther down', BOTTOM, 'Cette semaine', -1],
  ])('the page comes back %s', async (_what, from, title, side) => {
    await show();
    await restAt(from);
    await press(page().getByRole('button', { name: title }));
    await settle(150);

    // Still on its way to its place, by the side that it was on.
    const away = moved('dive-page', 'translateY')! * side;
    expect(away).toBeGreaterThan(0);
    expect(away).toBeLessThanOrEqual(24);
    await settle(300);
    expect(moved('dive-page', 'translateY')).toBe(0);
  });

  test('at once with reduced motion, before anything moves', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    await show();

    await fireEvent.press(page().getByRole('button', { name: 'Septembre' }));

    expect(scrollCommands()).toEqual([{ y: STOPS[3], animated: false }]);
    expect(opacityOf('dive-page')).toBe(1);
  });

  test.each([
    ['far', 'Octobre', STOPS[2]],
    ['near', 'Novembre', STOPS[1]],
  ])('a second choice on the way, %s, takes the place of the first', async (_how, title, y) => {
    await show();
    await press(page().getByRole('button', { name: 'Septembre' }));
    await press(page().getByRole('button', { name: title }));
    await settle();

    expect(scrollCommands()).toEqual([{ y, animated: false }]);
    expect(opacityOf('dive-page')).toBe(1);
  });

  describe('a sync on the way', () => {
    /** The items from the place `from` in the library to the place `to`, deleted. */
    const gone = (from: number, to: number) => ({
      deletedItems: LIBRARY.slice(from, to).map(({ id }) => id),
    });

    test('that takes the stop away leaves the page where it was, and shows it again', async () => {
      const app = await show();
      await restAt(100);
      await press(page().getByRole('button', { name: 'Septembre' }));
      await app.syncs(gone(6, 9));
      await settle(600);

      expect(scrollCommands()).toEqual([]);
      expect(opacityOf('dive-page')).toBe(1);
      expect(page().queryByText('Septembre')).toBeNull();
      expect(darknessDrawn()).toBeLessThan(0.1);
    });

    test('that takes away one before it still leads to it', async () => {
      const app = await show();
      await press(page().getByRole('button', { name: 'Septembre' }));
      // « Novembre » and « Octobre ».
      await app.syncs(gone(3, 6));
      await settle(600);

      expect(scrollCommands()).toEqual([{ y: 720, animated: false }]);
      expect(opacityOf('dive-page')).toBe(1);
    });
  });
});
