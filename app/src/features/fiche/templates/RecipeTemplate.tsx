import type { Href } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';

import type { components } from '@/api/schema.gen';
import { useShoppingList } from '@/features/offline/useShoppingList';
import { keptPortions, originalPortions, readServings } from '@/features/recipe/servings';
import { stepEdits } from '@/features/recipe/stepQuantities';
import { listedRecipe } from '@/features/shopping/recipe';
import { RecipeShopping } from '@/features/shopping/RecipeShopping';
import { recipeSheetHref } from '@/features/shopping/RecipeSheet';
import { onSavedPortions } from '@/features/shopping/savedPortions';
import { Button } from '@/ui/Button';
import { Entrance } from '@/ui/motion/Entrance';
import { Inked } from '@/ui/motion/Inked';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { Anchor } from '../Anchor';
import {
  minutesText,
  stepModeTexts,
  stepsPortionsText,
  templateTexts,
  type Portions,
} from '../texts';
import { Facts, type Fact } from './Facts';
import { Ingredients } from './Ingredients';
import { NumberedList } from './NumberedList';
import { Part } from './Part';
import { PortionsControl } from './PortionsControl';
import { StepMode } from './StepMode';
import { recipePages } from './stepPages';
import { StepsHeader } from './StepsHeader';
import { TextList } from './TextList';
import { useStepMode } from './useStepMode';

type Fiche = components['schemas']['FicheRecipe'];

/** What a recipe needs of the item it is the fiche of, to be put in the shopping list (RG-109). */
export type RecipeContext = {
  itemId: string;
  /** Opens a sheet of the fiche, which is not left. */
  onOpenSheet: (href: Href) => void;
};

/**
 * What is ticked and chosen on one recipe: nothing of it is carried over to another. `chosen` is null
 * until the shopping list is read, which may hold the recipe at other portions than its own.
 */
type Session = { recipe: string; ticked: ReadonlySet<number>; chosen: number | null };

const NONE: ReadonlySet<number> = new Set();

/**
 * A recipe (H2, H3): its portions to change (RG-108), the times as tiles, « Pas à pas », the
 * ingredients to tick, the steps numbered with « Pas à pas » again, the tips; a null time or an empty
 * list without its label (RG-42). The ticks, the portions and the page « Pas à pas » was left at live
 * while the fiche is open, in memory only (design D4, recipe-portions D5); the portions start from
 * those of the shopping list when the recipe is in it (RG-108, RG-109).
 */
export function RecipeTemplate({ fiche, itemId, onOpenSheet }: { fiche: Fiche } & RecipeContext) {
  const theme = useTheme();
  const { ingredients, steps, servings: written } = fiche;
  const recipe = useMemo(() => JSON.stringify([ingredients, written]), [ingredients, written]);
  const servings = useMemo(() => readServings(written), [written]);
  const original = originalPortions(servings);
  const { value: list, settled: listRead } = useShoppingList();
  const lines = list?.lines;
  const listed = useMemo(
    () => listedRecipe(lines ?? [], itemId, ingredients),
    [lines, itemId, ingredients],
  );
  const kept = listed === null ? null : keptPortions(servings, listed);
  const untouched: Session = { recipe, ticked: NONE, chosen: null };
  const [session, setSession] = useState(untouched);
  const followed = useMemo(() => JSON.stringify(steps), [steps]);
  const stepMode = useStepMode(followed);
  if (session.recipe !== recipe) {
    // Another recipe (a reanalysis while open): what was ticked and chosen on the one before is
    // gone, even if it comes back. Set while drawing, as React advises.
    setSession(untouched);
  } else if (session.chosen === null && listRead) {
    // Settled once, whether the recipe is in the list or not: from then on, only the user changes
    // them, here or in the sheet, never what the other iPhone does.
    setSession({ ...session, chosen: kept ?? original });
  }
  const { ticked, chosen: settled } = session.recipe === recipe ? session : untouched;
  const chosen = settled ?? kept ?? original;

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
  useEffect(
    () =>
      onSavedPortions((savedId, saved) => {
        if (savedId === itemId) {
          choose(saved);
        }
      }),
    [itemId, choose],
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

  const pages = recipePages({
    ingredients,
    steps,
    portions,
    onPortions: choose,
    factor,
    editsOf,
    ticked,
    onToggle: toggle,
  });
  const openLabel = stepMode.labelOf(pages);

  const facts: Fact[] = [];
  if (fiche.prep_minutes !== null) {
    facts.push({ label: templateTexts.prepTime, value: minutesText(fiche.prep_minutes) });
  }
  if (fiche.cook_minutes !== null) {
    facts.push({ label: templateTexts.cookTime, value: minutesText(fiche.cook_minutes) });
  }

  return (
    <>
      {/* A recipe has no sentence that sums it up: it opens on its portions. */}
      <Entrance testID="fiche-portions" order={1}>
        <PortionsControl portions={portions} onChange={choose} />
      </Entrance>
      <Facts facts={facts} layout="tiles" />
      {steps.length === 0 ? null : <Button label={openLabel} onPress={stepMode.open} />}
      {ingredients.length === 0 ? null : (
        <Part id="ingredients" title={templateTexts.ingredients}>
          <Ingredients
            ingredients={ingredients}
            factor={factor}
            ticked={ticked}
            onToggle={toggle}
          />
          <RecipeShopping
            servings={servings}
            chosen={chosen}
            listed={listed}
            onOpen={() => onOpenSheet(recipeSheetHref(itemId, { chosen, ticked: [...ticked] }))}
          />
        </Part>
      )}
      {steps.length === 0 ? null : (
        <Anchor id="steps" enters style={{ gap: theme.spacing.sm }}>
          <StepsHeader
            label={openLabel}
            openLabel={stepModeTexts.recipeLabel}
            onOpen={stepMode.open}
          />
          {factor === 1 ? null : (
            <Inked>
              <ThemedText size="caption" color="textMuted">
                {stepsPortionsText(portions)}
              </ThemedText>
            </Inked>
          )}
          <NumberedList items={steps} editsOf={editsOf} />
        </Anchor>
      )}
      {fiche.tips.length === 0 ? null : (
        <Part id="tips" title={templateTexts.tips}>
          <TextList items={fiche.tips} />
        </Part>
      )}
      {steps.length === 0 ? null : <StepMode {...stepMode.mode} pages={pages} />}
    </>
  );
}
