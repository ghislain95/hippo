import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { useWindowDimensions } from 'react-native';

import type { ColorName, TextSize } from './theme/theme';
import { useTheme } from './theme/useTheme';

export type IconName = Extract<SymbolViewProps['name'], string>;

type Props = {
  name: IconName;
  /** The text it goes with: it grows with it (Dynamic Type). */
  size?: TextSize;
  color?: ColorName;
  /** In what does not grow with the text size: a native bar, a circle to check. */
  fixed?: boolean;
  /** A colour that is not a token: the theme's `onAccent`. */
  tintColor?: string;
  /** As thick as the text it is beside, when that is semibold. */
  weight?: 'semibold';
  /** What it tells; without it, the icon is decorative. */
  label?: string;
};

/** An SF Symbol: the only importer of expo-symbols (library design D11). */
export function Icon({
  name,
  size = 'caption',
  color = 'textMuted',
  fixed = false,
  tintColor,
  weight,
  label,
}: Props) {
  const theme = useTheme();
  const { fontScale } = useWindowDimensions();
  return (
    <SymbolView
      name={name}
      size={theme.textSizes[size] * (fixed ? 1 : fontScale)}
      tintColor={tintColor ?? theme.colors[color]}
      weight={weight}
      accessible={label !== undefined}
      accessibilityRole={label === undefined ? undefined : 'image'}
      accessibilityLabel={label}
      accessibilityElementsHidden={label === undefined}
      importantForAccessibility={label === undefined ? 'no-hide-descendants' : 'auto'}
    />
  );
}
