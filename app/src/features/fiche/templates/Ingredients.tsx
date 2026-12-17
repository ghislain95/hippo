import { Pressable, StyleSheet, View } from 'react-native';

import { scaleQuantity } from '@/features/recipe/quantity';
import { holdsNumber } from '@/features/recipe/reading';
import { Icon } from '@/ui/Icon';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { isShown, portionsTexts } from '../texts';
import { ingredientRuns, type Ingredient } from './ingredientRuns';
import { SectionTitle } from './SectionTitle';

type Props = {
  ingredients: readonly Ingredient[];
  /** What their quantities are multiplied by; 1 as written. */
  factor: number;
  /** The indexes of the ticked ingredients. */
  ticked: ReadonlySet<number>;
  onToggle: (index: number) => void;
};

/**
 * The ingredients of a recipe to tick (H2, H3, design D4): grouped as in the export, each run in
 * its box under its heading. A tick is shown, never written: it is not an edit of the fiche (RG-44).
 * Once multiplied, a quantity is recalculated or says that it is not (RG-108).
 */
export function Ingredients({ ingredients, factor, ticked, onToggle }: Props) {
  const theme = useTheme();
  return (
    <View style={{ gap: theme.spacing.md }}>
      {ingredientRuns(ingredients).map((run, runIndex) => (
        <View key={runIndex} style={{ gap: theme.spacing.sm }}>
          {run.heading === null ? null : <SectionTitle title={run.heading} minor />}
          <View
            style={[
              styles.box,
              {
                paddingHorizontal: theme.spacing.lg,
                borderRadius: theme.radius.card,
                borderColor: theme.colors.border,
                backgroundColor: theme.colors.surface,
              },
            ]}
          >
            {run.items.map(({ index, ingredient }, rowIndex) => (
              <IngredientRow
                key={index}
                ingredient={ingredient}
                factor={factor}
                checked={ticked.has(index)}
                first={rowIndex === 0}
                onPress={() => onToggle(index)}
              />
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

type RowProps = {
  ingredient: Ingredient;
  factor: number;
  checked: boolean;
  first: boolean;
  onPress: () => void;
};

/** One ingredient, ticked or not by a touch anywhere on its row. */
function IngredientRow({ ingredient, factor, checked, first, onPress }: RowProps) {
  const theme = useTheme();
  const { quantity, name, note } = ingredient;
  const { text: amount, scaled } = scaleQuantity(isShown(quantity) ? quantity : '', factor);
  const captions: string[] = [];
  if (factor !== 1 && !scaled) {
    captions.push(amount === '' ? portionsTexts.missing : portionsTexts.kept);
  }
  if (factor !== 1 && isShown(note) && holdsNumber(note)) {
    captions.push(portionsTexts.note);
  }
  const struck = checked ? styles.struck : null;
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      onPress={onPress}
      style={[
        styles.row,
        {
          gap: theme.spacing.md,
          minHeight: theme.sizes.target,
          paddingVertical: theme.spacing.md,
          borderTopWidth: first ? 0 : StyleSheet.hairlineWidth,
          borderColor: theme.colors.border,
        },
      ]}
    >
      <View
        style={[
          styles.check,
          {
            // The size of a step's circled number (`StepNumber`): one circle size per fiche.
            width: theme.sizes.swatch,
            height: theme.sizes.swatch,
            borderRadius: theme.radius.pill,
            borderColor: checked ? theme.colors.accent : theme.colors.textMuted,
            backgroundColor: checked ? theme.colors.accent : 'transparent',
          },
        ]}
      >
        {checked ? <Icon name="checkmark" size="callout" tintColor={theme.onAccent} /> : null}
      </View>
      <View style={[styles.text, { gap: theme.spacing.xxs }]}>
        <ThemedText color={checked ? 'textMuted' : 'text'} style={struck}>
          {amount === '' ? null : (
            <ThemedText
              weight="semibold"
              color={checked ? 'textMuted' : scaled ? 'accent' : 'text'}
              style={struck}
            >
              {amount}
            </ThemedText>
          )}
          {amount === '' ? null : ' '}
          {name}
          {isShown(note) ? ' ' : null}
          {isShown(note) ? (
            <ThemedText color="textMuted" style={struck}>
              ({note})
            </ThemedText>
          ) : null}
        </ThemedText>
        {captions.map((caption) => (
          <ThemedText key={caption} size="caption" color="textMuted">
            {caption}
          </ThemedText>
        ))}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: {
    borderWidth: StyleSheet.hairlineWidth,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  check: {
    alignItems: 'center',
    justifyContent: 'center',
    // As `StepNumber`'s ring: the theme has no token for a line's width.
    borderWidth: 1.5,
  },
  text: {
    flex: 1,
  },
  struck: {
    textDecorationLine: 'line-through',
  },
});
