// The card of the review under a finger (living-review design D1 to D3), on the app's real routes and on
// the real engine of Reanimated. How it leans is proven whole on the brick (`ui/motion/CardDeck.test.tsx`).
import { AccessibilityInfo, Dimensions, useColorScheme } from 'react-native';

import { drawnStyle, resetReducedMotion } from '@/testing/motion';
// What moves here and on Aujourd'hui, under the review, before the app, whose test library puts the mock
// of Reanimated back for what is loaded after it.
import '@/features/covers/CoverImage';
import '@/features/today/scene/SceneStrip';
import '@/features/today/scene/TodayScene';
import '@/features/today/usePageScroll';
import '@/ui/art/InkStroke';
import '@/ui/art/InkThread';
import '@/ui/motion/ElasticReveal';
import '@/ui/motion/CardDeck';
import { HELD_LIGHT } from '@/ui/motion/HeldLight';
import '@/ui/motion/Pressable';
import '@/ui/motion/TrackedScrollView';
import '@/ui/Screen';

import { act, fireEvent, screen, within } from 'expo-router/testing-library';
import { aCategory, anItem, type Item } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { blend } from '@/testing/blend';
import { writeAnswers } from '@/testing/fakeWrites';
import { interruptCard, leaveCard, moveCard, takeCard, touchCard } from '@/testing/pan';
import { holdPress, liftPress, movePress, takeByScroll, touchDown, wait } from '@/testing/press';
import { layersOf, levelOf, normal, raisedIn } from '@/testing/relief';
import { settle, styleOf, type App } from '@/testing/renderApp';
import { aReview } from '@/testing/review';
import { CATEGORY_PALETTE } from '@/ui/categoryPalette';
import { categoryFill, contrast } from '@/ui/colour';
import { themeFor } from '@/ui/theme/theme';

import {
  inDeck,
  at,
  copyWithBlock,
  itemCard,
  pressCard,
  sentWrites,
  showReview,
} from './__fixtures__/review';

jest.unmock('react-native-reanimated');

const hidden = { includeHiddenElements: true };
const window = Dimensions.get('window');
const setWindow = (next: typeof window) => act(async () => Dimensions.set({ window: next }));

beforeEach(async () => {
  jest.mocked(useColorScheme).mockReturnValue('light');
  resetReducedMotion();
  await setWindow({ ...window, fontScale: 1 });
});

afterEach(async () => {
  jest.restoreAllMocks();
  await setWindow(window);
  await tearDown();
});

const CUISINE = 9;
const KUBERNETES = 7;
const [WIDTH, HEIGHT] = [window.width - 32, 600];
const filed = (title: string): Item =>
  anItem({ title, status: 'analyzed', category_id: CUISINE, analyzed_at: at('02:00') });

/** The review of these items, after the proposed category Kubernetes when asked. */
async function show(titles: string[], { proposed = false } = {}): Promise<App> {
  const items = titles.map(filed);
  const kubernetes = aCategory(KUBERNETES, 'Kubernetes', { status: 'proposed', item_count: 1 });
  const proposals = proposed ? [kubernetes] : [];
  const app = await showReview(aReview({ items, proposed_categories: proposals }), {
    content: copyWithBlock({ items, categories: [aCategory(CUISINE, 'Cuisine'), ...proposals] }),
  });
  await fireEvent(front(), 'layout', {
    nativeEvent: { layout: { x: 0, y: 0, width: WIDTH, height: HEIGHT } },
  });
  await settle();
  return app;
}

type Host = ReturnType<typeof screen.getByTestId>;

/** The card in front, whole. */
const front = () =>
  inDeck()
    .getAllByTestId(/^card:/, hidden)
    .find(({ props }) => props.pointerEvents === 'auto') as Host;
const inFront = (testID: string) => within(front()).getByTestId(testID, hidden);
/** How it leans, up or down then across, in degrees. */
const lean = () => {
  const steps = Object.assign({}, ...(drawnStyle(inFront('card-lean')).transform ?? [])) as Record<
    string,
    unknown
  >;
  return ['rotateX', 'rotateY'].map((axis) => parseFloat(String(steps[axis] ?? 0)));
};
/** Where a part of its picture is, from its place. */
const place = (testID: string) => {
  const steps = Object.assign({}, ...(drawnStyle(inFront(testID)).transform ?? [])) as Record<
    string,
    number
  >;
  // Without `-0`.
  return [steps.translateX, steps.translateY].map((points = 0) => points + 0);
};
const colourOf = (card: Host) => styleOf(card).backgroundColor;

describe('The card held leans towards the finger', () => {
  test('The light and the curves follow the finger', async () => {
    await show(['Helm']);
    const light = () => drawnStyle(inFront('held-light')).opacity;
    expect([light(), place('ink-pattern-glide')[0]]).toEqual([0, 0]);

    // Held on its right, in the middle of its height.
    await touchCard({ x: WIDTH, y: HEIGHT / 2 });
    await settle(600);
    expect(light()).toBe(1);
    expect(place('held-light')).toEqual([115, 0]);

    await leaveCard();
    await takeCard(0.1, { x: WIDTH, y: HEIGHT / 2 });
    await settle(300);
    const [across] = place('held-light');
    expect(across).toBeCloseTo(115 + (0.1 * window.width * 230) / 500);
    expect(place('ink-pattern-glide')[0]).toBeCloseTo(-0.12 * 0.1 * window.width);
    await moveCard(0.6);
    await settle(16);
    expect(place('ink-pattern-glide')[0]).toBe(-24);

    await interruptCard();
    await settle(1_000);
    expect([light(), place('ink-pattern-glide')[0]]).toEqual([0, 0]);
    // Cut by the frame of the picture, and silent.
    expect(styleOf(inFront('cover')).overflow).toBe('hidden');
    expect(inFront('held-light')).toHaveProp('pointerEvents', 'none');
    expect(inFront('held-light')).toHaveProp('accessibilityElementsHidden', true);
  });

  test('A button of a leaning card keeps its press', async () => {
    const app = await show([], { proposed: true });
    const accept = screen.getByRole('button', { name: 'Accepter Kubernetes' });
    app.writes.answer(writeAnswers.ok(aCategory(KUBERNETES, 'Kubernetes')));

    // The pan is told of the same finger, which rests: it never takes the card.
    const leanUnder = async () => {
      await touchCard({ x: 40, y: 400 });
      await touchDown(accept);
      await wait(600);
      expect(Math.abs(lean()[1]!)).toBeGreaterThan(3);
    };
    // The room of the button is the one it had as the finger was laid: a finger that leaves it, then one
    // that trembles.
    await leanUnder();
    await movePress(accept, { x: 0, y: 200 });
    await leaveCard();
    await liftPress(accept);
    await settle();
    expect(sentWrites(app)).toHaveLength(0);

    await leanUnder();
    await movePress(accept, { x: 6, y: -6 });
    await leaveCard();
    await liftPress(accept);
    await settle();
    expect(sentWrites(app)).toHaveLength(1);
  });

  test('A light leaves the icon readable', () => {
    for (const colour of [...CATEGORY_PALETTE.map(({ stored }) => stored), null]) {
      const { fill, on } = categoryFill(colour);
      expect(contrast(on, blend('#FFFFFF', fill, HELD_LIGHT))).toBeGreaterThanOrEqual(3);
    }
  });

  test('With reduced motion the held card stays flat', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    await show(['Helm']);
    const { border, surface } = themeFor('light').colors;

    await touchCard();
    await touchDown(itemCard()!);
    await wait(180);
    // Late: not while a slow finger starts to move it.
    expect(colourOf(itemCard()!)).toBe(surface);
    await wait(60);
    expect(colourOf(itemCard()!)).toBe(border);
    expect([lean(), drawnStyle(inFront('held-light')).opacity]).toEqual([[0, 0], 0]);
    await takeByScroll(itemCard()!);
    await leaveCard();
    await wait(200);
    expect(colourOf(itemCard()!)).toBe(surface);

    await takeCard(0.2);
    await settle(300);
    expect([lean(), drawnStyle(inFront('card-shadow-held')).opacity]).toEqual([[0, 0], 0]);
    await interruptCard();
  });
});

test('A card of the review keeps its size under the finger', async () => {
  await show(['Helm']);
  const { surface } = themeFor('light').colors;

  await holdPress(itemCard()!);
  await wait(100);

  expect(within(itemCard()!).getByTestId('ink-drop', hidden)).toBeOnTheScreen();
  expect(colourOf(itemCard()!)).toBe(surface);
  expect(drawnStyle(itemCard()!).transform ?? []).toEqual([]);
  await takeByScroll(itemCard()!);
});

describe('Three levels of ink raise what opens on a page', () => {
  test.each(['light', 'dark'] as const)(
    'The cards of the review are raised: %s',
    async (scheme) => {
      jest.mocked(useColorScheme).mockReturnValue(scheme);
      await show(['Helm', 'Tarte tatin', 'Note']);
      /** The card in front, then the next one. */
      const levels = () =>
        [0, 1].map((index) => {
          const card = inDeck()
            .getAllByTestId(/^card:/, hidden)
            .at(-1 - index)!;
          const raised = raisedIn(card).filter((host) => (drawnStyle(host).opacity ?? 1) > 0);
          return raised.map((host) => [levelOf(host, scheme), layersOf(host).length]);
        });

      expect(levels()).toEqual([[['card', 1]], [['card', 1]]]);
      // The one behind is cut to the size of the one in front, inside its shadow.
      const [behind] = inDeck().getAllByTestId(/^card:/, hidden);
      expect(styleOf(behind!).overflow).toBeUndefined();
      expect(raisedIn(inDeck().getByTestId('deck-edge', hidden))).toEqual([]);

      // The next one keeps it in front.
      await pressCard('Bien rangé');
      await settle();
      expect(levels()).toEqual([[['card', 1]], [['card', 1]]]);
    },
  );

  test('what is written over the card stays readable under the shadow of what is held', () => {
    for (const scheme of ['light', 'dark'] as const) {
      const { colors, shadows } = themeFor(scheme);
      // As if it touched the card, which comes nearer: the shadow starts lower than its top.
      const ground = (['card', 'held'] as const).reduce((under, level) => {
        const { y, blur, spread, color } = shadows[level];
        const part = 1 - normal((y - spread) / (blur / 2));
        const alpha = Number.parseInt(color.slice(7), 16) / 255;
        return blend(color.slice(0, 7), under, alpha * part);
      }, colors.background);
      for (const colour of [colors.textMuted, colors.accent]) {
        expect(contrast(colour, ground)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});
