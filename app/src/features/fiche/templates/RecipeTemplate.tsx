import { useCallback, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { components } from '@/api/schema.gen';
import { originalPortions, readServings } from '@/features/recipe/servings';
import { stepEdits } from '@/features/recipe/stepQuantities';
import { tint } from '@/ui/colour';
import { Icon } from '@/ui/Icon';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import {
  cookingTexts,
  minutesText,
  stepsPortionsText,
  templateTexts,
  type Portions,
} from '../texts';
import { CookingMode } from './CookingMode';
import { Facts, type Fact } from './Facts';
import { Ingredients } from './Ingredients';
import { NumberedList } from './NumberedList';
import { Part } from './Part';
import { PortionsControl } from './PortionsControl';
import { SectionTitle } from './SectionTitle';
import { TextList } from './TextList';

type Fiche = components['schemas']['FicheRecipe'];

/** What is ticked and chosen on one recipe: nothing of it is carried over to another. */
type Session = { recipe: string; ticked: ReadonlySet<number>; chosen: number };

const NONE: ReadonlySet<number> = new Set();

/**
 * A recipe (H2, H3): its portions to change (RG-108), the times as tiles, the ingredients to tick,
 * the steps numbered with « Pas à pas », the tips; a null time or an empty list without its label
 * (RG-42). The ticks and the portions live while the fiche is open, in memory only (design D4,
 * recipe-portions D5).
 */
export function RecipeTemplate({ fiche }: { fiche: Fiche }) {
  const theme = useTheme();
  const { ingredients, steps, servings: written } = fiche;
  const recipe = useMemo(() => JSON.stringify([ingredients, written]), [ingredients, written]);
  const servings = useMemo(() => readServings(written), [written]);
  const original = originalPortions(servings);
  const asWritten: Session = { recipe, ticked: NONE, chosen: original };
  const [session, setSession] = useState(asWritten);
  const [cooking, setCooking] = useState(false);
  if (session.recipe !== recipe) {
    // Another recipe (a reanalysis while open): it starts as written, and what was ticked and
    // chosen on the one before is gone, even if it comes back. Set while drawing, as React advises.
    setSession(asWritten);
  }
  const { ticked, chosen } = session.recipe === recipe ? session : asWritten;

  const toggle = useCallback(
    (index: number) =>
      setSession((current) => {
        const next = new Set(current.ticked);
        if (next.has(index)) {
          next.delete(index);
        } else {
          next.add(index);
        }
        return { ...current, ticked: next };
      }),
    [],
  );
  const choose = useCallback(
    (next: number) => setSession((current) => ({ ...current, chosen: next })),
    [],
  );

  const portions: Portions = { written, servings, chosen };
  const factor = chosen / original;
  const editsOf = useCallback(
    (step: string) =>
      stepEdits(
        step,
        ingredients.map(({ name }) => name),
        factor,
      ),
    [ingredients, factor],
  );

  const facts: Fact[] = [];
  if (fiche.prep_minutes !== null) {
    facts.push({ label: templateTexts.prepTime, value: minutesText(fiche.prep_minutes) });
  }
  if (fiche.cook_minutes !== null) {
    facts.push({ label: templateTexts.cookTime, value: minutesText(fiche.cook_minutes) });
  }

  return (
    <View style={{ gap: theme.spacing.xl }}>
      <PortionsControl portions={portions} onChange={choose} />
      <Facts facts={facts} layout="tiles" />
      {ingredients.length === 0 ? null : (
        <Part title={templateTexts.ingredients}>
          <Ingredients
            ingredients={ingredients}
            factor={factor}
            ticked={ticked}
            onToggle={toggle}
          />
        </Part>
      )}
      {steps.length === 0 ? null : (
        <View style={{ gap: theme.spacing.sm }}>
          <View style={[styles.stepsHeader, { gap: theme.spacing.sm }]}>
            <SectionTitle title={templateTexts.steps} />
            <CookingButton onPress={() => setCooking(true)} />
          </View>
          {factor === 1 ? null : (
            <ThemedText size="caption" color="textMuted">
              {stepsPortionsText(portions)}
            </ThemedText>
          )}
          <NumberedList items={steps} editsOf={editsOf} />
        </View>
      )}
      {fiche.tips.length === 0 ? null : (
        <Part title={templateTexts.tips}>
          <TextList items={fiche.tips} />
        </Part>
      )}
      {steps.length === 0 ? null : (
        <CookingMode
          visible={cooking}
          ingredients={ingredients}
          steps={steps}
          portions={portions}
          onPortions={choose}
          factor={factor}
          editsOf={editsOf}
          ticked={ticked}
          onToggle={toggle}
          onClose={() => setCooking(false)}
        />
      )}
    </View>
  );
}

/** « Pas à pas », beside « Étapes »: a pill, its touch area 44 points high. */
function CookingButton({ onPress }: { onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={cookingTexts.openLabel}
      onPress={onPress}
      style={[styles.cookingButton, { minHeight: theme.sizes.target }]}
    >
      {({ pressed }) => (
        <View
          style={[
            styles.pill,
            {
              gap: theme.spacing.xs,
              paddingVertical: theme.spacing.xs,
              paddingHorizontal: theme.spacing.md,
              borderRadius: theme.radius.pill,
              backgroundColor: pressed
                ? theme.colors.border
                : tint(theme.colors.accent, theme.colors.surface),
            },
          ]}
        >
          <Icon name="play.fill" size="caption" color="accent" />
          <ThemedText size="callout" weight="semibold" color="accent">
            {cookingTexts.open}
          </ThemedText>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  stepsHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cookingButton: {
    justifyContent: 'center',
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
  },
});
