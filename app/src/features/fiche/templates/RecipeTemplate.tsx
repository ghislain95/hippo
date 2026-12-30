import type { Href } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';

import type { components } from '@/api/schema.gen';
import { entryKeys, type ShownFiche } from '@/features/offline/passages';
import { useShoppingList } from '@/features/offline/useShoppingList';
import { keptPortions, originalPortions, readServings } from '@/features/recipe/servings';
import { editsOfStep } from '@/features/recipe/stepMeasures';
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
import { FoldedPart } from '../FoldedPart';
import {
  minutesText,
  stepModeTexts,
  stepsPortionsText,
  templateTexts,
  writtenForText,
  type Portions,
} from '../texts';
import { Facts, type Fact } from './Facts';
import { Ingredients } from './Ingredients';
import { NumberedList } from './NumberedList';
import { Part } from './Part';
import { useRowsAt } from './rows';
import { PortionsControl } from './PortionsControl';
import { StepMode } from './StepMode';
import { recipePages } from './stepPages';
import { StepsHeader } from './StepsHeader';
import { useStepMode } from './useStepMode';
import { ListPart } from './TextPart';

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
type Session = {
  recipe: string;
  /** By the key of the ingredient: what the user changes, adds or removes above it moves its place. */
  ticked: ReadonlySet<string>;
  chosen: number | null;
};

const NONE: ReadonlySet<string> = new Set();

type Props = {
  /** As its user changed it: what is drawn, and what the quantities are computed from. */
  fiche: Fiche;
  /** As Hippo wrote it: another one alone is another recipe (fiche-passages design D9). */
  hippo: Fiche;
  /** What each ingredient and each step shown is. */
  keys: ShownFiche['keys'];
} & RecipeContext;

/**
 * A recipe (H2, H3): its portions to change (RG-108), the times as tiles, « Pas à pas », the
 * ingredients to tick, the steps numbered with « Pas à pas » again, the tips; a null time or an empty
 * list without its label (RG-42). The ticks, the portions and the page « Pas à pas » was left at live
 * while the fiche is open, in memory only (design D4, recipe-portions D5), whatever the user changes in
 * it; the portions start from those of the shopping list when the recipe is in it (RG-108, RG-109).
 */
export function RecipeTemplate({ fiche, hippo, keys: shownKeys, itemId, onOpenSheet }: Props) {
  const theme = useTheme();
  const { ingredients, steps, servings: written } = fiche;
  const recipe = useMemo(() => JSON.stringify([hippo.ingredients, hippo.servings]), [hippo]);
  const keys = useMemo(
    () => entryKeys(shownKeys, 'ingredients', ingredients),
    [shownKeys, ingredients],
  );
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
  if (session.recipe !== recipe) {
    // Another recipe (a reanalysis while open): what was ticked and chosen on the one before is
    // gone, even if it comes back. Set while drawing, as React advises.
    setSession(untouched);
  } else if (session.chosen === null && listRead) {
    // Settled once, whether the recipe is in the list or not: from then on, only the user changes
    // them, here or in the sheet, never what the other iPhone does.
    setSession({ ...session, chosen: kept ?? original });
  }
  const { ticked: tickedKeys, chosen: settled } = session.recipe === recipe ? session : untouched;
  /** The same ticks, by their places among the ingredients shown. */
  const ticked = useMemo(
    () => new Set(keys.flatMap((key, index) => (tickedKeys.has(key) ? [index] : []))),
    [keys, tickedKeys],
  );
  const chosen = settled ?? kept ?? original;

  const toggle = useCallback(
    (index: number) => {
      const key = keys[index];
      if (key === undefined) {
        return;
      }
      setSession((current) => {
        const next = new Set(current.ticked);
        if (!next.delete(key)) {
          next.add(key);
        }
        return { ...current, ticked: next };
      });
    },
    [keys],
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
      editsOfStep(
        step,
        ingredients.map(({ name }) => name),
        factor,
      ),
    [ingredients, factor],
  );

  // The quantities are written for these: what a field holds is not what is read.
  const writtenFor = factor === 1 ? null : writtenForText(portions);
  const rowsAt = useRowsAt();

  const pages = recipePages({
    ingredients,
    steps,
    stepKeys: entryKeys(shownKeys, 'steps', steps),
    portions,
    onPortions: choose,
    factor,
    editsOf,
    ticked,
    onToggle: toggle,
  });
  const followed = useMemo(() => JSON.stringify(hippo.steps), [hippo]);
  const stepMode = useStepMode(followed, pages);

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
      {steps.length === 0 ? null : <Button label={stepMode.label} onPress={stepMode.open} />}
      {ingredients.length === 0 && rowsAt('ingredients').length === 0 ? null : (
        <Part id="ingredients" title={templateTexts.ingredients}>
          <Ingredients
            at="ingredients"
            ingredients={ingredients}
            writtenFor={writtenFor}
            factor={factor}
            ticked={ticked}
            onToggle={toggle}
          />
          {ingredients.length === 0 ? null : (
            <RecipeShopping
              servings={servings}
              chosen={chosen}
              listed={listed}
              onOpen={() => onOpenSheet(recipeSheetHref(itemId, { chosen, ticked: [...ticked] }))}
            />
          )}
        </Part>
      )}
      {steps.length === 0 && rowsAt('steps').length === 0 ? null : (
        <Anchor id="steps" enters style={{ gap: theme.spacing.sm }}>
          <StepsHeader
            label={stepMode.label}
            openLabel={stepModeTexts.recipeLabel}
            onOpen={steps.length === 0 ? null : stepMode.open}
          />
          <FoldedPart open={factor !== 1 && steps.length > 0} gap={theme.spacing.sm}>
            <Inked>
              <ThemedText size="caption" color="textMuted">
                {stepsPortionsText(portions)}
              </ThemedText>
            </Inked>
          </FoldedPart>
          <NumberedList at="steps" items={steps} editsOf={editsOf} writtenFor={writtenFor} />
        </Anchor>
      )}
      <ListPart at="tips" title={templateTexts.tips} items={fiche.tips} />
      {steps.length === 0 ? null : <StepMode {...stepMode.mode} pages={pages} />}
    </>
  );
}
