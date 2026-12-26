// Whether VoiceOver runs (living-review design D8). How a setting of iOS is followed is proven with
// `useReducedMotion`, which shares it.
import { act, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Text } from 'react-native';

import { useScreenReader } from './useScreenReader';

function Says() {
  return <Text>{useScreenReader() ? 'read' : 'seen'}</Text>;
}

test('it is read once shown, then followed', async () => {
  let answer: (runs: boolean) => void = () => undefined;
  jest
    .mocked(AccessibilityInfo.isScreenReaderEnabled)
    .mockReturnValue(new Promise((resolve) => (answer = resolve)));
  await render(<Says />);
  // Until iOS answers, as on most iPhones.
  expect(screen.getByText('seen')).toBeOnTheScreen();

  await act(async () => answer(true));
  expect(screen.getByText('read')).toBeOnTheScreen();

  const [event, tell] = jest.mocked(AccessibilityInfo.addEventListener).mock.calls.at(-1)!;
  expect(event).toBe('screenReaderChanged');
  await act(async () => (tell as unknown as (runs: boolean) => void)(false));
  expect(screen.getByText('seen')).toBeOnTheScreen();
});
