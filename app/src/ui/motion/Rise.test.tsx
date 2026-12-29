import { act, render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { AccessibilityInfo, Text } from 'react-native';

import { styleOf } from '@/testing/renderApp';
import { resetSettings, tellSetting } from '@/testing/settings';

import { Relay } from './Relay';
import { Rise } from './Rise';

const reduceMotion = (reduced: boolean) =>
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(reduced);

beforeEach(() => {
  jest.useFakeTimers();
  resetSettings();
});
afterEach(() => jest.useRealTimers());

const show = async (element: ReactElement) => {
  const shown = await render(element);
  await act(async () => undefined);
  return (next: ReactElement) => shown.rerender(next);
};

/** What leaves is hidden from VoiceOver, so from the queries too. */
const hidden = { includeHiddenElements: true };

/** From where to where it goes, in points, and how much it is seen on the way. */
function way(id: string) {
  const { animationName } = styleOf(screen.getByTestId(id, hidden));
  if (animationName === undefined) {
    return null;
  }
  type Step = { opacity?: number; transform: [{ translateY: number }] };
  const { from, to } = animationName as Record<'from' | 'to', Step>;
  return [from, to].map(({ opacity, transform }) => [transform[0].translateY, opacity]);
}

describe('What comes over the page rises into place', () => {
  test('by its place alone, and once', async () => {
    const draw = await show(
      <Rise testID="it" from={86}>
        <Text>Sommaire</Text>
      </Rise>,
    );
    expect(way('it')).toEqual([
      [86, undefined],
      [0, undefined],
    ]);
    const given = styleOf(screen.getByTestId('it')).animationName;

    await draw(
      <Rise testID="it" from={100}>
        <Text>Sommaire</Text>
      </Rise>,
    );
    // Another animation would play again.
    expect(styleOf(screen.getByTestId('it')).animationName).toBe(given);
  });

  test('at once with reduced motion', async () => {
    reduceMotion(true);
    await show(
      <Rise testID="it" from={86}>
        <Text>Sommaire</Text>
      </Rise>,
    );
    expect(way('it')).toBeNull();
  });
});

test('The bar does not rise again when reduced motion ends', async () => {
  await show(
    <Rise testID="it" from={86}>
      <Text>Sommaire</Text>
    </Rise>,
  );
  expect(way('it')).not.toBeNull();

  await act(async () => tellSetting('reduceMotionChanged', true));
  expect(way('it')).toBeNull();
  await act(async () => tellSetting('reduceMotionChanged', false));
  expect(way('it')).toBeNull();
});

describe('What takes the place of something else slides to it', () => {
  const at = (rank: number, name: string) => (
    <Relay rank={rank} text={name}>
      {(text) => <Text>{text}</Text>}
    </Relay>
  );

  test('the next one from below, the one before from above, and only one stays', async () => {
    const draw = await show(at(0, 'Contexte'));
    expect(way('relay-comes')).toBeNull();

    await draw(at(1, 'Pièges'));
    expect(screen.getByTestId('relay-comes')).toHaveTextContent('Pièges');
    expect(screen.getByTestId('relay-leaves', hidden)).toHaveTextContent('Contexte');
    expect(way('relay-comes')).toEqual([
      [12, 0],
      [0, 1],
    ]);
    expect(way('relay-leaves')).toEqual([
      [0, 1],
      [-12, 0],
    ]);

    await act(async () => jest.advanceTimersByTime(300));
    expect(screen.queryByText('Contexte', hidden)).toBeNull();

    await draw(at(0, 'Contexte'));
    expect(way('relay-comes')).toEqual([
      [-12, 0],
      [0, 1],
    ]);
    expect(way('relay-leaves')).toEqual([
      [0, 1],
      [12, 0],
    ]);
  });

  test('drawn again in its place, it does not move', async () => {
    const draw = await show(at(1, 'Pièges'));
    await draw(at(1, 'Pièges et erreurs'));

    expect(screen.getByText('Pièges et erreurs')).toBeVisible();
    expect(screen.queryByTestId('relay-leaves', hidden)).toBeNull();
    expect(way('relay-comes')).toBeNull();
  });

  test('at once with reduced motion', async () => {
    reduceMotion(true);
    const draw = await show(at(0, 'Contexte'));

    await draw(at(1, 'Pièges'));

    expect(screen.queryByText('Contexte', hidden)).toBeNull();
    expect(way('relay-comes')).toBeNull();
  });
});
