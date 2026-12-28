// « Remonter » and the climb back to the surface of « Plonger » (living-dive delta, design D6), on the
// app's real routes and on the real engine of Reanimated.
import { AccessibilityInfo, StyleSheet, useColorScheme } from 'react-native';

import { contrast } from '@/ui/colour';
import { drawnStyle } from '@/testing/motion';
import { followNativeScroll } from '@/testing/nativeScroll';

import '@/ui/motion/scroll';
import '@/ui/motion/useCarried';

import './DiveScene';
import './DiveWater';
import './SurfaceButton';
import './useArrived';
import './useJump';
import './useLight';

// After what is above, which has the real engine by then: `renderApp` loads a library that puts the
// mock back for what is loaded after it.
import { fireEvent, screen } from 'expo-router/testing-library';
import { following } from '@/features/classification/__fixtures__/followedItem';
import {
  anItemIn,
  check,
  FLAT,
  IA,
  openSheet,
  TYPES,
} from '@/features/classification/sheet/__fixtures__/filingSheet';
import { toastBottom, toastText } from '@/features/edition/__fixtures__/edition';
import { genericFiche } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import {
  goBack,
  inTop,
  press,
  scrollCommands,
  setSafeArea,
  settle,
  styleOf,
  topTitle,
  within,
  type AppOptions,
} from '@/testing/renderApp';
import { themeFor } from '@/ui/theme/theme';
import tokens from '@/ui/theme/tokens.json';

import {
  BAR,
  captured,
  cardNamed,
  drawnStops,
  scrollDive,
  setWindow,
  several,
  showDive,
  WINDOW,
} from './__fixtures__/dive';

jest.unmock('react-native-reanimated');

let mockGlass = true;
jest.mock('expo-glass-effect', () => ({
  ...jest.requireActual<typeof import('expo-glass-effect')>('expo-glass-effect'),
  isGlassEffectAPIAvailable: () => mockGlass,
}));

const hidden = { includeHiddenElements: true };
const page = () => inTop('library');
const drawn = (testID: string) => page().getByTestId(testID, hidden);

/** Three cards a month for two years: 24 stops of 720 points, then the bottom. */
const STOP = 720;
const MONTHS = Array.from({ length: 24 }, (_, back) => {
  const month = 11 - (back % 12);
  return `${2026 - Math.floor(back / 12)}-${String(month + 1).padStart(2, '0')}-08T10:00:00`;
});
const LIBRARY = MONTHS.flatMap((day) => several(3, day));
const BOTTOM = MONTHS.length * STOP;
/** What is left of the window under the bar: from there on, nothing of the first screen is seen. */
const SCREEN = WINDOW.height - BAR;
/** How high a control of a floating bar is, at the usual text size. */
const PILL = 52;

let scrollNative: (y: number, ms?: number) => Promise<void>;

const show = async (
  options: Partial<AppOptions> = {},
  size: Parameters<typeof showDive>[1] = {},
) => {
  scrollNative = followNativeScroll();
  return showDive({ content: { items: LIBRARY }, ...options }, size);
};

/** Scrolls as iOS does, slowly, then stays. */
const restAt = async (y: number) => {
  await scrollNative(y, 1_000);
  await scrollDive(y);
  await settle(400);
};

const NAME = { name: 'Remonter à la surface' };
/** As a finger and VoiceOver meet it: not at all while it is away. */
const button = () => page().queryByRole('button', NAME);
const climb = () => press(page().getByRole('button', NAME));

const nightDrawn = () => drawnStyle(page().getAllByTestId('dive-night', hidden).at(-1)!).opacity!;
const veilDrawn = () => drawnStyle(page().getAllByTestId('dive-veil', hidden).at(-1)!).opacity!;
const pageDrawn = () => drawnStyle(drawn('dive-page')).opacity ?? 1;
/** How far down the nearest dust is. */
const dustDrawn = () =>
  Object.assign(
    {},
    ...(drawnStyle(page().getAllByTestId('dive-dust', hidden).at(-1)!).transform ?? []),
  ).translateY as number;

const reduceMotion = () =>
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);

beforeEach(() => {
  mockGlass = true;
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(false);
  jest.mocked(useColorScheme).mockReturnValue('light');
});

afterEach(async () => {
  jest.restoreAllMocks();
  await setWindow();
  await tearDown();
});

describe('« Remonter » brings back to the surface', () => {
  test('« Remonter » is there once the surface is out of sight', async () => {
    await show();
    expect(button()).toBeNull();

    await restAt(SCREEN - 20);
    expect(button()).toBeNull();
    // Under the edge of the screen, where no finger meets it.
    expect(drawn('surface-bar-way').props.pointerEvents).toBe('none');

    await restAt(SCREEN + 20);
    expect(button()).toBeVisible();
    expect(within(button()!).getByText('Remonter')).toBeVisible();
    expect(styleOf(drawn('surface-bar-way')).transform).toEqual([{ translateY: 0 }]);

    await restAt(0);
    expect(button()).toBeNull();
  });

  test('« Remonter » is at the bottom of a short library', async () => {
    await show({ content: { items: [captured('2026-12-15T10:00:00')] } });
    expect(button()).toBeNull();
    // One stop of one item: 304 points, less than a screen.
    await restAt(304);
    expect(button()).toBeVisible();
  });

  test('it is one pill in the middle: around it, the page takes the touches', async () => {
    await show();
    await restAt(BOTTOM);
    const row = button()!.parent!;
    expect(styleOf(row)).toMatchObject({ alignItems: 'center', pointerEvents: 'box-none' });
    expect(drawn('surface-bar').props.pointerEvents).toBe('box-none');
    // Neither band nor fade under it, and out of what a leap takes away: iOS draws no glass there.
    expect(page().queryByTestId('page-fade', hidden)).toBeNull();
    expect(within(drawn('dive-page')).queryByRole('button', NAME)).toBeNull();
  });

  test('The water clears on the way up', async () => {
    await show();
    await restAt(BOTTOM);
    expect([nightDrawn(), veilDrawn()]).toEqual([1, 1]);

    scrollCommands();
    await fireEvent.press(button()!);
    const film: { ms: number; night: number; veil: number; dust: number; page: number }[] = [];
    let at = BOTTOM;
    for (let ms = 0; ms <= 1_500; ms += 17) {
      await scrollNative(at);
      film.push({
        ms,
        night: nightDrawn(),
        veil: veilDrawn(),
        dust: dustDrawn(),
        page: pageDrawn(),
      });
      // iOS is there an image after it is told.
      at = scrollCommands().length > 0 ? 0 : at;
    }

    // The page leaves, and is there again, whole, in less than half a second.
    expect(at).toBe(0);
    expect(Math.min(...film.map((image) => image.page))).toBeLessThan(0.1);
    const back = film.filter(({ ms }) => ms >= 450);
    expect(back.every((image) => image.page === 1)).toBe(true);
    await scrollDive(0);
    expect(drawnStops()[0]?.heading).toBe('Plus tôt en décembre, 3 éléments');
    expect(topTitle('library')).toBe('Plonger');

    // The water behind it still clears, without a jump, and is that of the surface in the end.
    expect(back[0]!.night).toBeGreaterThan(0.2);
    for (const what of ['night', 'veil'] as const) {
      const seen = film.map((image) => image[what]);
      expect(seen).toEqual(seen.toSorted((a, b) => b - a));
      seen.slice(1).forEach((now, image) => expect(seen[image]! - now).toBeLessThan(0.06));
      expect(seen.at(-1)).toBe(0);
    }
    // The dust streams down, from the first image on.
    const period = WINDOW.height + 40;
    const steps = film.slice(1).map(({ dust }, image) => {
      const step = (((dust - film[image]!.dust) % period) + period) % period;
      return step > period / 2 ? step - period : step;
    });
    expect(Math.min(...steps)).toBeGreaterThanOrEqual(-0.001);
    expect(steps.reduce((sum, step) => sum + step, 0)).toBeGreaterThan(300);
    expect(Math.max(...steps)).toBeLessThan(60);
    // And « Remonter » has left: one is there.
    expect(button()).toBeNull();
  });

  test('a period chosen while the water still clears takes it from where it is', async () => {
    await show();
    await restAt(BOTTOM);
    scrollCommands();
    await fireEvent.press(button()!);
    const nights: number[] = [];
    let at = BOTTOM;
    /** By image, until `ms` have gone, the page where the list was last sent. */
    const film = async (ms: number, sentTo: number) => {
      for (let image = 0; image < ms / 17; image += 1) {
        await scrollNative(at);
        nights.push(nightDrawn());
        at = scrollCommands().length > 0 ? sentTo : at;
      }
    };
    await film(550, 0);
    expect([at, pageDrawn()]).toEqual([0, 1]);
    expect(nights.at(-1)).toBeGreaterThan(0.1);

    // A year and a half down.
    await fireEvent.press(page().getByRole('button', { name: 'Juin 2025' }));
    await film(1_200, 18 * STOP);
    expect(at).toBe(18 * STOP);
    nights.slice(1).forEach((now, i) => expect(Math.abs(now - nights[i]!)).toBeLessThan(0.12));
    expect(nights.at(-1)).toBeGreaterThan(0.7);
  });

  test('a period is reached in the time of a leap, as before: nothing streams', async () => {
    await show();
    await restAt(BOTTOM);
    const dust = dustDrawn();
    await fireEvent.press(page().getByRole('button', { name: 'Novembre' }));
    for (let image = 0; image < 6; image += 1) {
      await scrollNative(BOTTOM);
      expect(dustDrawn()).toBe(dust);
    }
    await settle(200);
    await scrollNative(STOP);
    await settle(500);
    expect(nightDrawn()).toBeLessThan(0.3);
  });

  test('« Remonter » at once with reduced motion', async () => {
    reduceMotion();
    await show();
    await restAt(BOTTOM);
    scrollCommands();
    expect(nightDrawn()).toBe(1);

    await climb();
    expect(scrollCommands()).toEqual([{ y: 0, animated: false }]);
    expect(pageDrawn()).toBe(1);
    await scrollNative(0);
    expect([nightDrawn(), veilDrawn()]).toEqual([0, 0]);
  });

  test('from less than a screen away, the page is scrolled there', async () => {
    await show();
    await restAt(SCREEN + 40);
    scrollCommands();
    await climb();
    expect(scrollCommands()).toEqual([{ y: 0, animated: true }]);
    expect(pageDrawn()).toBe(1);
  });

  test('the end of the page stops above it', async () => {
    await show();
    await setSafeArea({ top: 54, bottom: 34, inTabs: 83, height: WINDOW.height });
    await settle();
    const { paddingBottom } = StyleSheet.flatten(drawn('dive-bottom').props.style) as {
      paddingBottom: number;
    };
    // The home indicator, without the tabs; the pill; and some room.
    expect(paddingBottom).toBe(34 + PILL + tokens.spacing.xl);
    expect(styleOf(drawn('surface-bar')).bottom).toBe(34);
  });

  test('A message is above « Remonter »', async () => {
    const item = anItemIn(IA, [], {
      title: 'Virtual threads',
      created_at: new Date(MONTHS[9]!).toISOString(),
      // Too short for a reading bar.
      fiche: genericFiche('Des fils légers.'),
      content_type: 'other',
    });
    await show({
      content: { items: [...LIBRARY, item], categories: FLAT, contentTypes: TYPES },
      ...following(item),
    });
    await setSafeArea({ top: 54, bottom: 34, height: WINDOW.height });
    await restAt(9 * STOP);
    await press(cardNamed('Virtual threads'));
    await settle();
    await openSheet();
    await check('Dev');
    await press(screen.getByRole('button', { name: 'Ranger dans IA et Dev' }));
    await settle();
    // On the fiche « Remonter » is not seen: the message is over « J'ai lu », as high as the controls of
    // a bar.
    expect(toastText()).toBe('Rangé dans IA.');
    expect(toastBottom()).toBe(34 + 52 + tokens.spacing.sm);
    await goBack();

    expect(toastText()).toBe('Rangé dans IA.');
    expect(button()).toBeVisible();
    expect(toastBottom()).toBe(34 + PILL + tokens.spacing.sm);

    // At the surface it is gone, and the message goes down to the end of the screen.
    await restAt(0);
    expect(toastBottom()).toBe(34 + tokens.spacing.sm);
  });

  test('it stays under a fiche, and leaves under the list of a period, which has the tabs', async () => {
    const [last, ...others] = several(4, MONTHS[0]!);
    const items = [{ ...last!, title: 'Dernier' }, ...others, ...LIBRARY.slice(3)];
    const app = await show({ content: { items } });
    await restAt(SCREEN + 20);
    const { getByTestId } = page();
    /** Whatever covers the screen. */
    const gone = () => getByTestId('surface-bar-way', hidden).props.pointerEvents === 'none';
    expect(gone()).toBe(false);
    await press(cardNamed('Dernier'));
    await settle();
    expect([app.pathname(), gone()]).toEqual([`/item/${last!.id}`, false]);
    await goBack();
    expect(gone()).toBe(false);

    await press(page().getByRole('button', { name: /^Tout voir, / }));
    await settle();
    expect([app.pathname(), gone()]).toEqual(['/list', true]);
    await goBack();
    expect(gone()).toBe(false);
  });
});

describe('« Remonter » is on dark water', () => {
  test.each(['light', 'dark'] as const)(
    'Over dark water the glass is dark in both themes: %s',
    async (scheme) => {
      jest.mocked(useColorScheme).mockReturnValue(scheme);
      const { colors } = themeFor('dark');
      const ground = () => within(button()!).getByTestId('glass');
      const colour = () => String(styleOf(within(button()!).getByText('Remonter')).color);
      await show();
      await restAt(BOTTOM);
      expect(ground()).toHaveProp('colorScheme', 'dark');
      expect(colour()).toBe(colors.text);
      await tearDown();

      mockGlass = false;
      await show();
      await restAt(BOTTOM);
      expect(styleOf(ground())).toMatchObject({
        backgroundColor: colors.surface,
        borderColor: colors.border,
      });
      expect(contrast(colour(), colors.surface)).toBeGreaterThanOrEqual(4.5);
    },
  );
});

describe('VoiceOver and the largest texts', () => {
  test('VoiceOver meets « Remonter » alone', async () => {
    await show();
    await restAt(BOTTOM);
    // What is read last, in its order: the texts of the bottom, then the way back.
    const read = page()
      .getAllByText(/./)
      .map((text) => String(text.props.children));
    expect(read.slice(-3)).toEqual([
      'Le fond de ta mémoire',
      expect.stringMatching(/^Ton plus ancien élément date du/),
      'Remonter',
    ]);
    expect(button()!.props.accessibilityLabel).toBe(NAME.name);
    // Nothing of what lives there is read, nor takes a touch.
    for (const testID of ['dive-water', 'dive-strip', 'dive-halo', 'dive-wake', 'dive-mascot']) {
      expect(page().queryByTestId(testID)).toBeNull();
      expect(drawn(testID).props.pointerEvents).toBe('none');
    }
  });

  test('At an accessibility size it ends the page, and nothing floats', async () => {
    await show({}, { fontScale: 1.786 });
    expect(page().queryByTestId('surface-bar', hidden)).toBeNull();
    const [last] = within(page().getByTestId('dive-bottom')).getAllByRole('button').slice(-1);
    expect(last).toHaveAccessibleName(NAME.name);
    expect(within(last!).getByText('Remonter à la surface')).toBeVisible();

    await restAt(5_000);
    scrollCommands();
    await press(last!);
    await settle(400);
    expect(scrollCommands()).toEqual([{ y: 0, animated: false }]);
  });
});
