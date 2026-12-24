import type { ComponentProps } from 'react';
import { StyleSheet, useWindowDimensions } from 'react-native';

import type { TitleSize } from './theme/theme';
import { useTheme } from './theme/useTheme';
import { ThemedText } from './ThemedText';

type Props = Omit<ComponentProps<typeof ThemedText>, 'size' | 'weight' | 'mono'> & {
  /** `large` is the native bar's alone (`ui/largeTitle`). */
  size: Exclude<TitleSize, 'large'>;
};

/** The height of a line, in sizes of the font: its own, 1.3, would hold two lines too far apart. */
const LINE = 1.15;

/** What an accent on a capital needs above the first line, so shortened, in sizes of the font. */
const ACCENT_ROOM = 0.11;

/**
 * A title of the app, in the title font (art-direction design D5): of a screen, a fiche, a section,
 * an event of the edition or a message, and the name of a category on its tile. The title of an item
 * on a card or a row is a text, but on a large cover (today-scene design D7). Bold, which iOS gives
 * in its own font if this one is missing; the font has one weight and is not thickened.
 */
export function Title({ size, style, ...props }: Props) {
  const theme = useTheme();
  const { fontScale } = useWindowDimensions();
  const fontSize = theme.titleSizes[size];
  // iOS draws in the padding too; the margin takes it back, so that the title keeps its place. Both
  // follow the text size here, as iOS makes the font and the line do.
  const room = ACCENT_ROOM * fontSize * fontScale;
  return (
    <ThemedText
      {...props}
      weight="bold"
      style={StyleSheet.compose(
        {
          fontFamily: theme.fonts.title,
          fontSize,
          lineHeight: LINE * fontSize,
          marginTop: -room,
          paddingTop: room,
        },
        style,
      )}
    />
  );
}
