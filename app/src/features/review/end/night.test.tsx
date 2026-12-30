// The end of a review (living-review design D7 to D9), on the app's real routes. The moments of the night
// are proven apart (`useNightfall.test.ts`); what the real engine is given, in `alive.test.tsx`.
import { notificationAsync } from 'expo-haptics';
import {
  act,
  fireEvent,
  isHiddenFromAccessibility,
  screen,
  within,
} from 'expo-router/testing-library';
import { AccessibilityInfo, Dimensions, StyleSheet, useColorScheme } from 'react-native';

import { move, save } from '@/features/classification/sheet/__fixtures__/filingSheet';
import { toastBottom } from '@/features/edition/__fixtures__/edition';
import { aCategory, anItem, type Item } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { lookOf, ON_WATER } from '@/features/today/scene/moments';
import { SEAS } from '@/features/today/scene/sceneSizes';
import { writeAnswers } from '@/testing/fakeWrites';
import { openReview } from '@/testing/openReview';
import {
  allTexts,
  goBack,
  press,
  setHeaderHeight,
  setSafeArea,
  settle,
  statusBar,
  styleOf,
  topBar,
  topScrollEdge,
  type App,
} from '@/testing/renderApp';
import { aReview, type Review } from '@/testing/review';
import { resetSettings, tellSetting } from '@/testing/settings';
import { mascotsIn } from '@/ui/__fixtures__/state';
import { contrast } from '@/ui/colour';
import { movements } from '@/ui/motion/movements';
import { themeFor } from '@/ui/theme/theme';
import tokens from '@/ui/theme/tokens.json';

import {
  at,
  bottomDone,
  cardShown,
  copyWithBlock,
  inReview,
  pressCard,
  sentWrites,
  showAll,
  showCards,
  showReview,
  today,
} from '../__fixtures__/review';
import { RISES_MS } from './useNightfall';

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(async () => undefined),
  notificationAsync: jest.fn(async () => undefined),
  ImpactFeedbackStyle: { Light: 'light' },
  NotificationFeedbackType: { Success: 'success' },
}));

let mockGlass = true;
jest.mock('expo-glass-effect', () => ({
  ...jest.requireActual<typeof import('expo-glass-effect')>('expo-glass-effect'),
  isGlassEffectAPIAvailable: () => mockGlass,
}));

const hidden = { includeHiddenElements: true };
const { spacing } = tokens;
const window = Dimensions.get('window');
/** The one of an iPhone 18 Pro, its native bar and what it keeps at the bottom. */
const PHONE = { width: 402, height: 874 };
const [HEADER, HOME, BAR] = [116, 34, 62];

const setWindow = (size: Partial<typeof window>) =>
  act(async () => Dimensions.set({ window: { ...window, ...PHONE, fontScale: 1, ...size } }));

beforeEach(async () => {
  mockGlass = true;
  jest.mocked(useColorScheme).mockReturnValue('light');
  resetSettings();
  await setWindow({});
});

afterEach(async () => {
  await act(async () => Dimensions.set({ window }));
  jest.restoreAllMocks();
  await tearDown();
});

const [TECH, CUISINE, KUBERNETES] = [3, 9, 7];
const categories = [aCategory(TECH, 'Tech'), aCategory(CUISINE, 'Cuisine')];
const filed = (title: string, category_id = TECH): Item =>
  anItem({ title, status: 'analyzed', category_id, analyzed_at: at('02:00') });

const layOut = (testID: string, layout: { y: number; height: number }) =>
  fireEvent(screen.getByTestId(testID, hidden), 'layout', {
    nativeEvent: { layout: { x: 0, width: PHONE.width, ...layout } },
  });

/** Gives the screen and its parts the places they have on the iPhone. */
async function layOutAll(height = PHONE.height): Promise<void> {
  await setSafeArea({ top: 62, bottom: HOME, height });
  await setHeaderHeight(HEADER);
  if (screen.queryByTestId('review-bar', hidden) !== null) {
    await layOut('review-bar', { y: height - HOME - BAR, height: BAR });
  }
  await layOut('card-deck', { y: 104, height: 640 });
}

const show = (
  titles: string[],
  ...others: Parameters<typeof showItems> extends [unknown, ...infer O] ? O : never
) =>
  showItems(
    titles.map((title) => filed(title)),
    ...others,
  );

async function showItems(
  items: Item[],
  size: Partial<typeof window> = {},
  review: Partial<Omit<Review, 'items'>> = {},
  now?: string,
): Promise<App> {
  await setWindow(size);
  const app = await showReview(aReview({ items, ...review }), {
    ...(now === undefined ? {} : { now }),
    content: copyWithBlock({
      categories: [...categories, ...(review.proposed_categories ?? [])],
      items,
    }),
  });
  await layOutAll(size.height);
  return app;
}

/** Lifts the finger from a button, and lets no time go by. */
const pressNow = (name: string) =>
  fireEvent.press(today().getByRole('button', { name, includeHiddenElements: true }));

const night = () => screen.queryByTestId('review-night', hidden);
/** Lets this time go by, React drawing in between: each step of the night starts from the one before. */
const goOn = async (ms: number) => {
  for (let left = ms; left > 0; left -= 50) {
    await settle(Math.min(left, 50));
  }
};
/** Until the night is there. */
const rises = () => goOn(RISES_MS + movements.tide.duration + 300);
/** How far under its place the night is, and how it goes there. */
const tide = () => {
  const { transform, transitionDuration, transitionProperty } = styleOf(night()!);
  const [{ translateY }] = transform as [{ translateY: number }];
  return [translateY, transitionProperty, transitionDuration];
};
/** The colours of the top: the count, « Précédente », « Liste », then the bar, its button, the clock. */
const topColours = () => ({
  page: [screen.getByTestId('review-status-room', hidden)]
    .concat(['Précédente', 'Liste'].map((name) => today().getByRole('button', { name })))
    .map((line) => styleOf(allTexts(line)[0]!).color),
  bar: [topBar('today').titleColor, topBar('today').userInterfaceStyle, topScrollEdge('today')],
  done: styleOf(allTexts(today().getByRole('button', { name: 'Terminer' }))[0]!).color,
  clock: statusBar(),
});
const coloursIn = (scheme: 'light' | 'dark') => {
  const { textMuted, accent } = themeFor(scheme).colors;
  return [textMuted, accent, accent];
};
const byDay = () => ({
  page: coloursIn('light'),
  bar: [expect.not.stringMatching(ON_WATER), 'light', 'automatic'],
  done: themeFor('light').colors.accent,
  clock: 'dark',
});
const byNight = () => ({
  page: coloursIn('dark'),
  bar: [ON_WATER, 'dark', 'hidden'],
  done: themeFor('dark').colors.accent,
  clock: 'light',
});
const poses = () => mascotsIn(inReview()).map(({ pose }) => pose);
/** The sky and the water past its ends, which would cover the page before it is there. */
const beyond = () => screen.queryAllByTestId(/^night-(above|below)$/, hidden).length;
const touches = () => night()!.props.pointerEvents as unknown;

describe('The night rises at the end of the review', () => {
  test('The night rises once the last card has landed', async () => {
    await show(['Helm', 'Tarte tatin']);
    await pressCard('Bien rangé');
    expect(night()).toBeNull();
    const day = topColours();
    expect(day.page).toEqual(coloursIn('light'));
    expect([day.done, day.clock]).toEqual([byDay().done, 'dark']);

    await pressNow('Bien rangé');
    // Under the edge of the screen, its texts and its drawings ready, while the card flies.
    expect(tide().slice(0, 1)).toEqual([PHONE.height]);
    expect(inReview().getByText('Tout est vu')).toBeOnTheScreen();
    expect(topColours()).toEqual(day);
    await settle(RISES_MS - 1);
    expect([tide()[0], beyond()]).toEqual([PHONE.height, 0]);

    await settle(1);
    expect(tide()).toEqual([0, 'transform', movements.tide.duration]);
    expect(topColours()).toEqual(day);
    // Its edge passes the first lines of the page, then the bar and the clock.
    await settle(230);
    expect(topColours()).toEqual({ ...day, page: coloursIn('dark') });
    await settle(100);
    expect([topColours(), beyond()]).toEqual([byNight(), 0]);

    // From side to side, from under the bar to the bottom of the screen: nothing of it scrolls.
    await goOn(movements.tide.duration);
    expect(beyond()).toBe(2);
    await layOut('review-night', { y: -HEADER, height: PHONE.height });
    expect(styleOf(night()!)).toMatchObject({
      position: 'absolute',
      left: 0,
      right: 0,
      top: -HEADER,
      minHeight: PHONE.height,
    });
    expect(contentHeight()).toBe(PHONE.height - HEADER - HOME);
    // The first of what scrolls: the lines and the cards are over it.
    const [first] = screen.getAllByTestId(/^(review-night|review-status|card-deck)$/, hidden);
    expect(first).toBe(night());
  });

  test('A press while the night rises completes nothing', async () => {
    const app = await show(['Helm']);
    await pressNow('Bien rangé');
    for (let ms = 0; ms < RISES_MS + movements.tide.duration - 60; ms += 60) {
      expect(touches()).toBe('none');
      await pressNow('Terminer la revue');
      await settle(60);
    }
    // And on its way down.
    await pressNow('Précédente');
    expect(touches()).toBe('none');
    await pressNow('Terminer la revue');
    await settle(movements.sheet.duration);
    expect([night(), sentWrites(app)]).toEqual([null, []]);

    await pressCard('Bien rangé');
    await rises();
    expect(touches()).toBe('auto');
    // The room of the cards, over it, lets the touch go through.
    expect(screen.getByTestId('card-deck')).toHaveProp('pointerEvents', 'box-none');
    app.writes.answer(writeAnswers.ok({ last_review_at: at('09:00') }));
    await press(bottomDone()!);
    expect(sentWrites(app)).toHaveLength(1);
  });

  test('With reduced motion a second tap on Bien rangé completes nothing', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    const proposed_categories = [aCategory(KUBERNETES, 'Kubernetes', { status: 'proposed' })];
    // Taller than the window: its button may be where « Bien rangé » was.
    const small = { width: 375, height: 667, fontScale: 1.353 };
    const app = await show(['Helm'], small, { proposed_categories });
    await pressCard('Plus tard');
    await pressNow('Bien rangé');
    for (let ms = 0; ms < RISES_MS - 60; ms += 60) {
      expect([tide()[0], touches()]).toEqual([0, 'none']);
      await pressNow('Terminer la revue');
      await settle(60);
    }
    expect(sentWrites(app)).toEqual([]);

    await settle(60);
    expect(touches()).toBe('auto');
    app.writes.answer(writeAnswers.ok({ last_review_at: at('09:00') }));
    await press(bottomDone()!);
    expect(sentWrites(app)).toHaveLength(1);
  });

  test('The actions of the top answer while the night rises', async () => {
    const app = await show(['Helm']);
    const day = topColours();
    await pressNow('Bien rangé');
    await goOn(RISES_MS + 400);
    expect(topColours()).toEqual(byNight());
    await pressNow('Liste');
    await goOn(2_000);
    expect(night()).toBeNull();
    expect([topBar('today').userInterfaceStyle, topScrollEdge('today'), statusBar()]).toEqual([
      ...day.bar.slice(1),
      day.clock,
    ]);

    await showCards();
    await pressCard('Précédente');
    await settle();
    await pressNow('Bien rangé');
    await goOn(RISES_MS + 400);
    app.writes.answer(writeAnswers.ok({ last_review_at: at('09:00') }));
    await pressNow('Terminer');
    await settle();
    expect(sentWrites(app)).toHaveLength(1);
  });

  test('With VoiceOver on the night is there at once', async () => {
    jest.mocked(AccessibilityInfo.isScreenReaderEnabled).mockResolvedValue(true);
    await show(['Helm']);
    const send = jest.mocked(AccessibilityInfo.sendAccessibilityEvent);
    send.mockClear();

    await pressNow('Bien rangé');
    // Its title can be reached: iOS is not told to leave it out.
    expect([tide()[0], touches(), poses()]).toEqual([0, 'auto', ['asleep']]);
    await settle(1);
    expect(send.mock.calls.map(([view, event]) => [labelOf(view), event])).toEqual([
      ['Tout est vu', 'focus'],
    ]);
    // Its texts are there without waiting for a night that rises.
    expect(styleOf(screen.getByTestId('end:title')).animationDelay).toBe(0);

    await pressNow('Précédente');
    expect(night()).toBeNull();
    await settle();
  });

  test('Précédente brings the night down', async () => {
    await show(['Helm']);
    const { page: dayPage, ...dayTop } = topColours();
    for (const after of [RISES_MS + 300, 5_000]) {
      await pressNow('Bien rangé');
      await goOn(after);
      expect(tide()[0]).toBe(0);

      await pressNow('Précédente');
      expect(cardShown()).toBe('Helm');
      expect(tide()).toEqual([PHONE.height, 'transform', movements.sheet.duration]);
      expect(beyond()).toBe(0);
      expect(inReview().queryByText('Tout est vu')).toBeNull();
      // « Précédente » is off on the first card.
      const { page, ...top } = topColours();
      expect([page[0], page[2], top]).toEqual([dayPage[0], dayPage[2], dayTop]);
      await settle(movements.sheet.duration);
      expect(night()).toBeNull();
    }
  });

  test('The mascot stretches, then falls asleep', async () => {
    await show(['Helm', 'Tarte tatin']);
    await pressCard('Bien rangé');
    await pressNow('Bien rangé');
    const seen = (testID: string) =>
      screen.queryAllByTestId(testID, hidden).map((view) => styleOf(view).opacity);
    expect([seen('night-awake'), seen('night-asleep')]).toEqual([[1], [0]]);
    const yawn = styleOf(screen.getByTestId('night-yawn', hidden));
    expect(yawn).toMatchObject({
      animationDelay: RISES_MS + 1_300,
      animationDuration: movements.yawn.duration,
    });

    await settle(RISES_MS + 1_300 + movements.yawn.duration - 1);
    expect([seen('night-awake'), seen('night-asleep')]).toEqual([[1], [0]]);
    await settle(1);
    expect([seen('night-awake'), seen('night-asleep')]).toEqual([[0], [1]]);
    await settle(movements.turn.duration);
    expect(poses()).toEqual(['asleep']);

    await pressCard('Précédente');
    await settle();
    await pressNow('Bien rangé');
    expect(poses()).toEqual(['asleep']);
    await goOn(5_000);
    expect(poses()).toEqual(['asleep']);
  });

  test('the mascot sleeps at once when iOS is set to reduce motion before it does', async () => {
    await show(['Helm']);
    await pressCard('Bien rangé');
    expect(poses()).toEqual(['awake', 'asleep']);

    await act(async () => tellSetting('reduceMotionChanged', true));
    expect(poses()).toEqual(['asleep']);
    expect(styleOf(screen.getByTestId('night-asleep', hidden)).opacity).toBe(1);
  });

  test('A review opened on its last page shows the night at once', async () => {
    const items = [filed('Helm')];
    const app = await showItems(items);
    await pressCard('Bien rangé');
    await goBack();
    app.writes.answer(writeAnswers.ok(aReview({ items })));
    await openReview();
    await layOutAll();

    expect([tide()[0], touches(), poses()]).toEqual([0, 'auto', ['asleep']]);
    expect(styleOf(screen.getByTestId('end:title')).animationName).toBeUndefined();
    // The row of categories is not over it.
    const [{ translateY }] = styleOf(screen.getByTestId('category-dock', hidden)).transform as [
      { translateY: number },
    ];
    expect(translateY).toBeGreaterThan(
      Number(styleOf(screen.getByTestId('category-dock', hidden)).bottom),
    );
  });

  test('The list takes the colours of the night away', async () => {
    await show(['Helm']);
    const { bar, clock, done } = topColours();
    await pressCard('Bien rangé');
    await rises();
    expect(topColours()).toEqual(byNight());

    await showAll();
    expect(night()).toBeNull();
    expect([topBar('today').titleColor, topBar('today').userInterfaceStyle]).toEqual(
      bar.slice(0, 2),
    );
    expect([topScrollEdge('today'), statusBar()]).toEqual([bar[2], clock]);
    expect(styleOf(allTexts(today().getByRole('button', { name: 'Terminer' }))[0]!).color).toBe(
      done,
    );

    await showCards();
    expect(tide()[0]).toBe(0);
    expect(topColours()).toEqual(byNight());
  });

  test('without glass, the bar and the clock keep the colours of the theme', async () => {
    mockGlass = false;
    await show(['Helm']);
    const day = topColours();
    await pressCard('Bien rangé');
    await rises();

    expect(topColours()).toEqual({ ...day, page: coloursIn('dark') });
  });

  test('With reduced motion the night is there at once', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    await show(['Helm']);
    await pressNow('Bien rangé');

    const { animationName, animationDuration, animationDelay } = styleOf(night()!);
    expect(animationName).toEqual({ from: { opacity: 0 }, to: { opacity: 1 } });
    expect([animationDuration, animationDelay]).toEqual([movements.fade.duration, 0]);
    expect(tide()).toEqual([0, undefined, undefined]);
    expect([poses(), playing()]).toEqual([['asleep'], []]);
    await goOn(5_000);
    expect([poses(), playing()]).toEqual([['asleep'], []]);
  });

  test('The night moves for a minute at most', async () => {
    await show(['Helm']);
    await pressNow('Bien rangé');
    // Nothing while it waits under the edge.
    expect(playing()).toEqual([]);
    await settle(RISES_MS);
    const waves = ['far', 'middle', 'near'].map((sea) => `wave-${sea}-drift`);
    const stars = Array(3).fill('scene-stars') as string[];
    // Awake, the body of the mascot and its strips too (design D10).
    expect(playing()).toEqual(expect.arrayContaining([...waves, ...stars, 'mascot-body']));
    expect(playing().length).toBeLessThanOrEqual(18);
    await goOn(5_000);
    expect(playing().toSorted()).toEqual([...waves, ...stars, 'mascot-body'].toSorted());

    // Under a sheet or a fiche, it is not the screen shown.
    await pressCard('Précédente');
    await settle();
    await pressCard('Corriger');
    await settle();
    expect(playing()).toEqual([]);
    await press(screen.getByRole('button', { name: 'Annuler' }));
    await settle();
    await pressCard('Bien rangé');
    await goOn(5_000);
    expect(playing()).toHaveLength(7);
    await settle(60_000);
    expect(playing()).toEqual([]);
  });

  test('What is written on the night is readable', async () => {
    const proposed_categories = [aCategory(KUBERNETES, 'Kubernetes', { status: 'proposed' })];
    for (const scheme of ['light', 'dark'] as const) {
      jest.mocked(useColorScheme).mockReturnValue(scheme);
      const app = await show(['Helm'], {}, { proposed_categories });
      await pressCard('Plus tard');
      await pressCard('Bien rangé');
      await rises();
      const { sky, sea } = lookOf('night', scheme);
      const colourOf = (text: Parameters<typeof styleOf>[0]) => String(styleOf(text).color);

      const water = within(screen.getByTestId('night-water'));
      const written = [/^Tout est vu$/, /non traitée/, /^Tout est juste par défaut/].map((text) =>
        water.getByText(text),
      );
      // Over the nearest sea, and over the one behind it where that one shows through.
      for (const text of written) {
        for (const ground of [sea.near, sea.middle]) {
          expect(contrast(colourOf(text), ground)).toBeGreaterThanOrEqual(4.5);
        }
      }
      const held = app.writes.hold();
      app.writes.answer(held.answer);
      const above = () => {
        const { page, done } = topColours();
        return [...page, done, String(topBar('today').titleColor)];
      };
      const colours = above();
      await press(bottomDone()!);
      colours.push(...above(), colourOf(inReview().getByText('Envoi au serveur…')));
      for (const colour of colours) {
        expect(contrast(String(colour), sky.top)).toBeGreaterThanOrEqual(4.5);
      }
      await act(async () => held.release(writeAnswers.noAnswer()));
      await settle();
      await screen.unmount();
      await tearDown();
    }
  });

  test('A last page longer than the screen scrolls', async () => {
    const small = { width: 375, height: 667, fontScale: 1.353 };
    const proposed_categories = [aCategory(KUBERNETES, 'Kubernetes', { status: 'proposed' })];
    await show(['Helm'], small, { proposed_categories });
    await pressCard('Plus tard');
    await pressCard('Bien rangé');
    await rises();
    const visible = small.height - HEADER - HOME;
    expect([contentHeight(), topScrollEdge('today')]).toEqual([visible, 'hidden']);

    await layOut('review-night', { y: -HEADER, height: 750 });

    // Its end is where the one of the screen was, scrolled to its bottom.
    expect(contentHeight()).toBe(visible + 750 - small.height);
    // The lines of the top go under the bar: iOS keeps its title apart from them.
    expect([topScrollEdge('today'), topBar('today').userInterfaceStyle]).toEqual([
      'automatic',
      'dark',
    ]);
    expect(within(night()!).getByRole('button', { name: 'Terminer la revue' })).toBeVisible();
    // Back on a card, the page has the height of the screen.
    await pressCard('Précédente');
    await settle(1_000);
    expect(contentHeight()).toBe(visible);
  });

  test('Large texts keep a plain last page', async () => {
    await show(['Helm'], { fontScale: 2 });
    await pressCard('Bien rangé');
    await rises();

    expect([night(), poses()]).toEqual([null, []]);
    const page = within(screen.getByTestId('card-deck'));
    for (const text of ['Tout est vu', /^Tout est juste par défaut/]) {
      expect(page.getByText(text)).toBeVisible();
      expect(page.getByText(text).props.numberOfLines).toBeUndefined();
    }
    expect(page.getByRole('button', { name: 'Terminer la revue' })).toBeVisible();
    expect(statusBar()).toBe('dark');
  });

  test.each(['light', 'dark'] as const)(
    'with large texts the last page has the colours of the %s theme',
    async (scheme) => {
      jest.mocked(useColorScheme).mockReturnValue(scheme);
      const proposed_categories = [aCategory(KUBERNETES, 'Kubernetes', { status: 'proposed' })];
      await show(['Helm'], { fontScale: 2 }, { proposed_categories });
      await pressCard('Plus tard');
      await pressCard('Bien rangé');
      await rises();

      const { colors, onAction } = themeFor(scheme);
      const page = within(screen.getByTestId('card-deck'));
      const written = [/^Tout est vu$/, /non traitée/, /^Tout est juste par défaut/].map((text) => {
        const { color, textAlign } = styleOf(page.getByText(text));
        return [color, textAlign];
      });
      expect(written).toEqual([
        [colors.text, undefined],
        [colors.text, undefined],
        [colors.textMuted, undefined],
      ]);
      const finish = page.getByRole('button', { name: 'Terminer la revue' });
      expect(styleOf(finish).backgroundColor).toBe(colors.action);
      expect(styleOf(allTexts(finish)[0]!).color).toBe(onAction);
    },
  );
});

describe('The last page says what is left and completes the review', () => {
  test('Terminer la revue is not where Bien rangé was', async () => {
    await show(['Helm']);
    const bar = styleOf(screen.getByTestId('review-bar'));
    const top = Number(bar.bottom) + BAR;
    await pressCard('Bien rangé');
    await rises();

    const { paddingBottom } = styleOf(screen.getByTestId('night-water'));
    expect(paddingBottom).toBe(top + spacing.lg);
    // The last of the water: nothing is under it.
    const water = within(screen.getByTestId('night-water')).getAllByTestId(/^end:/);
    expect(water.at(-1)).toHaveProp('testID', 'end:finish');
  });

  test('the message of a filing is in the room it leaves', async () => {
    await show(['Helm']);
    await pressCard('Corriger');
    await settle();
    await move('Cuisine');
    await save();
    await settle(3_000);

    expect(night()).not.toBeNull();
    // Right over what iOS keeps at the bottom, as on any screen without a bar.
    expect(toastBottom()).toBe(HOME + spacing.sm);
    const room = Number(styleOf(screen.getByTestId('night-water')).paddingBottom);
    expect(HOME + spacing.sm + tokens.sizes.target).toBeLessThan(room);
  });
});

test('The row leaves with the night', async () => {
  await show(['Helm', 'Argo']);
  await pressCard('Bien rangé');
  const row = () => {
    const { bottom, height, transform } = styleOf(screen.getByTestId('category-dock', hidden));
    const [{ translateY }] = transform as [{ translateY: number }];
    return {
      bottom: Number(bottom) - translateY,
      top: Number(bottom) - translateY + Number(height),
    };
  };
  const place = row();

  await pressNow('Bien rangé');
  // Where the buttons were, as the card lands in it.
  expect(row().bottom).toBe(HOME);
  await settle(RISES_MS - 1);
  expect(row().bottom).toBe(HOME);
  await settle(1);
  expect(row().top).toBeLessThan(0);

  await pressCard('Précédente');
  expect(row()).toEqual(place);
});

type Style = Record<string, unknown>;

/** The height of what scrolls, padding and all. */
function contentHeight(): unknown {
  const { contentContainerStyle } = screen.getByTestId('review-screen').props;
  return StyleSheet.flatten(contentContainerStyle).minHeight;
}

/** The testIDs of what moves by itself in the review: neither an entrance nor a stretch, which end. */
function playing(): string[] {
  return within(screen.getByTestId('review-screen', hidden))
    .queryAllByTestId(/^(wave-.*-drift|scene-stars|mascot-body|mascot-strip)$/, hidden)
    .filter((view) => {
      const { animationName, animationPlayState } = styleOf(view) as Style;
      return animationName !== undefined && animationPlayState !== 'paused';
    })
    .map((view) => String(view.props.testID));
}

/** What VoiceOver says of a view given to iOS. */
const labelOf = (view: unknown) =>
  (view as { props?: { accessibilityLabel?: string } }).props?.accessibilityLabel ?? null;

test('the texts of the night enter as it rises, once, with one vibration', async () => {
  await show(['Helm']);
  const success = jest.mocked(notificationAsync);
  success.mockClear();
  await pressNow('Bien rangé');
  const waits = () =>
    screen.getAllByTestId(/^end:/).map((part) => styleOf(part).animationDelay ?? null);
  expect(waits()).toEqual([0, 40, 80].map((turn) => RISES_MS + 160 + turn));

  await rises();
  await pressCard('Précédente');
  await settle();
  await pressCard('Bien rangé');
  expect(waits()).toEqual([null, null, null]);
  expect(success).toHaveBeenCalledTimes(1);
});

describe('What plays once at the end of a review is seen', () => {
  const plays = () => {
    const parts = screen.getAllByTestId(/^end:/, hidden);
    return parts.every((part) => styleOf(part).animationName !== undefined);
  };
  const success = () => jest.mocked(notificationAsync).mock.calls.length;
  beforeEach(() => jest.mocked(notificationAsync).mockClear());

  test('The end called back before the night rises still plays when it does', async () => {
    await show(['Helm']);
    await pressNow('Bien rangé');
    await settle(RISES_MS - 100);
    await pressNow('Précédente');
    expect(night()).toBeNull();
    await settle();

    await pressNow('Bien rangé');
    expect([plays(), poses(), success()]).toEqual([true, ['awake', 'asleep'], 1]);
    await goOn(RISES_MS);
    await pressNow('Précédente');
    await goOn(1_000);
    await pressNow('Bien rangé');
    expect([plays(), poses(), success()]).toEqual([false, ['asleep'], 1]);
  });

  test('The end left for the list before the night rises still plays when it does', async () => {
    await show(['Helm']);
    await pressNow('Bien rangé');
    await settle(RISES_MS - 100);
    await pressNow('Liste');
    await settle();
    await showCards();
    // There at once, as each time it comes back from the list: nothing plays.
    expect([tide()[0], plays(), poses()]).toEqual([0, false, ['asleep']]);

    await pressNow('Précédente');
    await goOn(1_000);
    await pressNow('Bien rangé');
    expect([plays(), poses(), success()]).toEqual([true, ['awake', 'asleep'], 1]);
  });
});

describe('The night of the review has the moon of the evening', () => {
  /** 30 December 2026 at 21:00: an hour after the last quarter. */
  const EVENING = '2026-12-30T21:00:00+01:00';
  const named = () => within(night()!).getByLabelText(/^Lune : /);
  const partOf = (testID: string) => within(night()!).getByTestId(testID, hidden);
  /** The sky, and the name, as iOS lays them out. */
  const layOutMoon = async (room: number, name: number) => {
    await layOut('night-moon', { y: 0, height: room });
    await layOut('night-moon-name', { y: 0, height: name });
  };

  test('The review ends under the moon of the evening', async () => {
    await show(['Helm'], {}, {}, EVENING);
    await pressCard('Bien rangé');
    await rises();

    expect(styleOf(partOf('moon-half')).left).toBe(0);
    const [{ scaleX }] = styleOf(partOf('moon-ellipse')).transform as [{ scaleX: number }];
    expect(scaleX).toBeLessThan(0.05);
    // Read, though what is drawn around it is not.
    expect(named()).toHaveTextContent('Dernier quartier');
    expect(named()).toHaveProp('accessibilityLabel', 'Lune : dernier quartier');
    for (const silent of ['moon', 'night-drawing']) {
      expect(isHiddenFromAccessibility(partOf(silent))).toBe(true);
    }
    // After the stars, which it hides.
    const order = within(night()!)
      .getAllByTestId(/^(scene-star|moon-disc)$/, hidden)
      .map(({ props }) => props.testID as string);
    expect(order.at(-1)).toBe('moon-disc');
  });

  test('it takes no focus from the texts of the end', async () => {
    jest.mocked(AccessibilityInfo.isScreenReaderEnabled).mockResolvedValue(true);
    await show(['Helm'], {}, {}, EVENING);
    const send = jest.mocked(AccessibilityInfo.sendAccessibilityEvent);
    send.mockClear();
    await pressNow('Bien rangé');
    await settle(1);

    expect(named()).toBeOnTheScreen();
    expect(send.mock.calls.map(([view]) => labelOf(view))).toEqual(['Tout est vu']);
  });

  test('it is under the lines of the top, over the far sea, and smaller when it has less room', async () => {
    await show(['Helm'], {}, {}, EVENING);
    await pressCard('Bien rangé');
    await rises();
    const frame = styleOf(partOf('night-moon'));
    expect(frame.top).toBe(styleOf(partOf('night-sky')).paddingTop);
    expect(Number(frame.bottom)).toBeGreaterThan(SEAS.far);

    const place = () => {
      const { top, width } = styleOf(partOf('night-moon-disc'));
      return { top: Number(top), size: Number(width) };
    };
    await layOutMoon(163, 16);
    expect(place().size).toBe(86);
    await layOutMoon(80, 42);
    expect(place().size).toBeLessThan(86);
    expect(place().top + place().size).toBeLessThan(80);
    expect(Number(styleOf(partOf('night-moon-name')).top)).toBeGreaterThan(
      place().top + place().size,
    );
  });

  test('its hour is the one the night rises at, and it does not change', async () => {
    // A few hours before the moon stops being called « Dernier quartier ».
    await show(['Helm'], {}, {}, '2026-12-31T04:30:00+01:00');
    await pressCard('Bien rangé');
    await rises();
    const seen = () => [
      named().props.accessibilityLabel as string,
      styleOf(partOf('moon-ellipse')).transform,
    ];
    const before = seen();
    await settle(24 * 3_600_000);
    await layOutMoon(163, 16);
    expect(seen()).toEqual(before);
  });

  test('its name is readable on the sky, and on the sea it may reach', () => {
    for (const scheme of ['light', 'dark'] as const) {
      const { sky, sea } = lookOf('night', scheme);
      for (const ground of [sky.top, sky.horizon, sea.far, sea.middle]) {
        expect(contrast(ON_WATER, ground)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});
