// A text that takes its ink from its first line to its last (living-fiche design D5), on the real engine
// of Reanimated. jest plays no CSS animation: what is checked is the movement the engine is given.
import { act, render, screen } from '@testing-library/react-native';
import { StyleSheet, Text, View } from 'react-native';

import { givenAnimation } from '@/testing/motion';
import { resetSettings, tellSetting } from '@/testing/settings';
import tokens from '@/ui/theme/tokens.json';

import { EntranceScope } from './EntranceScope';
import { InkFall } from './InkFall';

jest.unmock('react-native-reanimated');

const hidden = { includeHiddenElements: true };
const veil = () => screen.queryByTestId('ink-veil', hidden);
const essential = (plays: boolean) => (
  <EntranceScope plays={plays} entrance="firstReading">
    <View>
      <Text>Trente grammes de sel par litre.</Text>
      <InkFall />
    </View>
  </EntranceScope>
);

beforeEach(resetSettings);

test('a veil of the colour of the page goes down off the text, and rests under it', async () => {
  await render(essential(true));

  const style = StyleSheet.flatten(veil()!.props.style);
  const page = tokens.colors.light.background;
  expect(style.backgroundImage).toBe(`linear-gradient(to bottom, ${page}00, ${page} 48px)`);
  // The text shows through it, as a paragraph does before its ink.
  expect(style.opacity).toBeCloseTo(0.84);
  expect(style.transform).toEqual([{ translateY: '100%' }]);
  expect(StyleSheet.flatten(screen.getByTestId('ink-fall', hidden).props.style).overflow).toBe(
    'hidden',
  );
  expect(givenAnimation(veil()!)).toMatchObject({
    animationName: {
      from: { transform: [{ translateY: '0%' }] },
      to: { transform: [{ translateY: '100%' }] },
    },
    animationDuration: 620,
    animationDelay: 60,
    animationFillMode: 'backwards',
  });
  // Neither read nor touched.
  expect(screen.queryByTestId('ink-fall')).toBeNull();
  expect(screen.getByTestId('ink-fall', hidden).props.pointerEvents).toBe('none');
  expect(screen.getByText('Trente grammes de sel par litre.')).toBeOnTheScreen();
});

test('it waits as long as what it is on', async () => {
  await render(
    <EntranceScope plays entrance="firstReading" wait={200}>
      <InkFall />
    </EntranceScope>,
  );

  expect(givenAnimation(veil()!)).toMatchObject({ animationDelay: 260 });
});

test('there is none where nothing enters, nor with reduced motion', async () => {
  const { unmount } = await render(essential(false));
  expect(veil()).toBeNull();
  await unmount();

  // Known by the time a fiche opens: another screen reads the setting since the app started.
  const { rerender } = await render(<InkFall />);
  await act(async () => tellSetting('reduceMotionChanged', true));
  await rerender(essential(true));
  expect(veil()).toBeNull();
});
