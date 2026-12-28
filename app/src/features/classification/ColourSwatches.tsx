import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { CATEGORY_PALETTE } from '@/ui/categoryPalette';
import { categoryColour } from '@/ui/colour';
import { Icon } from '@/ui/Icon';
import { useTheme } from '@/ui/theme/useTheme';

import { ChoiceGrid, useCellWidth } from './card/ChoiceGrid';
import { cardTexts } from './card/cardTexts';

type Props = {
  /** The swatch chosen; null for the colour of the one above, or none. */
  value: string | null;
  onChange: (color: string | null) => void;
  /** The one directly above, whose colour a subcategory may take (RG-59); null for a root. */
  parentName: string | null;
  /** Nothing is chosen while the card is being sent. */
  disabled: boolean;
};

const COLUMNS = 5;

/**
 * The nine swatches of the category palette (app-category-palette design D5), each named for
 * VoiceOver and drawn in the theme's shade, its stored colour the only one sent; a check mark and a
 * frame, not the colour, tell the one chosen. A colour stored outside the palette selects none.
 */
export const ColourSwatches = memo(function ColourSwatches({
  value,
  onChange,
  parentName,
  disabled,
}: Props) {
  const theme = useTheme();
  const width = useCellWidth(COLUMNS);
  return (
    <ChoiceGrid
      title={cardTexts.colour}
      parentName={parentName}
      follows={value === null}
      onFollow={() => onChange(null)}
      disabled={disabled}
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
            style={[
              styles.target,
              {
                width,
                height: theme.sizes.subshelf,
                padding: theme.spacing.xxs,
                borderRadius: theme.radius.control,
                borderColor: selected ? theme.colors.text : theme.colors.background,
              },
            ]}
          >
            <View
              testID="swatch"
              style={[
                styles.swatch,
                {
                  // Inside the frame, as round as it is.
                  borderRadius: theme.radius.control - theme.spacing.xs,
                  // A decorative category colour (conventions, « Couleurs de catégorie »).
                  backgroundColor: categoryColour(swatch.stored, theme.scheme, theme.colors.accent),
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
    </ChoiceGrid>
  );
});

const styles = StyleSheet.create({
  target: {
    borderWidth: 2,
  },
  swatch: {
    alignItems: 'center',
    flex: 1,
    justifyContent: 'center',
  },
  check: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
