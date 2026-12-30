// How a previous morning is drawn, opens and closes (edition-screen, bare-screens design D6), on the app's
// real routes and a real copy. jest plays no CSS animation: the one of the sun is read in its style, where
// the mock of Reanimated leaves it. What the dawns say: `EditionBlock.test.tsx`; their colours: `dawnLook.test.ts`.
import { AccessibilityInfo } from 'react-native';
import type { CSSAnimationProperties } from 'react-native-reanimated';
import { screen } from 'expo-router/testing-library';

import { anEdition } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { resetReducedMotion } from '@/testing/motion';
import { closesInto, grownScreens, press, settle, styleOf, within } from '@/testing/renderApp';
import { levelOf } from '@/testing/relief';
import { movements } from '@/ui/motion/movements';

import { DAY, setFontScale, showEdition, stories, today, top } from './__fixtures__/edition';

// jest takes the files of expo-router that are not for iOS, where a screen never grows: those that say
// from where it closes are the real ones here (as in `features/navigation/growing.test.tsx`).
jest.mock('expo-router/build/link/zoom/usePreventZoomTransitionDismissal', () =>
  jest.requireActual<object>('expo-router/build/link/zoom/usePreventZoomTransitionDismissal.ios'),
);
jest.mock('expo-router/build/link/zoom/zoom-transition-context-providers', () =>
  jest.requireActual<object>('expo-router/build/link/zoom/zoom-transition-context-providers.ios'),
);
jest.mock('expo-router/build/link/zoom/ZoomTransitionEnabler', () =>
  jest.requireActual<object>('expo-router/build/link/zoom/ZoomTransitionEnabler.ios'),
);
jest.mock('expo-router/build/link/preview/native', () => {
  const { createElement: h } = jest.requireActual<typeof import('react')>('react');
  return {
    ...jest.requireActual<object>('expo-router/build/link/preview/native'),
    LinkZoomTransitionEnabler: (asked: object) => h('GrownScreen', asked),
  };
});

const hidden = { includeHiddenElements: true };
const LONG =
  'Le vieux pont de Lorme ferme deux ans pour des travaux que la ville repousse depuis 2019';

const dawns = () => top().getAllByTestId('past-morning');
const suns = () => top().getAllByTestId('dawn-sun', hidden);

const showDawns = () =>
  showEdition(
    [
      anEdition(DAY),
      anEdition('2026-12-15', { general: [...stories(1, LONG), ...stories(5)] }),
      anEdition('2026-12-14', { read_at: '2026-12-14T06:00:00Z' }),
    ],
    { initialUrl: '/editions' },
  );

beforeEach(async () => {
  resetReducedMotion();
  await setFontScale(1);
});

afterEach(async () => {
  jest.restoreAllMocks();
  await setFontScale(1);
  await tearDown();
});

test('the sun rises 70 points as its card comes in, each card after the one before', async () => {
  await showDawns();

  const rises = suns().map((sun) => styleOf(sun) as CSSAnimationProperties);
  expect(rises.map(({ animationName }) => animationName)).toEqual(
    Array(2).fill({
      from: { transform: [{ translateY: 70 }] },
      to: { transform: [{ translateY: 0 }] },
    }),
  );
  expect(rises[0]!.animationDuration).toBe(movements.sunrise.duration);
  expect(rises.map(({ animationDelay }) => animationDelay)).toEqual([0, 40]);
});

test('with reduced motion the sun is at its place, and the edition opens by a push', async () => {
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
  const app = await showEdition([anEdition(DAY), anEdition('2026-12-15')]);
  await press(today().getByRole('button', { name: 'Matins précédents' }));

  expect(suns()).toHaveLength(1);
  expect(styleOf(suns()[0]!)).not.toHaveProperty('animationName');

  await press(dawns()[0]!);
  expect(app.pathname()).toBe('/editions/2026-12-15');
  expect(grownScreens()).toEqual([]);
});

test('the edition grows from its dawn, and a finger closes it from the left edge only', async () => {
  const app = await showDawns();
  const label = String(dawns()[0]!.props.accessibilityLabel);

  await press(dawns()[0]!);
  await settle();

  expect(app.pathname()).toBe('/editions/2026-12-15');
  expect(grownScreens()).toEqual(['/editions/2026-12-15']);
  expect(closesInto()).toBe(label);
  // Its lines swipe to the right too, where iOS would take the finger to close it.
  const grown = screen.root!.queryAll(({ type }) => type === 'GrownScreen');
  expect(grown.map(({ props }) => props.dismissalBoundsRect as unknown)).toEqual([{ maxX: 32 }]);
});

test('a dawn is a card, on a ground of the colour of its water', async () => {
  await showDawns();

  expect(dawns().map((dawn) => levelOf(dawn))).toEqual(['card', 'card']);
  // iOS goes on with it under the card while its edition goes back into it.
  expect(dawns().map((dawn) => styleOf(dawn).backgroundColor)).toEqual(['#2F6F6D', '#53737A']);
});

test('a long title has two lines, and all of them at the accessibility text sizes', async () => {
  await showDawns();
  const title = () => within(dawns()[0]!).getByText(/^Le vieux pont/);
  expect(title().props.numberOfLines).toBe(2);

  await setFontScale(3.1);

  expect(title().props.numberOfLines).toBeUndefined();
  // The card grows with its text.
  expect(styleOf(dawns()[0]!).height).toBeUndefined();
});
