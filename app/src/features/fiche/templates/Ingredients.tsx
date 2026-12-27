import { Pressable, StyleSheet, View } from 'react-native';

import { scaleQuantity } from '@/features/recipe/quantity';
import { holdsNumber } from '@/features/recipe/reading';
import { CheckCircle } from '@/ui/CheckCircle';
import { Inked, InkedColumn } from '@/ui/motion/Inked';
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

/** The quantity of an ingredient as it is shown, empty without one, and whether it is recalculated. */
export function amountOf(
  { quantity }: Ingredient,
  factor: number,
): { text: string; scaled: boolean } {
  return scaleQuantity(isShown(quantity) ? quantity : '', factor);
}

/**
 * The ingredients of a recipe to tick (H2, H3, design D4): grouped as in the export, each run in
 * its box under its heading. A tick is shown, never written: it is not an edit of the fiche (RG-44).
 * Once multiplied, a quantity is recalculated or says that it is not (RG-108).
 */
export function Ingredients({ ingredients, factor, ticked, onToggle }: Props) {
  const theme = useTheme();
  return (
    <InkedColumn style={{ gap: theme.spacing.md }}>
      {ingredientRuns(ingredients).map((run, runIndex) => (
        <InkedColumn key={runIndex} style={{ gap: theme.spacing.sm }}>
          {run.heading === null ? null : <SectionTitle title={run.heading} minor />}
          <InkedColumn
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
              <Inked key={index}>
                <IngredientRow
                  ingredient={ingredient}
                  factor={factor}
                  checked={ticked.has(index)}
                  first={rowIndex === 0}
                  onPress={() => onToggle(index)}
                />
              </Inked>
            ))}
          </InkedColumn>
        </InkedColumn>
      ))}
    </InkedColumn>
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
  const { name, note } = ingredient;
  const { text: amount, scaled } = amountOf(ingredient, factor);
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
      <CheckCircle checked={checked} />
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
  text: {
    flex: 1,
  },
  struck: {
    textDecorationLine: 'line-through',
  },
});
