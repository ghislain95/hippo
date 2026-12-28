// What floats at the bottom of a screen without tabs (floating-bars, glass-bars design D3 to D6), on
// the app's real routes. The bricks have their own tests, `ui/glass/`.
import { act, fireEvent, screen, within } from 'expo-router/testing-library';
import { AccessibilityInfo, StyleSheet } from 'react-native';

import { showEdition, stories, story, top } from '@/features/edition/__fixtures__/edition';
import { anAnalysedItem, genericExample, openFiche } from '@/features/fiche/__fixtures__/fiche';
import { setFontScale } from '@/features/library/__fixtures__/entries';
import type { Item } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import {
  at,
  copyWithBlock,
  itemCard,
  pressCard,
  showReview,
} from '@/features/review/__fixtures__/review';
import { writeAnswers } from '@/testing/fakeWrites';
import { openReview } from '@/testing/openReview';
import {
  goBack,
  inTop,
  press,
  setSafeArea,
  settle,
  styleOf,
  type AppOptions,
} from '@/testing/renderApp';
import { aReview } from '@/testing/review';
import tokens from '@/ui/theme/tokens.json';

const hidden = { includeHiddenElements: true };
const { spacing } = tokens;

type Scheme = 'light' | 'dark';
type Queries = ReturnType<typeof within>;

const accepted: Pick<AppOptions, 'writes'> = {
  writes: (writes) => {
    writes.fallback = () => writeAnswers.ok({});
  },
};

const THREE = ['Contexte', 'Pièges', 'Suite'].map((heading) => ({ heading, body: heading }));
const aFiche = (overrides: Partial<Item> = {}) =>
  anAnalysedItem({ ...genericExample(), sections: THREE }, { title: 'Helm', ...overrides });

const helm = aFiche({ analyzed_at: at('02:00') });
const showCard = (themeChoice: Scheme) => {
  const items = [helm];
  return showReview(aReview({ items }), { content: copyWithBlock({ items }), themeChoice });
};

beforeEach(async () => {
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(false);
  await setFontScale(1);
});

afterEach(async () => {
  await setFontScale();
  jest.restoreAllMocks();
  await tearDown();
});

/** Tells the height of a bar, as iOS does. */
const layOut = (bar: ReturnType<typeof screen.getByTestId>, height: number) =>
  fireEvent(bar, 'layout', { nativeEvent: { layout: { x: 16, y: 700, width: 370, height } } });

/** The room left at the end of a page for a bar 52 points high. */
const isRoom = (node: Parameters<typeof styleOf>[0]) => styleOf(node).height === 52;

/** The bar and what is drawn before it on the same screen. */
function expectFloating(shown: Queries, testID: string, scheme: Scheme): void {
  const page = tokens.colors[scheme].background;
  const bar = styleOf(shown.getByTestId(testID));
  expect(bar).toMatchObject({ position: 'absolute', left: 16, right: 16, bottom: 34 });
  expect([bar.backgroundColor, bar.borderTopWidth]).toEqual([undefined, undefined]);
  // Clear at its top, full at the lower edge of the bar, down to the bottom of the screen.
  expect(styleOf(shown.getByTestId('page-fade', hidden))).toMatchObject({
    bottom: 0,
    left: 0,
    right: 0,
    height: 34 + 52 + spacing.xxl,
    backgroundImage: `linear-gradient(to top, ${page} 34px, ${page}00)`,
  });
  const drawn = shown.getAllByTestId(/^(page-fade|[a-z-]+-(scroll|screen|bar))$/, hidden);
  const order = drawn.map((node) => String(node.props.testID));
  expect(order.slice(order.indexOf('page-fade') - 1)).toEqual([
    expect.stringMatching(/-(scroll|screen)$/),
    'page-fade',
    testID,
  ]);
}

describe('What floats at the bottom lets the page be read around it', () => {
  test.each(['light', 'dark'] as const)('No opaque band at the bottom: %s', async (scheme) => {
    const phone = () => setSafeArea({ bottom: 34, inTabs: 83, height: 874 });
    await showCard(scheme);
    await phone();
    await layOut(screen.getByTestId('review-bar'), 52);
    expectFloating(inTop('today'), 'review-bar', scheme);

    await press(itemCard()!);
    await settle();
    await phone();
    await layOut(screen.getByTestId('fiche-review-bar'), 52);
    expectFloating(inTop('today'), 'fiche-review-bar', scheme);
    await tearDown();

    await openFiche([aFiche()], { ...accepted, themeChoice: scheme });
    await phone();
    await layOut(screen.getByTestId('fiche-reading-bar'), 52);
    expectFloating(inTop('library'), 'fiche-reading-bar', scheme);
    await tearDown();

    await showEdition({ general: stories(3) }, { themeChoice: scheme });
    await press(story('Actualité 2'));
    await phone();
    await layOut(screen.getByTestId('action-bar'), 52);
    expectFloating(inTop('today'), 'action-bar', scheme);
  });

  test('The bar is at its place before the tabs are gone', async () => {
    await openFiche([aFiche()], accepted);
    const bar = () => styleOf(screen.getByTestId('fiche-reading-bar'));

    // iOS still counts the tab bar for the screens of the tabs, then no more.
    await setSafeArea({ bottom: 34, inTabs: 83, height: 874 });
    expect(bar()).toMatchObject({ position: 'absolute', bottom: 34 });
    await setSafeArea({ bottom: 34, height: 874 });
    expect(bar().bottom).toBe(34);
  });

  test.each([
    ['', 34, 34],
    [' on an iPhone without a home indicator', 0, spacing.lg],
  ])('What stands above the bar does not jump%s', async (_name, inset, edge) => {
    const inProgress = {
      read_status: 'in_progress',
      read_progress: 0.4,
      read_progress_at: '2026-12-03T05:00:00Z',
    } as const;
    await openFiche([aFiche(inProgress)], accepted);
    // iOS still counts the tabs for the screens they were over: they are not there.
    await setSafeArea({ bottom: inset, inTabs: inset + 49, height: 874 });
    /** Where « Reprendre » is, how high the fade goes and what is left free under the fiche. */
    const places = () => {
      const { contentContainerStyle } = screen.getByTestId('fiche-scroll').props;
      return [
        styleOf(screen.getByTestId('fiche-footer')).bottom,
        styleOf(screen.getByTestId('page-fade', hidden)).height,
        StyleSheet.flatten(contentContainerStyle).paddingBottom,
      ];
    };
    const offer = within(screen.getByTestId('fiche-footer')).getByRole('button', {
      name: 'Reprendre à 40 %',
    });
    expect(offer).toBeVisible();

    const drawn = places();
    // From the edge of the bar for the first two; iOS leaves the inset free under the content itself.
    expect(drawn).toEqual([
      edge + 52 + spacing.sm,
      edge + 52 + spacing.xxl,
      edge - inset + 52 + spacing.xxl,
    ]);
    await layOut(screen.getByTestId('fiche-reading-bar'), 52);
    expect(places()).toEqual(drawn);
  });

  test('The bar goes down after the last card', async () => {
    await showCard('light');
    await setSafeArea({ bottom: 34, height: 874 });
    await layOut(screen.getByTestId('review-bar'), 52);
    const bar = () => screen.getByTestId('review-bar', hidden);
    const way = () => screen.getByTestId('review-bar-way', hidden);
    const fade = () => styleOf(screen.getByTestId('page-fade', hidden));
    const down = () => styleOf(way()).transform;
    const { animationName: rise } = styleOf(bar());
    expect([down(), fade().transform]).toEqual([[{ translateY: 0 }], [{ translateY: 0 }]]);

    await pressCard('Bien rangé');
    expect(screen.getByText('Tout est vu')).toBeVisible();
    // Under the edge of the screen, the edge and the shadow of the glass too, neither touched nor
    // read, and never by an opacity.
    expect(down()).toEqual([{ translateY: 34 + 52 + spacing.lg }]);
    expect(way()).toHaveProp('pointerEvents', 'none');
    expect(screen.queryByRole('button', { name: 'Bien rangé' })).toBeNull();
    expect([styleOf(bar()).opacity, styleOf(way()).opacity]).toEqual([undefined, undefined]);
    // Alone, it takes the fade with it, at its pace: the page does not come back behind it at once.
    const { height, transform } = fade();
    expect(height).toBe(34 + 52 + spacing.xxl);
    expect(transform).toEqual([{ translateY: height }]);
    const pace = ({ transitionDuration, transitionTimingFunction }: ReturnType<typeof styleOf>) => [
      transitionDuration,
      transitionTimingFunction,
    ];
    expect(pace(fade())).toEqual(pace(styleOf(way())));
    expect(fade().transitionDuration).toBe(280);

    // Once the night has risen, the fade, which is over the page and so over it, comes back only when
    // that one is down.
    await settle(600);
    await pressCard('Précédente');
    expect([down(), fade().transform]).toEqual([[{ translateY: 0 }], [{ translateY: height }]]);
    await settle(500);
    expect([down(), fade().transform]).toEqual([[{ translateY: 0 }], [{ translateY: 0 }]]);
    expect(way()).toHaveProp('pointerEvents', 'box-none');
    expect(screen.getByRole('button', { name: 'Bien rangé' })).toBeVisible();
    // The same bar all along: it does not come again from under the edge.
    expect(styleOf(bar()).animationName).toBe(rise);
  });

  test('opened again on its last page, the review has its bar down', async () => {
    const app = await showCard('light');
    await pressCard('Bien rangé');
    await goBack();
    app.writes.answer(writeAnswers.ok(aReview({ items: [helm] })));
    await openReview();
    expect(screen.getByText('Tout est vu')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Bien rangé' })).toBeNull();

    await pressCard('Précédente');
    expect(screen.getByRole('button', { name: 'Bien rangé' })).toBeVisible();
  });

  test('with reduced motion it is gone, then there, at once', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    await showCard('light');
    const way = () => styleOf(screen.getByTestId('review-bar-way', hidden));

    await pressCard('Bien rangé');

    expect(way().transform).not.toEqual([{ translateY: 0 }]);
    expect(way().transitionProperty).toBeUndefined();
    expect(styleOf(screen.getByTestId('page-fade', hidden)).transitionProperty).toBeUndefined();
  });

  test('without a home indicator, it is away from the bottom as from the sides', async () => {
    await showCard('light');
    await setSafeArea({ bottom: 0, inTabs: 49, height: 667 });

    expect(styleOf(screen.getByTestId('review-bar'))).toMatchObject({
      bottom: 16,
      left: 16,
      right: 16,
    });
  });

  test('The end of the page is above the bar', async () => {
    await showEdition({ general: stories(3) });
    await press(story('Actualité 2'));
    await setSafeArea({ bottom: 34, height: 874 });
    await layOut(screen.getByTestId('action-bar'), 52);

    // iOS leaves the home indicator free under the content, which ends with as much as the bar.
    const last = top()
      .getByTestId('story-screen')
      .queryAll((node) => node.props.testID === 'media-list' || isRoom(node));
    expect(last.map(isRoom)).toEqual([false, true]);
  });

  test('Large texts end the page with the buttons', async () => {
    await setFontScale(1.786);
    await showCard('light');

    const inScroll = within(screen.getByTestId('review-screen'));
    for (const name of ['Corriger', 'Bien rangé']) {
      expect(inScroll.getByRole('button', { name })).toBeVisible();
    }
    expect(screen.queryByTestId('review-bar')).toBeNull();
    expect(screen.queryByTestId('page-fade', hidden)).toBeNull();
  });

  test('with large texts a fiche has nothing from side to side, nor a fade', async () => {
    await setFontScale(1.786);
    await showCard('light');
    await press(itemCard()!);
    await settle();
    // The buttons end the fiche, and the reading bar is round in its corner.
    const inScroll = within(screen.getByTestId('fiche-scroll'));
    expect(inScroll.getByRole('button', { name: 'Bien rangé' })).toBeVisible();
    expect(screen.getByRole('button', { name: /^Sommaire, \d sections, / })).toBeVisible();
    expect(screen.queryByTestId('page-fade', hidden)).toBeNull();
    await tearDown();

    await openFiche([aFiche()], accepted);
    expect(screen.getByRole('button', { name: /^Sommaire, \d sections, / })).toBeVisible();
    expect(screen.queryByTestId('page-fade', hidden)).toBeNull();
  });
});

describe('A floating control is in the glass of iOS, or on a plain surface', () => {
  /** The one glass of the bar of the review, which « Corriger » shares with « Plus tard ». */
  const pillOfCorrect = () => {
    const glass = within(screen.getByTestId('review-bar')).getByTestId('glass');
    expect(within(glass).getByRole('button', { name: 'Corriger' })).toBeVisible();
    return glass;
  };

  test('Reduced transparency takes the glass away', async () => {
    const listened = jest.mocked(AccessibilityInfo.addEventListener).mock.calls;
    listened.length = 0;
    await showCard('light');
    /** What iOS sends to all that follows the setting. */
    const reduceTransparency = (reduced: boolean) =>
      act(async () => {
        const told = listened.filter(([event]) => event === 'reduceTransparencyChanged');
        // Followed once for all the controls.
        expect(told).toHaveLength(1);
        told.forEach(([, listener]) => (listener as unknown as (r: boolean) => void)(reduced));
      });
    const ground = pillOfCorrect;
    expect(ground().type).toMatch(/GlassEffect/);

    await reduceTransparency(true);
    expect(ground().type).toBe('View');
    expect(styleOf(ground())).toMatchObject({
      backgroundColor: tokens.colors.light.surface,
      borderColor: tokens.colors.light.border,
      borderWidth: StyleSheet.hairlineWidth,
    });

    await reduceTransparency(false);
    expect(ground().type).toMatch(/GlassEffect/);
    expect(styleOf(ground()).backgroundColor).toBeUndefined();
  });

  test('Glass where iOS has it: in the theme of the app, on an iPhone in light', async () => {
    await showCard('dark');
    const inButton = (name: string) => within(screen.getByRole('button', { name }));

    expect(pillOfCorrect()).toHaveProp('colorScheme', 'dark');
    expect(inButton('Bien rangé').queryByTestId('glass')).toBeNull();
    expect(styleOf(inButton('Bien rangé').getByTestId('bar-control-ink'))).toMatchObject({
      backgroundColor: tokens.colors.dark.action,
    });
  });
});
