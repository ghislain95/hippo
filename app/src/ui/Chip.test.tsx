import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ComponentProps } from 'react';

import { styleOf } from '@/testing/renderApp';
import tokens from '@/ui/theme/tokens.json';

import { Chip } from './Chip';

const { accent, border, surface } = tokens.colors.light;

/** The look of the pill, at rest then under the finger. */
async function looks(selected: boolean, over?: ComponentProps<typeof Chip>['over']) {
  await render(<Chip label="helm" selected={selected} over={over} onPress={() => undefined} />);
  const pill = () => {
    const { backgroundColor, opacity } = styleOf(screen.getByTestId('chip-pill'));
    return { backgroundColor, opacity };
  };
  const rest = pill();
  await fireEvent(screen.getByRole('button'), 'responderGrant', {
    nativeEvent: { pageX: 0, pageY: 0 },
    currentTarget: { measure: () => undefined },
    persist: () => undefined,
  });
  return { rest, pressed: pill() };
}

test('a chip shows that it is pressed, selected or not', async () => {
  expect(await looks(false)).toEqual({
    rest: { backgroundColor: surface, opacity: 1 },
    pressed: { backgroundColor: border, opacity: 1 },
  });
  expect(await looks(true)).toEqual({
    rest: { backgroundColor: accent, opacity: 1 },
    pressed: { backgroundColor: accent, opacity: 0.8 },
  });
});

test('over a surface of colour, a press shows in its two colours only', async () => {
  const over = { fill: '#96562A', on: '#FFFFFF' };

  expect(await looks(false, over)).toEqual({
    rest: { backgroundColor: 'transparent', opacity: 1 },
    pressed: { backgroundColor: 'transparent', opacity: 0.8 },
  });
  expect(await looks(true, over)).toEqual({
    rest: { backgroundColor: over.on, opacity: 1 },
    pressed: { backgroundColor: over.on, opacity: 0.8 },
  });
});

test('a disabled chip is muted and does nothing', async () => {
  const onPress = jest.fn();
  await render(<Chip label="Dans Tech" disabled onPress={onPress} />);

  await fireEvent.press(screen.getByRole('button'));

  expect(onPress).not.toHaveBeenCalled();
  expect(screen.getByRole('button')).toBeDisabled();
  expect(styleOf(screen.getByText('Dans Tech')).color).toBe(tokens.colors.light.textMuted);
});
