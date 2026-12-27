// The sea at the end of an edition (edition-screen, news-cards design D13, D15), on the real engine of
// Reanimated and on the app's real routes. jest lays nothing out: the places are told here.
import { AccessibilityInfo } from 'react-native';

// Before the app, as in the fixtures of the scene: what is loaded after the test library has the mock.
import './EditionEnd';
import './usePastScroll';
import {
  advance,
  aroundEachTest,
  DONE,
  hidden,
  inTheme,
  IVORY,
  PHONE,
  phone,
  seas,
} from '@/features/today/scene/__fixtures__/scene';

import { act, fireEvent, within } from 'expo-router/testing-library';
import { lookOf } from '@/features/today/scene/moments';
import { anEdition } from '@/features/offline/__fixtures__/builders';
import { blend } from '@/testing/blend';
import { drawnStyle, givenAnimation } from '@/testing/motion';
import { setHeaderHeight, setTabBarHeight, styleOf, textOf } from '@/testing/renderApp';
import { WAVE, waveUnit } from '@/ui/art/Wave';
import { EDITION_SEA, WATER } from '@/ui/art/water';
import { contrast } from '@/ui/colour';

import { DAY, setFontScale, showEdition, stories, top } from './__fixtures__/edition';

jest.unmock('react-native-reanimated');

aroundEachTest();

const YESTERDAY = '2026-12-15';
const EDITION = { general: stories(6), tech: stories(4, 'Outil') };
/** Each page that shows an edition: its screen, where the edition is in it, and what comes after its end. */
const PAGES = [
  ["Aujourd'hui", { screen: 'today-screen', edition: 500, after: 180 }],
  ['a previous morning', { screen: 'past-edition-screen', edition: 16, after: 16 }],
] as const;
type Page = (typeof PAGES)[number][1];
/** Where the end is in the edition, and how high. */
const END = { y: 1_400, height: 200 };

const drawn = (testID: string) => top().getByTestId(testID, hidden);
const layOut = (testID: string, y: number, height: number) =>
  fireEvent(drawn(testID), 'layout', {
    nativeEvent: { layout: { x: 0, y, width: phone.width, height } },
  });

/** The edition of the day, or the same one of the day before, as iOS lays it out. */
async function show(page: Page, laidOut = true): Promise<void> {
  const past = page.screen === 'past-edition-screen';
  await showEdition(
    [anEdition(DAY, EDITION), anEdition(YESTERDAY, EDITION)],
    past ? { initialUrl: `/editions/${YESTERDAY}` } : {},
  );
  if (laidOut) {
    await setTabBarHeight(PHONE.tabs, PHONE.height);
    await setHeaderHeight(PHONE.bar);
    await layOut(page.screen, 0, PHONE.height);
    if (!past) {
      await layOut('edition', page.edition, 1_900);
    }
    await layOut('edition-view', past ? page.edition : 0, END.y + END.height);
    // In the block that a fast scroll moves, whose place counts too.
    await layOut('edition-foot', END.y, END.height);
    await layOut('edition-end', 0, END.height);
    await advance(50);
  }
}

/** What shows of the page between its bars. */
const VISIBLE = PHONE.height - PHONE.bar - PHONE.tabs;
/** How far the page is scrolled when its end comes into view, then at its own end. */
const comesAt = ({ edition }: Page) => edition + END.y - VISIBLE;
const endOf = (page: Page) => comesAt(page) + END.height + page.after;

async function scrollTo(page: Page, distance: number): Promise<void> {
  await fireEvent.scroll(drawn(page.screen), {
    nativeEvent: { contentOffset: { x: 0, y: distance - PHONE.bar } },
  });
  await advance(50);
}

/** How far under its place each sea is. */
const under = () =>
  seas.map((sea) => {
    const [step, ...others] = drawnStyle(drawn(`end-${sea}`)).transform ?? [];
    expect(others).toEqual([]);
    return step!.translateY!;
  });

describe('The sea rises at the end of the edition', () => {
  test.each(PAGES)('The sea rises with the scroll: %s', async (_name, page) => {
    await show(page);
    await scrollTo(page, comesAt(page));
    const low = under();
    // The furthest rises the most, 40 points: the others come out from behind the nearest.
    expect(low[0]).toBe(40);
    expect(low[1]!).toBeLessThan(low[0]!);
    expect(low[2]!).toBeLessThan(low[1]!);
    expect(low[2]!).toBeGreaterThan(0);

    const steps = Array.from({ length: 9 }, (_, step) => comesAt(page) + step * 25);
    const rising: number[][] = [];
    for (const distance of steps) {
      await scrollTo(page, distance);
      rising.push(under());
      // It stops with the finger: nothing of it goes on by itself.
      await advance(5_000);
      expect(under()).toEqual(rising.at(-1));
    }
    for (const [step, seen] of rising.entries()) {
      const before = rising[step - 1] ?? low;
      seen.forEach((points, sea) => expect(points).toBeLessThanOrEqual(before[sea]!));
    }
    expect(rising[3]).not.toEqual(low);

    await scrollTo(page, endOf(page));
    expect(under()).toEqual([0, 0, 0]);
    // The same way back.
    for (const [step, distance] of [...steps.entries()].toReversed()) {
      await scrollTo(page, distance);
      expect(under()).toEqual(rising[step]);
    }
    await scrollTo(page, 0);
    expect(under()).toEqual(low);

    // Its waves do not drift: something is already alive on the page.
    expect(
      seas.map((sea) => givenAnimation(drawn(`end-${sea}-wave-drift`))?.animationPlayState),
    ).toEqual(['paused', 'paused', 'paused']);
  });

  test.each(PAGES)('With reduced motion the sea is at its place: %s', async (_name, page) => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    // From the first drawing, before anything is laid out.
    await show(page, false);
    expect(under()).toEqual([0, 0, 0]);
    await show(page);
    for (const distance of [0, comesAt(page), comesAt(page) + 60, endOf(page)]) {
      await scrollTo(page, distance);
      expect(under()).toEqual([0, 0, 0]);
    }
  });

  test.each([
    ['light', '#2F6F6D'],
    ['dark', '#214345'],
  ] as const)('What is written on the sea is readable: %s', async (scheme, near) => {
    inTheme(scheme);
    const { sea } = EDITION_SEA[scheme];
    // The sea of a morning, whatever the hour.
    expect(sea).toEqual(lookOf('morning', scheme).sea);
    expect(sea.near).toBe(near);
    await show(PAGES[0][1]);
    const end = within(drawn('edition-end'));

    // The nearest sea lets a little of the one behind it through.
    const water = blend(sea.near, sea.middle, WATER);
    const texts = ["C'est tout pour ce matin", /^Prochaine édition/].map((text) =>
      end.getByText(text),
    );
    for (const text of texts) {
      expect(styleOf(text).color).toBe(IVORY);
      expect(contrast(IVORY, water)).toBeGreaterThanOrEqual(4.5);
    }
    const done = end.getByRole('button', { name: DONE });
    const label = within(done).getByText(DONE);
    expect(
      contrast(String(styleOf(label).color), String(styleOf(done).backgroundColor)),
    ).toBeGreaterThanOrEqual(4.5);
    expect(end.queryByTestId(/^mascot/, hidden)).toBeNull();
  });

  test.each([1, 3])(
    'the words are under the lowest place of the wave, at text size %d',
    async (fontScale) => {
      await show(PAGES[0][1]);
      await setFontScale(fontScale);
      await scrollTo(PAGES[0][1], comesAt(PAGES[0][1]));

      const end = drawn('edition-end');
      const { paddingTop, overflow } = styleOf(end);
      const nearest = Number(styleOf(drawn('end-near')).top) + under()[2]!;
      const unit = waveUnit(PHONE);
      expect(Number(paddingTop)).toBeGreaterThanOrEqual(nearest + WAVE.foot * unit);
      // Whole over the words at its highest too, and cut where the end is.
      expect(styleOf(drawn('end-near')).bottom).toBe(0);
      expect(overflow).toBe('hidden');
      expect(
        within(end)
          .getAllByText(/./)
          .map((text) => textOf(text).replaceAll('\u00a0', ' ')),
      ).toEqual(["C'est tout pour ce matin", 'Prochaine édition vers 6 h 15.', DONE]);
    },
  );

  test('VoiceOver does not meet it, and it takes no touch', async () => {
    await show(PAGES[1][1]);
    await act(async () => undefined);

    for (const sea of seas) {
      expect(top().queryByTestId(`end-${sea}-wave`)).toBeNull();
      expect(drawn(`end-${sea}-wave`)).toHaveProp('pointerEvents', 'none');
    }
    expect(top().getByText("Fin de l'édition")).toBeVisible();
    expect(top().queryByText(DONE)).toBeNull();
  });
});
