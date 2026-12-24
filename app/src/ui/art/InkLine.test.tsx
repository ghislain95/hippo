import { render, screen } from '@testing-library/react-native';
import * as ReactNative from 'react-native';

import { themeFor } from '@/ui/theme/theme';

import manifest from '../../../art/manifest.json';

import { InkLine } from './InkLine';

const hidden = { includeHiddenElements: true };
const styleOf = (testID: string) =>
  ReactNative.StyleSheet.flatten(screen.getByTestId(testID, hidden).props.style);

beforeEach(() => {
  jest.spyOn(ReactNative, 'useColorScheme').mockReturnValue('light');
});

afterEach(() => jest.restoreAllMocks());

describe('An ink line ends a surface of colour', () => {
  test('The ink line follows the theme', async () => {
    for (const scheme of ['light', 'dark'] as const) {
      jest.spyOn(ReactNative, 'useColorScheme').mockReturnValue(scheme);
      const { colors } = themeFor(scheme);
      await render(<InkLine />);

      expect(styleOf('ink-line-stroke').tintColor).toBe(colors.text);
      expect(styleOf('ink-line-below').tintColor).toBe(colors.background);
      await screen.unmount();
    }
  });

  test('it is as wide as the surface, at its bottom, and hidden from VoiceOver', async () => {
    await render(<InkLine />);
    const { width, height } = manifest.images['art/ink-line-stroke.png'];

    expect(screen.queryByTestId('ink-line')).toBeNull();
    expect(styleOf('ink-line')).toMatchObject({ position: 'absolute', left: 0, right: 0 });
    expect(styleOf('ink-line').bottom).toBeLessThanOrEqual(0);
    expect(styleOf('ink-line').aspectRatio).toBeCloseTo(width / height, 2);
  });

  test('what is under it may be another surface than the page', async () => {
    await render(<InkLine below="surface" />);

    expect(styleOf('ink-line-below').tintColor).toBe(themeFor('light').colors.surface);
  });

  test('over a page that slides under it, only the surface is drawn, above the line', async () => {
    await render(<InkLine surface="#2F6F6D" />);

    expect(styleOf('ink-line-above').tintColor).toBe('#2F6F6D');
    expect(styleOf('ink-line-stroke').tintColor).toBe(themeFor('light').colors.text);
    expect(screen.queryByTestId('ink-line-below', hidden)).toBeNull();
  });
});
