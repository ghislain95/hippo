import { Pressable, StyleSheet, View } from 'react-native';

import { CATEGORY_PALETTE } from '@/ui/categoryPalette';
import { categoryColour } from '@/ui/colour';
import { Icon } from '@/ui/Icon';
import { useTheme } from '@/ui/theme/useTheme';

import { OptionRow } from './OptionRow';

type Props = {
  /** The swatch chosen; null for the root's colour, or none. */
  value: string | null;
  onChange: (color: string | null) => void;
  /** A subcategory may take its root's colour (RG-59). */
  withRootColour: boolean;
};

/**
 * The nine swatches of the category palette (app-category-palette design D5), each named for
 * VoiceOver and drawn in the theme's shade, its light colour the only one sent; a check mark, not
 * the colour, tells the one chosen. A colour stored outside the palette selects none.
 */
export function ColourSwatches({ value, onChange, withRootColour }: Props) {
  const theme = useTheme();
  return (
    <>
      {withRootColour ? (
        <OptionRow
          label="Couleur de la catégorie racine"
          selected={value === null}
          first
          onPress={() => onChange(null)}
        />
      ) : null}
      <View
        style={[
          styles.swatches,
          {
            gap: theme.spacing.xs,
            padding: theme.spacing.sm,
            borderTopWidth: withRootColour ? StyleSheet.hairlineWidth : 0,
            borderTopColor: theme.colors.border,
          },
        ]}
      >
        {CATEGORY_PALETTE.map((swatch) => {
          const selected = value?.toUpperCase() === swatch.light;
          return (
            <Pressable
              key={swatch.light}
              accessibilityRole="button"
              accessibilityLabel={swatch.name}
              accessibilityState={{ selected }}
              onPress={() => onChange(swatch.light)}
              style={[styles.target, { width: theme.sizes.target, height: theme.sizes.target }]}
            >
              <View
                testID="swatch"
                style={[
                  styles.swatch,
                  {
                    width: theme.sizes.swatch,
                    height: theme.sizes.swatch,
                    borderRadius: theme.radius.pill,
                    borderColor: theme.colors.textMuted,
                    // A decorative category colour (conventions, « Couleurs de catégorie »).
                    backgroundColor: categoryColour(
                      swatch.light,
                      theme.scheme,
                      theme.colors.accent,
                    ),
                  },
                ]}
              >
                {selected ? (
                  <View
                    testID="swatch-check"
                    style={[
                      styles.check,
                      {
                        width: theme.sizes.swatchCheck,
                        height: theme.sizes.swatchCheck,
                        borderRadius: theme.radius.pill,
                        backgroundColor: theme.colors.surface,
                      },
                    ]}
                  >
                    <Icon name="checkmark" size="caption" color="text" fixed />
                  </View>
                ) : null}
              </View>
            </Pressable>
          );
        })}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  swatches: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  target: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatch: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
  check: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
