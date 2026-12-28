// What moves in the moment of a hundredth item, and what rests under it (hundredth-item design D8 to D10):
// on the app's real routes and on the real engine of Reanimated. jest plays no CSS animation: each is
// proven whole on its brick; here, which ones the engine holds, and when.
import { Dimensions } from 'react-native';

import { givenAnimation } from '@/testing/motion';
// What moves here and on Aujourd'hui, under the review, before the app, whose test library puts the mock
// of Reanimated back for what is loaded after it.
import '@/features/today/scene/SceneStrip';
import '@/features/today/scene/Stars';
import '@/features/today/scene/TodayScene';
import '@/features/today/usePageScroll';
import '@/ui/art/Crossing';
import '@/ui/art/InkStroke';
import '@/ui/art/InkThread';
import '@/ui/art/Mascot';
import '@/ui/art/Wave';
import '@/ui/motion/CardDeck';
import '@/ui/motion/ElasticReveal';
import '@/ui/motion/Entrance';
import '@/ui/motion/InkFlood';
import '@/ui/motion/Pressable';
import '@/ui/motion/Slide';
import '@/ui/motion/TrackedScrollView';
import '@/ui/motion/Words';
import '@/ui/Screen';
import '../end/NightMascot';
import './HundredMoment';

import { act, fireEvent, screen, within } from 'expo-router/testing-library';
import { aCategory, anItem } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { writeAnswers } from '@/testing/fakeWrites';
import { settle, styleOf } from '@/testing/renderApp';
import { aReview } from '@/testing/review';
import { resetSettings } from '@/testing/settings';
import { mascotsIn } from '@/ui/__fixtures__/state';
import { movements, transitionOf } from '@/ui/motion/movements';

import { at, bottomDone, copyWithBlock, pressCard, showReview } from '../__fixtures__/review';
import { dropCompletionName } from './completionName';
import { THERE_MS } from './useMoment';

jest.unmock('react-native-reanimated');

const hidden = { includeHiddenElements: true };
const window = Dimensions.get('window');
/** An iPhone 18 Pro. */
const PHONE = { ...window, width: 402, height: 874, fontScale: 1 };

beforeEach(async () => {
  resetSettings();
  dropCompletionName();
  await act(async () => Dimensions.set({ window: PHONE }));
});

afterEach(async () => {
  await act(async () => Dimensions.set({ window }));
  jest.restoreAllMocks();
  await tearDown();
});

type Host = ReturnType<typeof screen.getByTestId>;

const [FLOODS, CROSSES] = [movements.flood.duration, movements.crossing.duration];
const moment = () => screen.getByTestId('hundred-moment', hidden);
const night = () => screen.getByTestId('review-night', hidden);
const poses = (shown: Host) => mascotsIn(within(shown)).map(({ pose }) => pose);
/** The views under this one that the iPhone moves at each image, by their name. */
const moving = (shown: Host, ones: (view: Host) => boolean) =>
  shown
    .queryAll((view) => {
      const given = givenAnimation(view);
      return given !== null && given.animationPlayState !== 'paused' && ones(view);
    })
    .map(({ props }) => String(props.testID));
/** What moves by itself for as long as it is seen, and not what entered once. */
const ambient = () =>
  moving(night(), (view) => givenAnimation(view)!.animationIterationCount !== undefined);
/** What moves over the ink: neither the ink itself nor what is written, which has entered in a second. */
const crossing = () =>
  moving(moment(), ({ props }) => !['ink-flood', 'word'].includes(String(props.testID)));

/** Lets this time go by, React drawing in between: each step starts from the one before. */
async function goOn(ms: number): Promise<void> {
  for (let left = ms; left > 0; left -= 100) {
    await settle(Math.min(left, 100));
  }
}

/** « Terminer la revue » answered 100 on the last page, whose mascot has fallen asleep. */
async function celebrate(): Promise<void> {
  const items = [anItem({ title: 'Helm', category_id: 3, analyzed_at: at('02:00') })];
  const app = await showReview(aReview({ items, reviewed_until: at('02:00') }), {
    content: copyWithBlock({ items, categories: [aCategory(3, 'Tech')] }),
  });
  await pressCard('Bien rangé');
  await goOn(6_000);
  expect(poses(night())).toEqual(['asleep']);
  app.writes.answer(writeAnswers.ok({ last_review_at: at('02:00'), hundred: 100 }));
  await fireEvent.press(bottomDone()!);
  await settle(0);
}

test('The mascot crosses the ink alone', async () => {
  await celebrate();
  expect(moving(moment(), () => true)).toEqual(['ink-flood']);
  expect(poses(moment())).toEqual([]);

  // Once the ink covers the night and the one that sleeps there.
  await goOn(FLOODS);
  expect(poses(moment())).toEqual(['diving']);
  const way = givenAnimation(screen.getByTestId('crossing-way', hidden))!;
  const { from, to } = way.animationName as Record<
    'from' | 'to',
    { transform: [{ translateX: number }] }
  >;
  // Its middle, from the one of the window: it is some 345 points wide, so leaned.
  expect(from.transform[0].translateX).toBeLessThan(-PHONE.width / 2 - 173);
  expect(to.transform[0].translateX).toBeGreaterThan(PHONE.width / 2 + 173);

  await goOn(CROSSES);
  expect(poses(moment())).toEqual([]);
  // Well before the ink fades.
  expect(CROSSES).toBeLessThan(THERE_MS);
  expect(styleOf(moment()).opacity).toBe(1);
});

test('« Cent. » is written once the ink is there, then its sentence', async () => {
  await celebrate();
  await goOn(FLOODS);
  const waits = within(moment())
    .getAllByTestId('word', hidden)
    .map((word) => Number(givenAnimation(word)!.animationDelay));

  // One word, then the nine of the sentence, each after the one before.
  expect(waits).toHaveLength(10);
  expect(waits[0]).toBeGreaterThanOrEqual(300);
  expect(waits[1]! - waits[0]!).toBeGreaterThanOrEqual(200);
  expect(waits).toEqual(waits.toSorted((a, b) => a - b));
  // All read a good while before it goes.
  expect(THERE_MS - waits.at(-1)! - movements.enter.duration).toBeGreaterThan(2_000);
});

test('The night rests under the ink, and little moves over it', async () => {
  await celebrate();
  // One would see it stop as the ink spreads over it.
  expect(ambient()).toEqual(
    expect.arrayContaining(['scene-stars', 'wave-far-drift', 'wave-near-drift', 'mascot-body']),
  );

  await goOn(FLOODS);
  expect(ambient()).toEqual([]);
  expect(crossing()).toEqual(expect.arrayContaining(['crossing-way', 'crossing-bubbles']));
  expect(crossing().length).toBeLessThanOrEqual(18);

  await goOn(CROSSES);
  expect([ambient(), crossing()]).toEqual([[], []]);
});

test('the moment fades as one, and the ink comes without any fade', async () => {
  await celebrate();
  const { opacity, ...given } = Object.assign(
    {},
    ...[moment().props.jestInlineStyle as object[]].flat(3),
  ) as Record<string, unknown>;
  expect(opacity).toBe(1);
  expect(given).toMatchObject({
    transitionProperty: 'opacity',
    transitionDuration: transitionOf('sheet', 'opacity').transitionDuration,
  });
});
