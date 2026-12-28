import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { symbolsOf } from './__fixtures__/state';
import { PlusButton } from './PlusButton';
import tokens from './theme/tokens.json';

const { light } = tokens.colors;
const plus = () => screen.getByRole('button', { name: 'Nouvelle catégorie' });
const disc = () => StyleSheet.flatten(screen.getByTestId('plus-disc').props.style);
const inkOf = () =>
  plus().queryAll((node) => /SymbolModule/.test(node.type))[0]?.props.tintColor as unknown;

describe('The plus beside a title', () => {
  test('it is a target of 44 points, read by what it does, its disc in ink', async () => {
    const onPress = jest.fn();
    await render(<PlusButton label="Nouvelle catégorie" onPress={onPress} />);

    expect(plus()).toBeEnabled();
    expect(plus()).toHaveStyle({ minWidth: 44, minHeight: 44 });
    expect(symbolsOf(plus())).toEqual(['plus']);
    expect(disc().backgroundColor).toBe(light.action);

    await fireEvent.press(plus());
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  test('disabled, it is greyed, said so, and does nothing', async () => {
    const onPress = jest.fn();
    await render(<PlusButton label="Nouvelle catégorie" disabled onPress={onPress} />);

    expect(plus()).toBeDisabled();
    expect(plus().props.accessibilityState).toEqual({ disabled: true });
    expect(plus()).toHaveStyle({ minWidth: 44, minHeight: 44 });
    expect(disc().backgroundColor).toBe(light.border);
    expect(inkOf()).toBe(light.textMuted);

    await fireEvent.press(plus());
    expect(onPress).not.toHaveBeenCalled();
  });
});
