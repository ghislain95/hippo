import { useMemo } from 'react';
import { View } from 'react-native';

import { ingredientsOf } from '@/features/recipe/stepIngredients';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { portionsTexts, recalculatedLabel, stepModeTexts } from '../texts';
import type { Ingredient } from './ingredientRuns';
import { amountOf, WithMetric } from './Ingredients';
import { plainText } from './inlineText';

type Props = {
  step: string;
  ingredients: readonly Ingredient[];
  /** What their quantities are multiplied by; 1 as written. */
  factor: number;
};

/**
 * « Dans cette étape »: the ingredients a step names for certain, with their quantity as the list of
 * ingredients shows it (RG-150, fiche-step-by-step design D3); nothing without one. The fiche does not
 * say how much goes in each step: the words under the title say whose quantities these are.
 */
export function StepIngredients({ step, ingredients, factor }: Props) {
  const theme = useTheme();
  const named = useMemo(() => ingredientsOf(plainText(step), ingredients), [step, ingredients]);
  if (named.length === 0) {
    return null;
  }
  return (
    <View style={{ gap: theme.spacing.md }}>
      <View style={{ gap: theme.spacing.xxs }}>
        <ThemedText size="callout" weight="semibold">
          {stepModeTexts.inThisStep}
        </ThemedText>
        <ThemedText size="caption" color="textMuted">
          {stepModeTexts.wholeRecipe}
        </ThemedText>
      </View>
      {named.map((ingredient, index) => (
        <NamedIngredient key={index} ingredient={ingredient} factor={factor} />
      ))}
    </View>
  );
}

function NamedIngredient({ ingredient, factor }: { ingredient: Ingredient; factor: number }) {
  const theme = useTheme();
  const { text: amount, scaled } = amountOf(ingredient, factor);
  return (
    // One stop for VoiceOver, its equivalent included.
    <View accessible style={{ gap: theme.spacing.xxs }}>
      <WithMetric ingredient={ingredient} factor={factor} size="subheading">
        <ThemedText
          size="subheading"
          // VoiceOver does not tell the colour of a recalculated quantity.
          accessibilityLabel={
            scaled ? `${recalculatedLabel(amount)} ${ingredient.name}` : undefined
          }
        >
          <ThemedText size="subheading" weight="semibold" color={scaled ? 'accent' : 'text'}>
            {amount}
          </ThemedText>{' '}
          {ingredient.name}
        </ThemedText>
      </WithMetric>
      {factor === 1 || scaled ? null : (
        <ThemedText size="caption" color="textMuted">
          {portionsTexts.kept}
        </ThemedText>
      )}
    </View>
  );
}
