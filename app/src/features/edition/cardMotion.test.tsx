// What moves in the cards of an edition (story-screen, ink-drawings, news-cards design D13), on the real
// engine of Reanimated and on the app's real routes. What iOS tells the UI thread of the scroll is played
// by `followNativeScroll`, what it tells JavaScript by `testing/cards`. Every title is fictitious.
import { AccessibilityInfo } from 'react-native';

// Before the app, as in the fixtures of the scene: what is loaded after the test library has the mock.
import './CardFoot';
import './CardPlace';
import './EndCard';
import './KeepBox';
import './StoryHeader';
import '@/ui/motion/useCardPlace';
import {
  advance,
  aroundEachTest,
  hidden,
  inTheme,
  IVORY,
  MASCOT,
  PHONE,
  ticks,
} from '@/features/today/scene/__fixtures__/scene';

import { within } from 'expo-router/testing-library';
import { anEdition, type EditionStory } from '@/features/offline/__fixtures__/builders';
import { blend } from '@/testing/blend';
import { dragCards, letCardsGo, stopCards, turnTo, turnWith } from '@/testing/cards';
import { drawnStyle, givenAnimation } from '@/testing/motion';
import { followNativeScroll } from '@/testing/nativeScroll';
import { goBack, press, setHeaderHeight, settle, styleOf } from '@/testing/renderApp';
import { WAVE, waveUnit } from '@/ui/art/Wave';
import { EDITION_SEA, WATER } from '@/ui/art/water';
import { contrast } from '@/ui/colour';
import tokens from '@/ui/theme/tokens.json';

import { DAY, showEdition, stories, story, top } from './__fixtures__/edition';
import { way } from './__fixtures__/story';

jest.unmock('react-native-reanimated');

aroundEachTest();

/** From a card to the next on this iPhone. */
const INTERVAL = PHONE.width - 2 * tokens.spacing.xl + tokens.spacing.sm;
/** How tall a card is. */
const CARD = PHONE.height - PHONE.bar;

let scroll: ReturnType<typeof followNativeScroll>;

/** The cards of these events, open on the first one, `place` in front. */
async function open(general: EditionStory[], place = 1, reduced = false): Promise<void> {
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(reduced);
  await showEdition([anEdition(DAY, { general })]);
  // After the page under the cards, which follows its own scroll.
  scroll = followNativeScroll();
  await press(story(general[0]!.title));
  await setHeaderHeight(PHONE.bar);
  await settle(1_600);
  if (place > 1) {
    await turnTo(place);
    await bringTo(place);
  }
}

/** The finger has the cards at `place`, from 1, as iOS tells both threads. */
async function bringTo(place: number): Promise<void> {
  await dragCards(place, Math.round(place));
  await scroll({ x: (place - 1) * INTERVAL });
}

const cardAt = (place: number) => within(top().getAllByTestId('story-place', hidden)[place - 1]!);
/** The steps of the transform of what has this name on the card at `place`, now. */
const movedOn = (place: number, testID: string) =>
  Object.assign({}, ...(drawnStyle(cardAt(place).getByTestId(testID, hidden)).transform ?? [])) as {
    scale?: number;
    translateX?: number;
    translateY?: number;
  };
const sizeOf = (place: number) => movedOn(place, 'story-card').scale;
const glideOf = (place: number) => movedOn(place, 'ink-pattern-glide').translateX;

/** What moves by itself in the cards, the ones beside included: not the parts that enter, once. */
const moving = () =>
  top()
    .getByTestId('story-cards')
    .queryAll((view) => {
      const given = givenAnimation(view);
      return given?.animationIterationCount !== undefined && given.animationPlayState !== 'paused';
    })
    .map(({ props }) => String(props.testID));

describe('The cards move with the finger', () => {
  test('A neighbour grows as it comes in front', async () => {
    await open(stories(2));
    const seen = async (place: number) => {
      await bringTo(place);
      const at = [sizeOf(1), sizeOf(2), glideOf(1), glideOf(2)];
      // It stops with the finger: nothing of it goes on by itself.
      await advance(2_000);
      expect([sizeOf(1), sizeOf(2), glideOf(1), glideOf(2)]).toEqual(at);
      return at.map((one) => Number(one!.toFixed(4)));
    };

    expect(await seen(1)).toEqual([1, 0.95, 0, -24]);
    expect(await seen(1.5)).toEqual([0.975, 0.975, 12, -12]);
    expect(await seen(2)).toEqual([0.95, 1, 24, 0]);
    expect(await seen(1.5)).toEqual([0.975, 0.975, 12, -12]);
    expect(await seen(1)).toEqual([1, 0.95, 0, -24]);
    // Pulled beyond the first one, it keeps its size.
    await scroll({ x: -60 });
    expect(sizeOf(1)).toBe(1);
    expect(glideOf(1)).toBeCloseTo(0);
  });

  test('it is so from the first drawing, on whichever card it opens', async () => {
    await showEdition([anEdition(DAY, { general: stories(3) })]);
    await press(story('Actualité 2'));

    expect([1, 2, 3].map(sizeOf)).toEqual([0.95, 1, 0.95]);
  });

  test('the curves of a card leave more slowly than its text', async () => {
    await open(stories(1));
    const slower = () => movedOn(1, 'story-curves-slower').translateY;
    expect(slower()).toBe(0);

    await scroll(120);
    expect(slower()).toBe(30);
    // Pulled below its top.
    await scroll(-80);
    expect(slower()).toBe(0);
  });

  test('One vibration for each card under the finger', async () => {
    await open(stories(3));
    expect(ticks()).toBe(0);

    await dragCards(1.4);
    expect(ticks()).toBe(0);
    await dragCards(1.7, 1);
    expect(ticks()).toBe(1);
    // It trembles around half way.
    for (const place of [1.51, 1.49, 1.51]) {
      await dragCards(place, Math.round(place));
    }
    await letCardsGo(2);
    await stopCards();
    expect(ticks()).toBe(1);

    await turnWith(() => press(way('Suivante')!));
    await dragCards(2.7, 3);
    await letCardsGo(3);
    await stopCards();
    expect(ticks()).toBe(1);
  });

  test('With reduced motion the menu shows its card at once', async () => {
    await open(stories(3), 1, true);
    const still = () => {
      expect([1, 2, 3].map(sizeOf)).toEqual([1, 1, 1]);
      expect(glideOf(2)).toBe(0);
    };
    still();

    await press(way('Suivante')!);
    await scroll({ x: INTERVAL });
    expect(cardAt(2).getByTestId('story-card')).toBeTruthy();
    still();
    for (const place of [2.3, 2.7, 3]) {
      await bringTo(place);
      still();
    }
    expect(cardAt(3).getByTestId('story-card')).toBeTruthy();
    expect(moving()).toEqual([]);
  });
});

describe('A text opened for the first time', () => {
  const partsOf = (place: number) =>
    cardAt(place)
      .getAllByTestId('story-part', hidden)
      .map((part) => givenAnimation(part));

  test('A text brought in front is simply there', async () => {
    await showEdition([anEdition(DAY, { general: stories(2) })]);
    await press(story('Actualité 1'));

    const parts = partsOf(1);
    expect(parts.map((given) => given?.animationDelay)).toEqual([0, 60, 240]);
    for (const given of parts) {
      expect(given).toMatchObject({
        animationDuration: 400,
        animationFillMode: 'backwards',
        animationName: {
          from: { opacity: 0, transform: [{ translateY: 24 }] },
          to: { opacity: 1, transform: [{ translateY: 0 }] },
        },
      });
    }
    // Its line grows into its head, which is there.
    expect(
      cardAt(1)
        .getByTestId('story-head')
        .queryAll((view) => givenAnimation(view) !== null),
    ).toEqual([]);

    await settle(1_600);
    expect(partsOf(2)).toEqual([null, null, null]);
    await turnTo(2);
    expect(partsOf(2)).toEqual([null, null, null]);
  });

  test('a text already read is there too, and one read once does not enter again', async () => {
    await showEdition([anEdition(DAY, { general: stories(4) })]);
    await press(story('Actualité 1'));
    await settle(1_600);
    // Far enough to be drawn again, and made unread meanwhile.
    await press(top().getByRole('button', { name: /^Non lue, / }));
    await settle();
    await turnTo(4);
    await turnTo(1);
    expect(partsOf(1)).toEqual([null, null, null]);

    await goBack();
    await press(story('Actualité 1'));
    expect(partsOf(1)).toEqual([null, null, null]);
  });
});

describe('The mascot and the sea of the cards', () => {
  /** How much of its mascot a card shows out of the water: 1 at its place, 0 once it is under. */
  const outOf = (place: number, height: number) =>
    Math.max(1 - (movedOn(place, 'card-mascot').translateY ?? 0) / height, 0);
  const steps = Array.from({ length: 21 }, (_, step) => 2 + step / 20);
  const seen = () => {
    const [foot, end] = [1, 2].map((place) => {
      const mascot = cardAt(place + 1).getByTestId('mascot', hidden);
      return outOf(place + 1, Number(styleOf(mascot).height));
    });
    return [foot!, end!];
  };

  test('The cards never show two mascots at once', async () => {
    await open(stories(2), 2);
    await scroll(400);
    const way = [];
    for (const place of steps) {
      await bringTo(place);
      const [foot, end] = seen();
      expect(Math.min(foot!, end!)).toBe(0);
      way.push([foot, end]);
      // The other neighbour has none either.
      expect(outOf(1, Number(styleOf(cardAt(1).getByTestId('mascot', hidden)).height))).toBe(0);
      if (place === 2.75) {
        break;
      }
    }
    expect(way[0]).toEqual([1, 0]);
    expect(way[5]![0]).toBeGreaterThan(0);
    expect(way[10]).toEqual([0, 0]);
    expect(way[15]![1]).toBeGreaterThan(0);
    await bringTo(3);
    expect(seen()).toEqual([0, 1]);

    // The same way back.
    for (const [step, expected] of [...way.entries()].toReversed()) {
      await bringTo(steps[step]!);
      expect(seen()).toEqual(expected);
    }
  });

  test('with reduced motion there is one, on the card in front, and nothing moves', async () => {
    await open(stories(2), 2, true);
    for (const place of steps) {
      await bringTo(place);
      const front = Math.abs(place - 2.5) < 0.01 ? null : Math.round(place);
      expect(seen()).toEqual([front === 2 ? 1 : 0, front === 3 ? 1 : 0]);
      expect(movedOn(3, 'end-rise').translateY).toBe(0);
    }
    expect(moving()).toEqual([]);
  });

  test.each(['light', 'dark'] as const)(
    'The sea of the last card rises with what is written on it: %s',
    async (scheme) => {
      inTheme(scheme);
      await open(stories(2), 2);
      const low = () => movedOn(3, 'end-rise').translateY!;
      // From the lower third of the card to its place, the upper one.
      await bringTo(2);
      expect(low()).toBeCloseTo(CARD / 3);
      await bringTo(2.5);
      expect(low()).toBeCloseTo(CARD / 6);
      await bringTo(3);
      expect(low()).toBe(0);

      // In one block: what is written is under the lines of the nearest wave, wherever the sea is.
      const card = cardAt(3);
      const block = within(card.getByTestId('end-rise', hidden));
      const unit = waveUnit(PHONE);
      const words = styleOf(block.getByTestId('end-card-words'));
      const wave = CARD / 3 - WAVE.line * unit;
      expect(Number(words.paddingTop)).toBeGreaterThanOrEqual(wave + WAVE.foot * unit);
      const { sea } = EDITION_SEA[scheme];
      expect(styleOf(block.getByTestId('end-card-near-water', hidden)).tintColor).toBe(sea.near);
      expect(contrast(IVORY, blend(sea.near, sea.middle, WATER))).toBeGreaterThanOrEqual(4.5);
    },
  );

  test('what moves by itself is on the card in front, for a minute at most', async () => {
    await open(stories(2));
    const atFoot = [...MASCOT, 'foot-wave-drift'];
    const onLast = [
      'end-card-far-drift',
      'end-card-middle-drift',
      ...MASCOT,
      'end-card-near-drift',
    ];
    expect(moving()).toEqual(atFoot);
    await advance(60_000);
    expect(moving()).toEqual([]);

    // The last card is drawn beside this one, and is still.
    await turnTo(2);
    expect(cardAt(3).getByTestId('end-card', hidden)).toBeTruthy();
    expect(moving()).toEqual(atFoot);
    await turnTo(3);
    expect(moving()).toEqual(onLast);
    await advance(60_000);
    expect(moving()).toEqual([]);

    await turnTo(2);
    expect(moving()).toEqual(atFoot);
  });
});
