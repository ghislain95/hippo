// The line of the event read last settles once its cards are closed (card-opening, news-cards design D10), on
// the app's real routes and the real engine of Reanimated. When the screen is back, whatever it grew from:
// `ui/motion/Landing.test.tsx`. Every title is fictitious.
import { AccessibilityInfo, StyleSheet } from 'react-native';

import { givenAnimation, resetReducedMotion } from '@/testing/motion';
import { resetTransition, runBack } from '@/testing/transition';
import '@/ui/motion/Landing';

// After what is above, which has the real engine by then: `renderApp` loads a library that puts the mock
// back for what is loaded after it.
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { turnTo } from '@/testing/cards';
import {
  chooseInMenu,
  closesInto,
  endOpening,
  endReturn,
  grownScreens,
  press,
  settle,
  startReturn,
} from '@/testing/renderApp';
import { movements } from '@/ui/motion/movements';

import { DAY, focused, showEdition, stories, story, today, top } from './__fixtures__/edition';

jest.unmock('react-native-reanimated');

jest.mock('@/ui/motion/useTransitionValues', () => ({
  useTransitionValues: () =>
    jest.requireActual<typeof import('@/testing/transition')>('@/testing/transition').transition,
}));

const hidden = { includeHiddenElements: true };

/** Touches a line, until its card covers the page. */
async function open(title: string): Promise<void> {
  await press(story(title));
  await settle();
  await endOpening();
}
/** Closes the cards by their button, up to the list: iOS has not told its end yet. */
async function closeInto(): Promise<void> {
  await startReturn();
  await runBack();
}
async function end(): Promise<void> {
  await settle(430);
  await endReturn();
}

const places = () => today().getAllByTestId('story-line', hidden);
/** The titles of the events whose line settles now. */
const settling = () =>
  today()
    .getAllByTestId('landing-card', hidden)
    .filter((around) => givenAnimation(around) !== null)
    .flatMap((around) => around.queryAll((node) => node.props.role === 'button'))
    .map((line) => String(line.props.accessibilityLabel).split(',')[0]);
/** Those whose outline would be seen over the lines beside them, which are opaque. */
const over = () =>
  places()
    .filter((place) => StyleSheet.flatten(place.props.style)?.zIndex === 1)
    .flatMap((place) => place.queryAll((node) => node.props.role === 'button'))
    .map((line) => String(line.props.accessibilityLabel).split(',')[0]);
const rings = () => today().queryAllByTestId('landing-ring', hidden);
const expectNothing = () => expect([settling(), rings()]).toEqual([[], []]);

beforeEach(() => {
  resetReducedMotion();
  resetTransition();
});

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

test('The line of the event read last settles', async () => {
  await showEdition({ general: stories(3) });
  expectNothing();
  await open('Actualité 1');
  await turnTo(3);
  expect(settling()).toEqual([]);
  focused();

  await closeInto();

  expect([settling(), rings().length, over()]).toEqual([['Actualité 3'], 1, ['Actualité 3']]);
  expect(focused()).toEqual([]);
  await end();
  await settle(1);
  expect(focused()).toEqual([expect.stringMatching(/^Actualité 3,/)]);
  await settle(movements.ring.duration);
  expectNothing();
  await settle(5_000);
  expectNothing();

  // Once for each return.
  await open('Actualité 3');
  await closeInto();
  expect(settling()).toEqual(['Actualité 3']);
  await end();
  await settle(1_000);
  expectNothing();
});

test('the one touched does too', async () => {
  await showEdition({ general: stories(3) });
  await open('Actualité 2');
  await startReturn();
  expect(closesInto()).toMatch(/^Actualité 2,/);
  await runBack();
  expect(settling()).toEqual(['Actualité 2']);
  await end();
  await settle(1_000);
  expectNothing();
});

test('a line that settles can be touched, and its card grows from it at rest', async () => {
  const app = await showEdition({ general: stories(3) });
  await open('Actualité 1');
  await turnTo(3);
  await closeInto();
  await end();
  expect(settling()).toEqual(['Actualité 3']);

  await press(story('Actualité 3'));

  expect(app.pathname()).toBe(`/editions/${DAY}/3`);
  expect(grownScreens()).toHaveLength(2);
  expectNothing();
  await settle();
  await endOpening();
  await closeInto();
  expect(settling()).toEqual(['Actualité 3']);
});

// React Native takes the native view of a line out and puts it back to change its place among the others:
// a long press or a swipe that has begun on it would be cut.
test('a line goes over those beside it under the cards alone, and stays there', async () => {
  await showEdition({ general: stories(9) });
  await press(story('Actualité 1'));
  await settle();
  // iOS grows the card from it.
  expect(over()).toEqual([]);
  await endOpening();
  expect(over()).toEqual(['Actualité 1']);
  await turnTo(3);
  expect(over()).toEqual(['Actualité 3']);

  await closeInto();
  expect([settling(), over()]).toEqual([['Actualité 3'], ['Actualité 3']]);
  await end();
  expect(over()).toEqual(['Actualité 3']);
  await settle(5_000);
  expectNothing();
  expect(over()).toEqual(['Actualité 3']);

  // One that is touched as another settles.
  await open('Actualité 3');
  await turnTo(2);
  await closeInto();
  await end();
  expect([settling(), over()]).toEqual([['Actualité 2'], ['Actualité 2']]);
  await press(story('Actualité 1'));
  await settle();
  expect(over()).toEqual(['Actualité 2']);
  await endOpening();
  expect(over()).toEqual(['Actualité 1']);

  // One that its section folded, drawn as its card is read.
  await turnTo(7);
  expect(over()).toEqual(['Actualité 7']);
  await turnTo(10);
  expect(over()).toEqual([]);
});

test('The cards closed on no event settle nothing', async () => {
  await showEdition({ general: stories(3) });
  const closed = async () => {
    // What was given in the cards.
    focused();
    await closeInto();
    expect([settling(), rings()]).toEqual([[], []]);
    await end();
    await settle(1);
    expect(settling()).toEqual([]);
    expect(focused().filter((label) => label.startsWith('Actualité'))).toEqual([]);
    await settle(1_000);
    expectNothing();
  };

  await open('Actualité 1');
  await turnTo(4);
  await closed();

  await open('Actualité 1');
  await turnTo(2);
  await press(top().getByRole('button', { name: /^Pas pour moi/ }));
  await settle();
  await closed();

  const before = grownScreens().length;
  await chooseInMenu('Actualité 1,', 'Ouvrir');
  await settle();
  await endOpening();
  await turnTo(2);
  await closed();
  expect(grownScreens()).toHaveLength(before);
});

test('nor do those closed with reduced motion', async () => {
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
  await showEdition({ general: stories(3) });
  await open('Actualité 1');
  await turnTo(2);
  await closeInto();
  await end();
  await settle(1);

  expectNothing();
});
