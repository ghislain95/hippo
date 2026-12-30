// The moon of the scene of Aujourd'hui (sea-fantasies design D5), on the app's real routes.
import { act, isHiddenFromAccessibility } from 'expo-router/testing-library';

import { tearDown } from '@/features/offline/__fixtures__/harness';
import { inTab, renderApp, settle, styleOf } from '@/testing/renderApp';
import * as moonPhase from '@/ui/art/moonPhase';

import { lookOf } from './moments';

const hidden = { includeHiddenElements: true };
const drawn = (testID: string) => inTab('today').getByTestId(testID, hidden);
const showAt = (now: string) => renderApp({ content: {}, now });

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

test('The moon of a night is not always full', async () => {
  await showAt('2026-12-30T23:00:00+01:00');

  // Its left half, and nearly nothing over it.
  expect(styleOf(drawn('moon-half')).left).toBe(0);
  expect(styleOf(drawn('scene-sun-disc')).backgroundColor).toBe(lookOf('night', 'light').sun);
  const [{ scaleX }] = styleOf(drawn('moon-ellipse')).transform as [{ scaleX: number }];
  expect(scaleX).toBeLessThan(0.05);
  expect(isHiddenFromAccessibility(drawn('moon'))).toBe(true);
  // With its rings, as before.
  expect(inTab('today').getAllByTestId('scene-sun-ring', hidden)).toHaveLength(2);
});

test('it hides the stars behind it: it is drawn after them, and opaque', async () => {
  await showAt('2026-12-30T23:00:00+01:00');

  const order = inTab('today')
    .getAllByTestId(/^(scene-star|moon-disc)$/, hidden)
    .map(({ props }) => props.testID as string);
  expect(order.indexOf('moon-disc')).toBe(order.length - 1);
  expect(order.length).toBeGreaterThan(1);
  expect(styleOf(drawn('moon-disc')).backgroundColor).toMatch(/^#[0-9A-F]{6}$/);
});

test('the sun of the day stays a whole disc', async () => {
  await showAt('2026-12-30T13:00:00+01:00');

  expect(inTab('today').queryByTestId('moon', hidden)).toBeNull();
  expect(drawn('scene-sun-disc')).toBeOnTheScreen();
});

test('its phase is asked for once a minute, not at each drawing', async () => {
  const asked = jest.spyOn(moonPhase, 'moonAt');
  await showAt('2026-12-30T23:00:00+01:00');
  await settle();
  const times = () => new Set(asked.mock.calls.map(([now]) => now)).size;
  expect(asked.mock.calls).toHaveLength(times());

  await act(async () => jest.advanceTimersByTime(60_000));
  expect(asked.mock.calls).toHaveLength(times());
  expect(times()).toBeGreaterThan(1);
});
