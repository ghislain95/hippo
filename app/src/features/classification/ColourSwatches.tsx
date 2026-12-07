import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/ui/Icon';
import { useTheme } from '@/ui/theme/useTheme';

import { OptionRow } from './OptionRow';
import { PALETTE } from './palette';

type Props = {
  /** The swatch chosen; null for the root's colour, or none. */
  value: string | null;
  onChange: (color: string | null) => void;
  /** A subcategory may take its root's colour (RG-59). */
  withRootColour: boolean;
};

/**
 * The eight swatches (explore design D12), each named for VoiceOver; a check mark, not the colour,
 * tells the one chosen. A colour stored outside the palette selects none.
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
        {PALETTE.map((swatch) => {
          const selected = value === swatch.hex;
          return (
            <Pressable
              key={swatch.hex}
              accessibilityRole="button"
              accessibilityLabel={swatch.name}
              accessibilityState={{ selected }}
              onPress={() => onChange(swatch.hex)}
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
                    backgroundColor: swatch.hex,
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
