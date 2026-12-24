import { Pressable, StyleSheet, View } from 'react-native';

import { CATEGORY_PALETTE } from '@/ui/categoryPalette';
import { categoryColour } from '@/ui/colour';
import { Icon } from '@/ui/Icon';
import { useTheme } from '@/ui/theme/useTheme';

import { OptionRow } from './OptionRow';

type Props = {
  /** The swatch chosen; null for the colour of those above, or none. */
  value: string | null;
  onChange: (color: string | null) => void;
  /** A subcategory may take the colour of the nearest category above with one (RG-59). */
  withParentColour: boolean;
  /** Nothing is chosen while the sheet is being sent. */
  disabled?: boolean;
};

/**
 * The nine swatches of the category palette (app-category-palette design D5), each named for
 * VoiceOver and drawn in the theme's shade, its stored colour the only one sent; a check mark, not
 * the colour, tells the one chosen. A colour stored outside the palette selects none.
 */
export function ColourSwatches({ value, onChange, withParentColour, disabled = false }: Props) {
  const theme = useTheme();
  return (
    <>
      {withParentColour ? (
        <OptionRow
          label="Couleur de la catégorie parente"
          selected={value === null}
          first
          disabled={disabled}
          onPress={() => onChange(null)}
        />
      ) : null}
      <View
        style={[
          styles.swatches,
          {
            gap: theme.spacing.xs,
            padding: theme.spacing.sm,
            borderTopWidth: withParentColour ? StyleSheet.hairlineWidth : 0,
            borderTopColor: theme.colors.border,
          },
        ]}
      >
        {CATEGORY_PALETTE.map((swatch) => {
          const selected = value?.toUpperCase() === swatch.stored;
          return (
            <Pressable
              key={swatch.stored}
              accessibilityRole="button"
              accessibilityLabel={swatch.name}
              accessibilityState={{ selected, disabled }}
              disabled={disabled}
              onPress={() => onChange(swatch.stored)}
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
                      swatch.stored,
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
