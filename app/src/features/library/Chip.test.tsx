import { fireEvent, render, screen } from '@testing-library/react-native';

import { styleOf } from '@/testing/renderApp';
import tokens from '@/ui/theme/tokens.json';

import { Chip } from './Chip';

const { accent, border, surface } = tokens.colors.light;

/** The look of the pill, at rest then under the finger. */
async function looks(selected: boolean) {
  await render(<Chip label="helm" selected={selected} onPress={() => undefined} />);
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
