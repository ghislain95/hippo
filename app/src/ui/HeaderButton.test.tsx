import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Dimensions, View } from 'react-native';

import { HeaderButton } from './HeaderButton';
import { Icon } from './Icon';
import tokens from './theme/tokens.json';

const window = Dimensions.get('window');

async function setFontScale(fontScale: number) {
  await act(async () => Dimensions.set({ window: { ...window, fontScale } }));
}

afterEach(() => setFontScale(window.fontScale));

/** The sizes of the symbols drawn. */
function symbolSizes(): unknown[] {
  return (screen.root?.queryAll((node) => /SymbolModule/.test(node.type)) ?? []).map(
    (node) => node.props.size,
  );
}

describe('A button of a native header, which does not grow with the text size', () => {
  test('its icon keeps its size, unlike an icon beside a text', async () => {
    await setFontScale(3.571);
    await render(
      <View>
        <HeaderButton label="Réglages" icon="gearshape" onPress={() => undefined} />
        <Icon name="clock" />
      </View>,
    );

    expect(symbolSizes()).toEqual([tokens.textSizes.body, tokens.textSizes.caption * 3.571]);
  });

  test('its text keeps following the text size, shrunk only to fit the bar', async () => {
    await setFontScale(3.571);
    await render(<HeaderButton label="Effacer" onPress={() => undefined} />);

    const text = screen.getByText('Effacer');
    expect(text.props.allowFontScaling).not.toBe(false);
    expect(text.props.maxFontSizeMultiplier).toBeUndefined();
    expect(text.props.numberOfLines).toBe(1);
    expect(text.props.adjustsFontSizeToFit).toBe(true);
    expect(screen.getByRole('button', { name: 'Effacer' })).toHaveStyle({
      maxHeight: tokens.sizes.target,
    });
  });
});

describe('A button of a native header, disabled or back', () => {
  test('a disabled button says so, is muted and does nothing', async () => {
    const onPress = jest.fn();
    await render(<HeaderButton label="Créer" bold disabled onPress={onPress} />);

    const button = screen.getByRole('button', { name: 'Créer' });
    expect(button).toBeDisabled();
    expect(screen.getByText('Créer')).toHaveStyle({ color: tokens.colors.light.textMuted });
    await fireEvent.press(button);
    expect(onPress).not.toHaveBeenCalled();
  });

  test('a back button draws its chevron beside its text, named by its text', async () => {
    await render(<HeaderButton label="Modifier" back onPress={() => undefined} />);

    expect(screen.getByRole('button', { name: 'Modifier' })).toBeVisible();
    expect(screen.getByText('Modifier')).toBeVisible();
    expect(symbolSizes()).toEqual([tokens.textSizes.body]);
  });
});
