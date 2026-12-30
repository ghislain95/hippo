import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Dimensions, StyleSheet, View } from 'react-native';

import { holdPress, liftPress, wait } from '@/testing/press';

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

test('over a surface of colour, it keeps what is written there, disabled too', async () => {
  const written = { color: '#FFFFFF' };
  await render(
    <View>
      <HeaderButton label="Annuler" colour="#FFFFFF" onPress={() => undefined} />
      <HeaderButton label="Créer" colour="#FFFFFF" bold onPress={() => undefined} />
      <HeaderButton label="Enregistrer" colour="#FFFFFF" bold disabled onPress={() => undefined} />
    </View>,
  );

  expect(screen.getByText('Annuler')).toHaveStyle(written);
  expect(screen.getByText('Créer')).toHaveStyle({ ...written, fontWeight: '600' });
  // Told by its weight, not by a muted colour that would not be readable there.
  expect(screen.getByText('Enregistrer')).toHaveStyle({ ...written, fontWeight: '400' });
});

describe('A button of a native header, which does not grow with the text size', () => {
  test('its chevron keeps its size, unlike an icon beside a text', async () => {
    await setFontScale(3.571);
    await render(
      <View>
        <HeaderButton label="Modifier" back onPress={() => undefined} />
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

  test('two texts fit the bar beside its title: iOS folds none into a « … » that opens nothing', async () => {
    await setFontScale(3.571);
    await render(
      <View>
        <HeaderButton label="Annuler" onPress={() => undefined} />
        <HeaderButton label="Enregistrer" bold onPress={() => undefined} />
        <HeaderButton label="Nouvelle catégorie" back onPress={() => undefined} />
      </View>,
    );

    const widest = { maxWidth: window.width * 0.3 };
    expect(screen.getByRole('button', { name: 'Annuler' })).toHaveStyle(widest);
    expect(screen.getByRole('button', { name: 'Enregistrer' })).toHaveStyle(widest);
    expect(screen.getByRole('button', { name: 'Nouvelle catégorie' })).toHaveStyle({
      maxWidth: window.width * 0.45,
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

test('under a finger, what is written is paler, and never the button iOS puts on its glass', async () => {
  jest.useFakeTimers();
  await render(<HeaderButton label="Annuler" onPress={() => undefined} />);
  const button = () => screen.getByRole('button', { name: 'Annuler' });
  const written = () => screen.getByTestId('header-button-content');
  expect(written()).toHaveStyle({ opacity: 1 });

  await holdPress(button());
  expect(written()).toHaveStyle({ opacity: 0.6 });
  expect(StyleSheet.flatten(button().props.style).opacity).toBeUndefined();

  await liftPress(button());
  await wait(200);
  expect(written()).toHaveStyle({ opacity: 1 });
  jest.useRealTimers();
});
