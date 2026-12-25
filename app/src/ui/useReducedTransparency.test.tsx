// The only source of reduced transparency in the app (glass-bars design D2). How a setting of iOS is
// followed is proven with `useReducedMotion`, which shares it.
import { act, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Text } from 'react-native';

import { useReducedTransparency } from './useReducedTransparency';

function Says() {
  return <Text>{useReducedTransparency() ? 'opaque' : 'transparent'}</Text>;
}

test('it is read once shown, then followed', async () => {
  let answer: (reduced: boolean) => void = () => undefined;
  jest
    .mocked(AccessibilityInfo.isReduceTransparencyEnabled)
    .mockReturnValue(new Promise((resolve) => (answer = resolve)));
  await render(<Says />);
  // Until iOS answers, as on most iPhones.
  expect(screen.getByText('transparent')).toBeOnTheScreen();

  await act(async () => answer(true));
  expect(screen.getByText('opaque')).toBeOnTheScreen();

  const [event, tell] = jest.mocked(AccessibilityInfo.addEventListener).mock.calls.at(-1)!;
  expect(event).toBe('reduceTransparencyChanged');
  await act(async () => (tell as unknown as (reduced: boolean) => void)(false));
  expect(screen.getByText('transparent')).toBeOnTheScreen();
});
