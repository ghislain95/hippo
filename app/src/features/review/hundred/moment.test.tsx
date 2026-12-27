// The moment of a hundredth item at the end of a review (hundredth-item design D3, D6, D7, D9), on the
// app's real routes. When it is where is proven apart (`useMoment.test.ts`); what the real engine is
// given, on the bricks and in `alive.test.tsx`.
import { act, fireEvent, screen, within } from 'expo-router/testing-library';
import { AccessibilityInfo, AppState, Dimensions, type AppStateStatus } from 'react-native';

import { anItem } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { writeAnswers } from '@/testing/fakeWrites';
import {
  alertsShown,
  allTexts,
  followLink,
  goBack,
  press,
  pressAlertButton,
  settle,
  statusBar,
  styleOf,
  textOf,
  topBar,
  type App,
} from '@/testing/renderApp';
import { aReview } from '@/testing/review';
import { resetSettings, tellSetting } from '@/testing/settings';
import { movements } from '@/ui/motion/movements';
import { INK_GROUND, ON_PICTURE } from '@/ui/onPicture';
import tokens from '@/ui/theme/tokens.json';

import {
  at,
  bottomDone,
  copyWithBlock,
  headerDone,
  passAll,
  sentWrites,
  showList,
  showReview,
  today,
} from '../__fixtures__/review';
import { RISES_MS } from '../end/useNightfall';
import { completionName, dropCompletionName } from './completionName';
import { THERE_MS } from './useMoment';

let mockGlass = true;
jest.mock('expo-glass-effect', () => ({
  ...jest.requireActual<object>('expo-glass-effect'),
  isLiquidGlassAvailable: () => mockGlass,
}));

const hidden = { includeHiddenElements: true };
const window = Dimensions.get('window');
const setWindow = (size: Partial<typeof window>) =>
  act(async () => Dimensions.set({ window: { ...window, fontScale: 1, ...size } }));

beforeEach(async () => {
  mockGlass = true;
  resetSettings();
  dropCompletionName();
  jest.spyOn(AppState, 'addEventListener');
  jest.replaceProperty(AppState, 'currentState', 'active');
  await setWindow({});
});

afterEach(async () => {
  await act(async () => Dimensions.set({ window }));
  jest.restoreAllMocks();
  await tearDown();
});

const [FLOODS, LEAVES] = [movements.flood.duration, movements.sheet.duration];
const CENT = "Cent. Cent choses que tu n'as plus besoin de retenir.";

const items = [anItem({ title: 'Helm', analyzed_at: at('02:00') })];
const review = aReview({ items, reviewed_until: at('02:00') });
const content = copyWithBlock({ items });
/** What the server answers to « Terminer »: a hundred, or what is given for one. */
const done = (hundred: unknown) => writeAnswers.ok({ last_review_at: at('02:00'), hundred });

const moment = () => screen.queryByTestId('hundred-moment', hidden);
const inMoment = () => within(moment()!);
const ink = () => inMoment().getByTestId(/^ink-/, hidden).props.testID as string;
/** The whole surface, read as one; null while nothing is written on the ink. */
const surface = () => inMoment().queryByRole('button', hidden);
/** What the eye reads on the ink, word after word. */
const written = () => allTexts(moment()).map(textOf).join(' ').replace(/\s+/g, ' ');
/** What presents it over the whole screen: a `Modal` of React Native. */
const presented = () => moment()!.parent!.props as Record<string, unknown>;
/** iOS says how tall what is written is, its margins included. */
const measured = (height: number) =>
  fireEvent(inMoment().getByTestId('hundred-scroll', hidden), 'contentSizeChange', 375, height);
const touchMoment = () => fireEvent.press(surface() ?? moment()!);
/** jest gives the view itself, whose type does not show what it was drawn with. */
const labelOf = (view: unknown) =>
  (view as { props: { accessibilityLabel?: string } }).props.accessibilityLabel;
const names = (app: App) =>
  app.writes.requests
    .filter(({ path }) => path === '/api/review/done')
    .map(({ completionId }) => completionId);
const appBecomes = (state: AppStateStatus) =>
  act(async () => {
    jest.replaceProperty(AppState, 'currentState', state);
    jest
      .mocked(AppState.addEventListener)
      .mock.calls.forEach(([type, listener]) => type === 'change' && listener(state));
  });

/** Lifts the finger from a button, and lets no time go by. */
const pressNow = (button: ReturnType<typeof bottomDone>) => fireEvent.press(button!);
/** Lets the server answer, and nothing of the moment go by. */
const answered = () => settle(0);

/** Lets this time go by, React drawing in between: each step starts from the one before. */
const goOn = async (ms: number) => {
  for (let left = ms; left > 0; left -= 100) {
    await settle(Math.min(left, 100));
  }
};

/** « Terminer la revue » pressed on the last page, answered this hundred: the moment has just started. */
async function celebrate(hundred: unknown = 100): Promise<App> {
  const app = await showReview(review, { content });
  await passAll();
  await goOn(2_000);
  app.writes.answer(done(hundred));
  await pressNow(bottomDone());
  await answered();
  return app;
}

describe('Ink floods the screen of the iPhone that completed the review', () => {
  test('The ink says the hundred, then the review closes', async () => {
    const app = await celebrate();
    expect([app.pathname(), ink(), surface()]).toEqual(['/review', 'ink-flood', null]);
    // Over the native bar, and the review is seen under it: neither a view of the screen, nor a ground of
    // its own, nor a movement of iOS.
    expect(presented()).toMatchObject({ transparent: true, animationType: 'none' });
    expect(statusBar()).toBe('light');

    await settle(FLOODS);
    expect([ink(), written()]).toEqual(['ink-ground', CENT]);
    expect(styleOf(inMoment().getByTestId('ink-ground', hidden)).backgroundColor).toBe(INK_GROUND);
    for (const text of allTexts(moment())) {
      expect(styleOf(text)).toMatchObject({ color: ON_PICTURE, textAlign: 'center' });
    }
    expect(styleOf(inMoment().getByText('Cent.', hidden))).toMatchObject({
      fontFamily: tokens.fonts.title,
      fontSize: tokens.titleSizes.display,
    });

    // It is no taller than the screen: its time goes on.
    await measured(window.height);
    await settle(THERE_MS - 20);
    expect(styleOf(moment()!).opacity).toBe(1);
    await settle(20);
    // All of it fades as one, over the screen of the review, which is ink (`ending.test.tsx`).
    expect([styleOf(moment()!).opacity, app.pathname()]).toEqual([0, '/review']);
    await settle(LEAVES);
    expect([moment(), app.pathname()]).toEqual([null, '/']);
    expect(sentWrites(app)).toHaveLength(1);
  });

  test('A touch closes the moment', async () => {
    const app = await showList(review, { content });
    expect(statusBar()).toBe('dark');
    app.writes.answer(done(100));
    await pressNow(bottomDone());
    await answered();
    expect(bottomDone()).toBeDisabled();
    // Over the list, whose ground is light, the clock stays dark until the ink is under it. iOS asks the
    // review, and not the ink, for its colour.
    expect(statusBar()).toBe('dark');
    await settle(FLOODS);
    expect(statusBar()).toBe('light');

    await touchMoment();
    expect([styleOf(moment()!).opacity, app.pathname()]).toEqual([0, '/review']);
    // A second touch, as it fades, does nothing more.
    await touchMoment();
    await settle(LEAVES);
    expect([moment(), app.pathname()]).toEqual([null, '/']);
  });

  test('the review closes once: the screen it was opened from stays', async () => {
    const app = await showReview(writeAnswers.ok(aReview()), {
      content,
      initialUrl: `/item/${items[0]!.id}`,
    });
    const under = app.pathname();
    app.writes.fallback = ({ method }) => (method === 'GET' ? writeAnswers.ok(review) : done(100));
    await followLink('/review');
    await settle();
    await press(headerDone()!);
    await settle(FLOODS);
    await touchMoment();
    await touchMoment();
    await goOn(10_000);

    expect([moment(), app.pathname()]).toEqual([null, under]);
  });

  test('A second tap on Terminer la revue does not close the moment', async () => {
    const app = await celebrate();

    await touchMoment();
    await settle(FLOODS / 2);
    await touchMoment();
    // No finger laid while the ink spreads counts, even lifted once it is there.
    expect(moment()).toHaveProp('pointerEvents', 'none');
    await settle(FLOODS / 2);

    expect([written(), styleOf(moment()!).opacity]).toEqual([CENT, 1]);
    expect(moment()).toHaveProp('pointerEvents', 'auto');
    expect(sentWrites(app)).toHaveLength(1);
  });

  test('« Terminer » sends nothing more while the moment is there, and nothing says that it waits', async () => {
    const app = await celebrate();
    const announced = jest.mocked(AccessibilityInfo.announceForAccessibility).mock.calls.length;
    app.writes.fallback = () => done(200);

    for (const button of [headerDone(), bottomDone()]) {
      expect(button).toBeDisabled();
      await pressNow(button);
    }
    for (const wait of [0, FLOODS, 1_000]) {
      await settle(wait);
      expect(screen.queryByText('Envoi au serveur…', hidden)).toBeNull();
    }
    // Under the ink, the one of the page is still there, off.
    const under = screen.getByRole('button', { name: 'Terminer la revue', ...hidden });
    expect(under).toBeDisabled();
    await pressNow(under);
    expect(headerDone()).toBeNull();
    expect(sentWrites(app)).toHaveLength(1);
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledTimes(announced);
  });

  test('the place of the cards is forgotten as soon as the answer is there', async () => {
    const app = await showReview(review, { content });
    await passAll();
    await goOn(2_000);
    const kept = () => app.db.all('SELECT key FROM passed_cards');
    expect(await kept()).toHaveLength(1);
    app.writes.answer(done(100));
    await pressNow(bottomDone());
    await settle(100);

    expect(ink()).toBe('ink-flood');
    expect(await kept()).toEqual([]);
  });

  test('Without a hundred the review closes at once', async () => {
    for (const answer of [
      done(null),
      // An older server, then what no server should answer.
      writeAnswers.ok({ last_review_at: at('02:00') }),
      done(0),
      done(-100),
      done(150),
      done('100'),
    ]) {
      const app = await showList(review, { content });
      app.writes.answer(answer);
      await pressNow(bottomDone());
      await answered();
      expect(moment()).toBeNull();
      await settle(50);
      expect([app.pathname(), moment(), alertsShown()]).toEqual(['/', null, []]);
    }
  });

  test('A moment put aside is still there', async () => {
    const app = await celebrate();
    await goOn(FLOODS + 1_000);
    await appBecomes('background');
    await settle(60_000);
    await appBecomes('active');
    expect([written(), styleOf(moment()!).opacity]).toEqual([CENT, 1]);

    await goOn(THERE_MS + LEAVES);
    expect([moment(), app.pathname()]).toEqual([null, '/']);
  });
});

describe('The app keeps the name of a completion until its answer is shown', () => {
  test('A hundred lost on its way is shown at the next try', async () => {
    const app = await showList(review, { content });
    app.writes.answer(writeAnswers.noAnswer(), done(100));
    await press(headerDone()!);
    await settle();
    await pressAlertButton('Annuler');
    expect(moment()).toBeNull();
    await press(headerDone()!);
    await settle(FLOODS);
    expect(written()).toBe(CENT);
    await touchMoment();
    await settle(LEAVES);

    app.writes.answer(writeAnswers.ok(review), done(null));
    await followLink('/review');
    await settle();
    await press(headerDone()!);
    await settle();
    expect([app.pathname(), moment()]).toEqual(['/', null]);

    const [first, second, third] = names(app);
    expect(first).toBe(second);
    expect(third).not.toBe(second);
    // Answered none: the next one has another name again.
    expect([completionName(), names(app).length]).not.toContain(third);
  });

  test('« Réessayer » sends the same name', async () => {
    const app = await showList(review, { content });
    app.writes.answer(writeAnswers.noAnswer(), done(100));
    await press(headerDone()!);
    await settle();
    await pressAlertButton('Réessayer');
    await settle(FLOODS);

    expect(written()).toBe(CENT);
    expect(new Set(names(app)).size).toBe(1);
    expect(names(app)).toHaveLength(2);
  });

  test('A review left before its answer keeps its hundred', async () => {
    const app = await showList(review, { content });
    const held = app.writes.hold();
    app.writes.answer(held.answer);
    await press(headerDone()!);
    await goBack();
    held.release(done(100));
    await settle(FLOODS);
    expect([app.pathname(), moment()]).toEqual(['/', null]);

    app.writes.answer(writeAnswers.ok(review), done(100));
    await followLink('/review');
    await settle();
    await press(headerDone()!);
    await settle(FLOODS);

    expect(written()).toBe(CENT);
    const [first, second] = names(app);
    expect(first).toBe(second);
  });

  test('a review found once the moment is over can still be completed', async () => {
    // Its native bar is opaque then: it must not stay as the ink had it.
    mockGlass = false;
    const app = await celebrate();
    const { title, hideBackButton, translucent, backgroundColor } = topBar('today');
    // A notification touched meanwhile opened a fiche, under the ink.
    await followLink(`/item/${items[0]!.id}`);
    await goOn(FLOODS + THERE_MS + LEAVES);
    expect([moment(), app.pathname()]).toEqual([null, `/item/${items[0]!.id}`]);
    await goBack();
    // As it was, and no longer ink.
    expect([app.pathname(), screen.queryByTestId('review-ink', hidden)]).toEqual(['/review', null]);
    expect(screen.getByText('Tout est vu')).toBeOnTheScreen();
    expect(topBar('today')).toMatchObject({ title, hideBackButton, translucent, backgroundColor });

    app.writes.answer(done(null));
    expect(headerDone()).toBeEnabled();
    await press(headerDone()!);
    await settle();
    expect([app.pathname(), sentWrites(app).length]).toEqual(['/', 2]);
  });
});

describe('The moment is for everyone', () => {
  test('With reduced motion the ink and its text are there at once', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    const app = await celebrate();
    expect([ink(), written(), styleOf(moment()!).opacity]).toEqual(['ink-ground', CENT, 1]);
    expect(inMoment().getByTestId('crossing-still', hidden)).toBeOnTheScreen();
    expect(inMoment().queryAllByTestId(/^(word|crossing-way|crossing-bubbles)$/, hidden)).toEqual(
      [],
    );
    // Its texts are whole: iOS breaks their lines, and leaves no word alone on the second of two.
    for (const text of allTexts(moment())) {
      expect(text).toHaveProp('lineBreakStrategyIOS', 'push-out');
    }

    await touchMoment();
    await settle(1_000);
    expect(styleOf(moment()!).opacity).toBe(1);
    expect(1_000).toBeGreaterThan(RISES_MS);
    await touchMoment();
    expect(styleOf(moment()!).opacity).toBe(0);
    await settle(movements.fade.duration);
    expect([moment(), app.pathname()]).toEqual([null, '/']);
  });

  test('VoiceOver reads the moment and closes it', async () => {
    jest.mocked(AccessibilityInfo.isScreenReaderEnabled).mockResolvedValue(true);
    const app = await showReview(review, { content });
    await passAll();
    await goOn(2_000);
    const focus = jest.mocked(AccessibilityInfo.sendAccessibilityEvent);
    focus.mockClear();
    app.writes.answer(done(100));
    await pressNow(bottomDone());
    await settle(50);

    expect(focus.mock.calls.map(([view, event]) => [labelOf(view), event])).toEqual([
      [CENT, 'focus'],
    ]);
    const read = moment()!.queryAll(
      ({ props }) => props.accessible === true || props.accessibilityLabel !== undefined,
    );
    expect(read.map(({ props }) => props.accessibilityLabel)).toEqual([CENT]);
    expect(moment()).toHaveProp('accessibilityViewIsModal', true);
    // Nothing else says how it ends, and it does not end alone.
    expect(surface()).toHaveProp('accessibilityHint', 'Ferme la revue.');

    await settle(60_000);
    expect([written(), styleOf(moment()!).opacity]).toEqual([CENT, 1]);
    await fireEvent(surface()!, 'accessibilityEscape');
    await settle(LEAVES);
    expect([moment(), app.pathname()]).toEqual([null, '/']);
  });

  test('a double tap of VoiceOver closes it too', async () => {
    const app = await celebrate();
    await act(async () => tellSetting('screenReaderChanged', true));
    await settle(60_000);
    await touchMoment();
    await settle(LEAVES);
    expect([moment(), app.pathname()]).toEqual([null, '/']);
  });

  test('The largest texts are whole', async () => {
    const small = { width: 375, height: 667, fontScale: 3.12 };
    await setWindow(small);
    const app = await showList(review, { content });
    app.writes.answer(done(2_300));
    await press(headerDone()!);
    await settle(FLOODS);

    expect(written()).toBe(
      "Deux mille trois cents. Deux mille trois cents choses que tu n'as plus besoin de retenir.",
    );
    for (const text of allTexts(moment())) {
      expect(text).not.toHaveProp('numberOfLines');
      expect(text).not.toHaveProp('adjustsFontSizeToFit');
      expect(text.props.allowFontScaling).not.toBe(false);
    }
    // A long word is not cut in two: the title goes down a size.
    const [first] = allTexts(moment());
    expect(styleOf(first!)).toMatchObject({
      fontFamily: tokens.fonts.title,
      fontSize: tokens.titleSizes.subheading,
    });
    expect(inMoment().queryByTestId('crossing', hidden)).toBeNull();
    // As high as the window at least, and no more held to it: what is taller scrolls, and answers a touch.
    const scroll = inMoment().getByTestId('hundred-scroll', hidden);
    expect(within(scroll).getByRole('button', hidden)).toBe(surface());
    expect(styleOf(surface()!)).toMatchObject({ minHeight: small.height });
    expect(styleOf(surface()!).height).toBeUndefined();
    // Alone, in the middle, and not under the way of a mascot that is not there.
    expect(styleOf(surface()!).justifyContent).toBe('center');
    expect(styleOf(surface()!).paddingTop).toBeLessThan(small.height / 4);

    // Its time would cut one who is still scrolling.
    await measured(small.height + 200);
    await settle(60_000);
    expect(styleOf(moment()!).opacity).toBe(1);
    await touchMoment();
    await settle(LEAVES);
    expect([moment(), app.pathname()]).toEqual([null, '/']);
  });
});

test('nothing of the moment is in the review before it', async () => {
  await showReview(review, { content });
  expect([moment(), today().queryByTestId(/^ink-(flood|ground)$/, hidden)]).toEqual([null, null]);
});
