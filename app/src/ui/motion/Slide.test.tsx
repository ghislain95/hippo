import { act, render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { AccessibilityInfo, Text } from 'react-native';

import { styleOf } from '@/testing/renderApp';

import { Dimmed } from './Dimmed';
import { Slide } from './Slide';

const reduceMotion = (reduced: boolean) =>
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(reduced);

beforeEach(() => reduceMotion(false));

/** What is drawn of an element once the setting of iOS is read: where it is, and how it gets there. */
async function drawn(element: ReactElement) {
  await render(element);
  await act(async () => undefined);
  const { opacity, transform, transitionProperty, transitionDuration } = styleOf(
    screen.getByTestId('it'),
  );
  await screen.unmount();
  return { opacity, transform, transitionProperty, transitionDuration };
}

const slid = (
  <Slide testID="it" down={70}>
    <Text>Tech</Text>
  </Slide>
);
const dimmed = (
  <Dimmed testID="it" dimmed>
    <Text>Tech</Text>
  </Dimmed>
);

test('what changes height slides there, and what fades back does it little by little', async () => {
  expect(await drawn(slid)).toMatchObject({
    transform: [{ translateY: 70 }],
    transitionProperty: 'transform',
    transitionDuration: 280,
  });
  expect(await drawn(dimmed)).toMatchObject({
    opacity: 0.5,
    transitionProperty: 'opacity',
    transitionDuration: 140,
  });
});

test('with reduced motion, both are there at once', async () => {
  reduceMotion(true);

  expect(await drawn(slid)).toEqual({ transform: [{ translateY: 70 }] });
  expect(await drawn(dimmed)).toEqual({ opacity: 0.5 });
});
