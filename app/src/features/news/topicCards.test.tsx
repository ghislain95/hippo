// The topics as cards and the gauge of their weight (news-choices-screen, news-screens design D3, D4), on
// the app's real routes and the real engine of Reanimated. Fictitious sources and words.
import * as Haptics from 'expo-haptics';
import { Dimensions } from 'react-native';

import { drawnStyle, resetReducedMotion } from '@/testing/motion';
import '@/ui/InkGauge';

// After what is above, which has the real engine by then: `renderApp` loads a library that puts the
// mock back for what is loaded after it.
import { act, fireEvent, screen } from 'expo-router/testing-library';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { takeGauge } from '@/testing/gauge';
import { writeAnswers } from '@/testing/fakeWrites';
import { holdPress, takeByScroll } from '@/testing/press';
import { alertsShown, pressTab, press, settle, styleOf, textOf, within } from '@/testing/renderApp';
import { symbolsOf } from '@/ui/__fixtures__/state';
import { PATTERN } from '@/ui/art/patternOf';
import { categoryColour, categoryFill, contrast } from '@/ui/colour';
import tokens from '@/ui/theme/tokens.json';

import {
  aChoices,
  aFeed,
  aGeneralFeed,
  aProposedFeed,
  aProposedTopic,
  aTopic,
  failing,
  SIXTEEN,
  sixteenTopics,
} from './__fixtures__/builders';
import { openNews, page, row, setFontScale } from './__fixtures__/page';
import type { TopicWeight } from './choices';
import { lookOf } from './looks';

jest.unmock('react-native-reanimated');

jest.mock('expo-haptics', () => ({
  ...jest.requireActual<typeof Haptics>('expo-haptics'),
  impactAsync: jest.fn(async () => undefined),
}));

const taps = () => jest.mocked(Haptics.impactAsync).mock.calls.length;

beforeEach(() => {
  resetReducedMotion();
  jest.mocked(Haptics.impactAsync).mockClear();
});

afterEach(async () => {
  await setFontScale(1);
  jest.restoreAllMocks();
  await tearDown();
});

const hidden = { includeHiddenElements: true };
const BUSY = 'Un changement était déjà en cours. Refais ce geste.';
/** The width of a gauge, told here: jest lays nothing out. A place is 100 points. */
const WIDTH = 300;

const java = (weight: TopicWeight = 'normal') =>
  aTopic(7, 'Java et JVM', [1, 2, 3], { key: 'java', weight, text: 'Les versions de Java.' });
const ai = () => aTopic(8, 'IA', [1], { key: 'ai' });
const choices = (...topics: ReturnType<typeof aTopic>[]) =>
  aChoices({ topics, feeds: [aFeed(1, 'Zinc'), aFeed(2, 'Cuivre'), aFeed(3, 'Étain')] });

const gauge = (name = 'Java et JVM') =>
  page().getByRole('adjustable', { name: `Place de ${name} dans Ta veille` });
const said = (name?: string) => String(gauge(name).props.accessibilityValue.text);
/** The words written under a gauge. */
const written = (name?: string) =>
  within(gauge(name))
    .getAllByText(/./)
    .map((text) => textOf(text).replaceAll('\u00a0', ' '));
/** How many of its three places are inked, a part of one while it moves. */
const inked = (name?: string) => {
  const ink = within(gauge(name)).getByTestId('gauge-ink');
  const [step] = drawnStyle(ink).transform as unknown as [{ translateX: string }];
  return Number((3 * (1 + parseFloat(step.translateX) / 100)).toFixed(2));
};
const card = (index = 0) => page().getAllByTestId('topic-card')[index]!;

async function lay(name?: string): Promise<void> {
  const track = within(gauge(name)).getByTestId('gauge-track');
  await fireEvent(track, 'layout', { nativeEvent: { layout: { width: WIDTH, height: 18 } } });
}
async function take(name?: string, id = 7) {
  await lay(name);
  return takeGauge(`weight-pan-${id}`);
}
const adjust = async (actionName: 'increment' | 'decrement') => {
  await fireEvent(gauge(), 'accessibilityAction', { nativeEvent: { actionName } });
  await settle();
};

describe('The topics are cards in their colour', () => {
  test('A topic is a card in its colour', async () => {
    const app = await openNews(choices(java()));

    expect(styleOf(card())).toMatchObject({
      backgroundColor: categoryFill(lookOf('java').colour).fill,
    });
    expect(styleOf(card()).boxShadow).toBeTruthy();
    expect(within(card()).getByTestId('ink-pattern', hidden)).toBeTruthy();
    expect(
      within(card())
        .getAllByText(/./)
        .map((text) => textOf(text).replaceAll('\u00a0', ' ')),
    ).toEqual([
      'Java et JVM',
      '3 sources',
      'Les versions de Java.',
      'Normal',
      '2 événements au plus',
    ]);

    const button = row('Java et JVM');
    await holdPress(button);
    expect(within(button).getAllByTestId('ink-drop', hidden)).toHaveLength(1);
    await takeByScroll(button);
    await press(button);
    await settle();
    expect(app.pathname()).toBe('/news/topic/7');
  });

  test.each(['light', 'dark'] as const)(
    'Every colour of the topics is read, in %s',
    async (scheme) => {
      const topics = [
        ...SIXTEEN.map(([key, name], i) => aTopic(i + 1, name, [1], { key })),
        aTopic(20, 'Vélo', [1]),
      ];
      await openNews(aChoices({ topics, feeds: [aFeed(1, 'Zinc'), aGeneralFeed(2, 'La Dune')] }), {
        themeChoice: scheme,
      });

      const cards = [page().getByTestId('general-card'), ...page().getAllByTestId('topic-card')];
      expect(cards).toHaveLength(18);
      for (const shown of cards) {
        const ground = String(styleOf(shown).backgroundColor);
        const texts = within(shown).getAllByText(/./);
        expect(texts.length).toBeGreaterThan(1);
        for (const text of texts) {
          expect(contrast(String(styleOf(text).color), ground)).toBeGreaterThanOrEqual(4.5);
        }
        for (const ink of within(shown).queryAllByTestId('gauge-ink')) {
          expect(contrast(String(styleOf(ink).backgroundColor), ground)).toBeGreaterThanOrEqual(
            4.5,
          );
        }
      }
    },
  );

  test.each([
    ['the usual text size', 1, tokens.titleSizes.heading],
    ['the largest standard one', 1.353, tokens.titleSizes.heading],
    ['the first accessibility one', 1.786, tokens.titleSizes.body],
    ['the largest accessibility one', 3.571, tokens.titleSizes.body],
  ])('The name of a topic has room for its words, at %s', async (_what, scale, size) => {
    await openNews(choices(java()));
    await setFontScale(scale);

    for (const shown of [card(), page().getByTestId('general-card')]) {
      const name = within(shown).getByTestId('news-name');
      expect(styleOf(name).fontSize).toBe(size);
      expect(name.props.numberOfLines).toBeUndefined();
      // Nothing beside it at the accessibility sizes.
      expect(symbolsOf(shown)).toHaveLength(scale > 1.5 ? 0 : 2);
    }
  });

  test('The curves fill a card that grows, and come back with it', async () => {
    // An iPhone that does not fold: on the window of jest, wider, the drawing is larger already.
    const window = Dimensions.get('window');
    await act(async () => Dimensions.set({ window: { ...window, width: 402 } }));
    try {
      await openNews(choices(java()));
      const curves = () => {
        const style = styleOf(within(card()).getByTestId('ink-pattern-image', hidden));
        return { height: Number(style.height), above: -Number(style.marginTop) };
      };
      const lays = (height: number) =>
        fireEvent(card(), 'layout', { nativeEvent: { layout: { width: 370, height } } });
      const usual = curves();
      expect(usual.height).toBe(PATTERN.height);

      await lays(1_000);
      // The drawing is placed from the middle of the card.
      expect(curves().above).toBeGreaterThanOrEqual(500);
      expect(curves().height - curves().above).toBeGreaterThanOrEqual(500);

      await lays(200);
      expect(curves()).toEqual(usual);
    } finally {
      await act(async () => Dimensions.set({ window }));
    }
  });

  test('A failing source of the news is told on its card', async () => {
    await openNews(
      aChoices({ feeds: [aGeneralFeed(1, 'La Dune'), aGeneralFeed(2, 'Le Cap', failing(3))] }),
    );

    const general = page().getByTestId('general-card');
    expect(within(general).getByText('1 ne répond plus')).toBeVisible();
    expect(row('Actualité générale').props.accessibilityLabel).toBe(
      'Actualité générale, 2 sources, 1 ne répond plus',
    );
    expect(within(general).queryByTestId('ink-gauge')).toBeNull();
  });

  test.each(['light', 'dark'] as const)(
    'A topic proposed opens its sheet, in %s',
    async (scheme) => {
      const names = ['Un', 'Deux', 'Trois', 'Quatre'];
      const app = await openNews(
        aChoices({
          proposed: [
            aProposedTopic(
              'garden',
              'Plantes',
              names.map((name) => aProposedFeed(name)),
            ),
          ],
        }),
        { themeChoice: scheme },
      );
      const { background, text, textMuted } = tokens.colors[scheme];
      const proposed = page().getByTestId('proposed-card');
      const { backgroundColor, borderColor, borderWidth } = styleOf(proposed);
      expect(Number(borderWidth)).toBeGreaterThan(0);
      expect(contrast(String(borderColor), background)).toBeGreaterThanOrEqual(1.5);
      const mark = categoryColour(lookOf('garden').colour, scheme, tokens.colors[scheme].accent);
      for (const colour of [text, textMuted, mark]) {
        expect(contrast(colour, String(backgroundColor))).toBeGreaterThanOrEqual(4.5);
      }
      expect(within(proposed).getByText('Un, Deux, Trois')).toBeVisible();

      await press(row('Plantes'));
      await settle();
      expect(app.pathname()).toBe('/news-topic');
    },
  );
});

describe('The weight of a topic is set by the finger on its card', () => {
  test('The finger sets a weight in one change', async () => {
    const app = await openNews(choices(java()));
    expect(written()).toEqual(['Normal', '2 événements au plus']);

    const finger = await take();
    await finger.to(-90);
    expect(written()).toEqual(['Moins', '1 événement au plus']);
    expect(inked()).toBe(1.1);
    expect(taps()).toBe(1);
    await finger.to(0);
    await finger.to(90);
    expect(written()).toEqual(['Plus', '3 événements au plus']);
    // Moins, Normal, Plus.
    expect(taps()).toBe(3);
    expect(app.news.sent()).toEqual([]);

    await finger.letGo();
    await settle();

    expect(app.news.sent()).toEqual([['PATCH', '/api/news/topics/7', { weight: 'more' }]]);
    expect(said()).toBe('Plus, 3 événements au plus');
    expect(inked()).toBe(3);
    expect(app.pathname()).toBe('/news');
  });

  test('A weight let go where it was sends nothing', async () => {
    const app = await openNews(choices(java()));

    const finger = await take();
    await finger.to(90);
    await finger.to(10);
    await finger.letGo();
    await settle();

    expect(app.news.sent()).toEqual([]);
    expect(said()).toBe('Normal, 2 événements au plus');
    expect(inked()).toBe(2);
  });

  test('a gauge taken while its ink still comes starts from its weight', async () => {
    const app = await openNews(choices(java('more')));
    expect(inked()).toBeLessThan(3);

    const finger = await take();
    await finger.to(-10);
    await finger.letGo();
    await settle();

    expect(app.news.sent()).toEqual([]);
    expect(inked()).toBe(3);
    expect(taps()).toBe(0);
  });

  test('a gauge held while its weight changes elsewhere does not bring the one before back', async () => {
    const app = await openNews(choices(java('less')));
    const held = app.news.hold();
    app.news.answer(held.answer);
    await press(within(gauge()).getByTestId('gauge-place-3'));
    expect(said()).toBe('Plus, 3 événements au plus');

    const finger = await take();
    held.release(writeAnswers.never());
    await settle(15_000);
    expect(said()).toBe('Moins, 1 événement au plus');
    await finger.letGo();
    await settle();

    expect(app.news.sent()).toHaveLength(1);
    expect(inked()).toBe(1);
  });

  test('a double tap of VoiceOver sets nothing', async () => {
    const app = await openNews(choices(java('less')));

    // Told to iOS as handled: it does not touch the middle of the gauge in its place.
    await fireEvent(gauge(), 'accessibilityTap');
    await settle();

    expect(gauge().props.onAccessibilityTap).toBeTruthy();
    expect(app.news.sent()).toEqual([]);
  });

  test('A touch on a place sets that weight', async () => {
    const app = await openNews(choices(java()));

    await press(within(gauge()).getByTestId('gauge-place-1'));
    await settle();

    expect(app.news.sent()).toEqual([['PATCH', '/api/news/topics/7', { weight: 'less' }]]);
    expect(said()).toBe('Moins, 1 événement au plus');
    expect(app.pathname()).toBe('/news');
  });

  test('VoiceOver adjusts a weight', async () => {
    const app = await openNews(choices(java('less')));
    expect(said()).toBe('Moins, 1 événement au plus');

    await adjust('increment');
    expect(said()).toBe('Normal, 2 événements au plus');
    await adjust('increment');
    expect(said()).toBe('Plus, 3 événements au plus');
    await adjust('increment');

    expect(said()).toBe('Plus, 3 événements au plus');
    expect(app.news.sent()).toEqual([
      ['PATCH', '/api/news/topics/7', { weight: 'normal' }],
      ['PATCH', '/api/news/topics/7', { weight: 'more' }],
    ]);
  });

  test('A weight that is not answered goes back on its card', async () => {
    const app = await openNews(choices(java()));
    app.news.answer(writeAnswers.never());

    const finger = await take();
    await finger.to(90);
    await finger.letGo();
    await settle();
    expect(said()).toBe('Plus, 3 événements au plus');
    await settle(15_000);

    expect(said()).toBe('Normal, 2 événements au plus');
    expect(alertsShown().at(-1)?.title).toBe('Pas de réseau');
    await settle();
    expect(inked()).toBe(2);
    await settle(60_000);
    expect(app.news.sent()).toHaveLength(1);
  });

  test('Two weights are not sent together', async () => {
    const app = await openNews(choices(java(), ai()));
    const held = app.news.hold();
    app.news.answer(held.answer);
    await press(within(gauge()).getByTestId('gauge-place-3'));

    const finger = await take('IA', 8);
    await finger.to(-90);
    await finger.letGo();
    await settle();

    expect(app.news.sent()).toHaveLength(1);
    expect(page().getByText(BUSY)).toBeVisible();
    expect(said('IA')).toBe('Normal, 2 événements au plus');
    expect(inked('IA')).toBe(2);
    expect(said()).toBe('Plus, 3 événements au plus');
    held.release(writeAnswers.ok(java('more')));
    await settle();
    expect(app.news.sent()).toHaveLength(1);
  });

  test('a second gesture on the same topic leaves the first one shown', async () => {
    const app = await openNews(choices(java()));
    const held = app.news.hold();
    app.news.answer(held.answer);
    await press(within(gauge()).getByTestId('gauge-place-3'));

    await press(within(gauge()).getByTestId('gauge-place-2'));
    await settle();

    expect(page().getByText(BUSY)).toBeVisible();
    expect(said()).toBe('Plus, 3 événements au plus');
    expect(inked()).toBe(3);
    held.release(writeAnswers.ok(java('more')));
    await settle();
    expect(app.news.sent()).toHaveLength(1);
  });

  test('Offline, a gauge shows its weight and does not move', async () => {
    const app = await openNews(choices(java('less')));
    app.news.networkOff = true;
    await settle(12 * 60_000);
    await pressTab('library');
    await pressTab('today');
    await settle();
    expect(page().getByText('Hors ligne')).toBeVisible();

    expect(gauge()).toBeDisabled();
    await press(within(gauge()).getByTestId('gauge-place-3'));
    await adjust('increment');
    const finger = await take();
    await finger.to(200);
    await finger.letGo();
    await settle();

    expect(said()).toBe('Moins, 1 événement au plus');
    expect(inked()).toBe(1);
    expect(app.news.sent()).toEqual([]);
  });

  test('A gauge taken away by iOS goes back', async () => {
    const app = await openNews(choices(java()));

    const finger = await take();
    await finger.to(90);
    await finger.interrupt();
    await settle();

    expect(said()).toBe('Normal, 2 événements au plus');
    expect(inked()).toBe(2);
    expect(app.news.sent()).toEqual([]);
  });

  test('A gauge is usable at the largest text size', async () => {
    await openNews(aChoices({ topics: [java(), ai()], proposed: sixteenTopics() }));
    await setFontScale(3.1);

    for (const shown of page().getAllByTestId('ink-gauge')) {
      expect(Number(styleOf(shown).minHeight)).toBeGreaterThanOrEqual(tokens.sizes.target);
      for (const text of within(shown).getAllByText(/./)) {
        expect(text.props.numberOfLines).toBeUndefined();
      }
    }
    for (const name of page().getAllByTestId('news-name')) {
      expect(name.props.numberOfLines).toBeUndefined();
    }
  });

  test('Only the left edge goes back', async () => {
    await openNews(choices(java()));

    const [news] = (screen.root?.queryAll(
      (node) => node.type === 'RNSScreen' && String(node.props.screenId).startsWith('news/index'),
    ) ?? []) as { props: Record<string, unknown> }[];
    expect(news?.props.fullScreenSwipeEnabled).toBe('false');
    expect(news?.props.gestureEnabled).not.toBe(false);
  });
});
