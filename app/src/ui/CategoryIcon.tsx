import { StyleSheet, View } from 'react-native';

import { symbolOf } from './categoryIcons';
import { categoryColour, tint } from './colour';
import { Icon } from './Icon';
import { useAccessibilityTextSize } from './textScale';
import { useTheme } from './theme/useTheme';

type Props = {
  /** A key of the contract, or one a newer server added: drawn as the folder. */
  icon: string;
  colour: string;
  /** How many categories are above it, in a list of categories; none beside an item's path. */
  depth?: number;
  /** The colour written on a surface filled with that of the category, which bears it: its tile. */
  on?: string;
};

/**
 * The icon of a category in its colour (RG-130, category-icons design D8). In a list, a root's is
 * in a tinted square and a subcategory's bare and smaller; on its tile it is bare, in the colour
 * written there; beside the path of an item it is bare, at the size of the path. Decorative: the name
 * of the category is always written beside it.
 */
export function CategoryIcon({ icon, colour, depth, on }: Props) {
  const theme = useTheme();
  // A square that follows the largest texts would leave names too little room.
  const large = useAccessibilityTextSize();
  const drawn = on ?? categoryColour(colour, theme.scheme, theme.colors.accent);
  const root = depth === 0;
  const size = depth === undefined || large ? 'caption' : root ? 'body' : 'callout';
  return (
    <View
      testID="category-icon"
      style={
        root && !large && on === undefined
          ? [
              styles.square,
              {
                padding: theme.spacing.xs,
                borderRadius: theme.radius.tile,
                backgroundColor: tint(drawn, theme.colors.surface),
              },
            ]
          : null
      }
    >
      <Icon name={symbolOf(icon)} size={size} tintColor={drawn} />
    </View>
  );
}

const styles = StyleSheet.create({
  square: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
