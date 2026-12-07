import { useCallback, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { components } from '@/api/schema.gen';
import { tint } from '@/ui/colour';
import { Icon } from '@/ui/Icon';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { cookingTexts, minutesText, templateTexts } from '../texts';
import { CookingMode } from './CookingMode';
import { Facts, type Fact } from './Facts';
import { Ingredients } from './Ingredients';
import { NumberedList } from './NumberedList';
import { Part } from './Part';
import { SectionTitle } from './SectionTitle';
import { TextList } from './TextList';

type Fiche = components['schemas']['FicheRecipe'];

/** The ticks of one list of ingredients: those of another list are not carried over. */
type Ticks = { list: string; ticked: ReadonlySet<number> };

const NONE: ReadonlySet<number> = new Set();

/**
 * A recipe (H2, H3): servings and times as tiles, the ingredients to tick, the steps numbered with
 * « Pas à pas », the tips; a null value or an empty list without its label (RG-42). The ticks live
 * while the fiche is open, in memory only (design D4).
 */
export function RecipeTemplate({ fiche }: { fiche: Fiche }) {
  const theme = useTheme();
  const list = useMemo(() => JSON.stringify(fiche.ingredients), [fiche.ingredients]);
  const [ticks, setTicks] = useState<Ticks>({ list, ticked: NONE });
  const [cooking, setCooking] = useState(false);
  if (ticks.list !== list) {
    // Another list (a reanalysis while open): its ticks start empty, and those of the list before
    // are gone, even if that list comes back. Set while drawing, as React advises.
    setTicks({ list, ticked: NONE });
  }
  const ticked = ticks.list === list ? ticks.ticked : NONE;

  const toggle = useCallback(
    (index: number) =>
      setTicks((current) => {
        const next = new Set(current.list === list ? current.ticked : NONE);
        if (next.has(index)) {
          next.delete(index);
        } else {
          next.add(index);
        }
        return { list, ticked: next };
      }),
    [list],
  );

  const facts: Fact[] = [];
  if (fiche.servings !== null) {
    facts.push({ label: templateTexts.servings, value: fiche.servings });
  }
  if (fiche.prep_minutes !== null) {
    facts.push({ label: templateTexts.prepTime, value: minutesText(fiche.prep_minutes) });
  }
  if (fiche.cook_minutes !== null) {
    facts.push({ label: templateTexts.cookTime, value: minutesText(fiche.cook_minutes) });
  }

  return (
    <View style={{ gap: theme.spacing.xl }}>
      <Facts facts={facts} layout="tiles" />
      {fiche.ingredients.length === 0 ? null : (
        <Part title={templateTexts.ingredients}>
          <Ingredients ingredients={fiche.ingredients} ticked={ticked} onToggle={toggle} />
        </Part>
      )}
      {fiche.steps.length === 0 ? null : (
        <View style={{ gap: theme.spacing.sm }}>
          <View style={[styles.stepsHeader, { gap: theme.spacing.sm }]}>
            <SectionTitle title={templateTexts.steps} />
            <CookingButton onPress={() => setCooking(true)} />
          </View>
          <NumberedList items={fiche.steps} />
        </View>
      )}
      {fiche.tips.length === 0 ? null : (
        <Part title={templateTexts.tips}>
          <TextList items={fiche.tips} />
        </Part>
      )}
      {fiche.steps.length === 0 ? null : (
        <CookingMode
          visible={cooking}
          ingredients={fiche.ingredients}
          steps={fiche.steps}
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
