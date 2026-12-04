import { act, render, screen } from '@testing-library/react-native';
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
