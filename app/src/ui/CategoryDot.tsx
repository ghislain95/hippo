import { StyleSheet, View } from 'react-native';

import { categoryColour } from './colour';
import { useTheme } from './theme/useTheme';

type Props = {
  colour: string;
};

/** The dot of a category: decorative, its path or name is always written beside it (design D7). */
export function CategoryDot({ colour }: Props) {
  const theme = useTheme();
  return (
    <View
      testID="category-dot"
      style={[
        styles.dot,
        {
          width: theme.sizes.dot,
          height: theme.sizes.dot,
          borderRadius: theme.radius.pill,
          borderColor: theme.colors.textMuted,
          backgroundColor: categoryColour(colour, theme.scheme, theme.colors.accent),
        },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  dot: {
    borderWidth: StyleSheet.hairlineWidth,
  },
});
