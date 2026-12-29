import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import type { components } from '@/api/schema.gen';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { ThemedText } from '@/ui/ThemedText';
import { Title } from '@/ui/Title';
import { useTheme } from '@/ui/theme/useTheme';

import { CodeBlock } from '../CodeBlock';
import {
  isShown,
  stepLabel,
  stepPageTitle,
  stepPortionsText,
  stepsPortionsText,
  templateTexts,
  type Portions,
} from '../texts';
import { FicheText } from './FicheText';
import type { Ingredient } from './ingredientRuns';
import { Ingredients } from './Ingredients';
import type { TextEdit } from './inlineText';
import { isFilled } from './outline';
import { PortionsControl } from './PortionsControl';
import { SectionTitle } from './SectionTitle';
import { StepIngredients } from './StepIngredients';
import type { StepPage } from './StepMode';
import { StepStroke } from './StepStroke';
import { TextList } from './TextList';

type Tutorial = components['schemas']['FicheTutorial'];

export type RecipeToFollow = {
  ingredients: readonly Ingredient[];
  steps: readonly string[];
  /** What each step is (`ShownFiche.keys`), whatever its rank. */
  stepKeys: readonly string[];
  /** The portions of the fiche, shared as its ticks are (recipe-portions design D5). */
  portions: Portions;
  onPortions: (chosen: number) => void;
  /** What the quantities are multiplied by, in the ingredients and in the steps. */
  factor: number;
  editsOf: (plain: string) => readonly TextEdit[];
  /** The ticks of the fiche: the same set, shared. */
  ticked: ReadonlySet<number>;
  onToggle: (index: number) => void;
};

/** The pages of a recipe: its ingredients and its portions, then one for each step (design D1). */
export function recipePages(recipe: RecipeToFollow): StepPage[] {
  const { ingredients, steps, stepKeys, portions, onPortions, factor, ticked, onToggle } = recipe;
  return [
    {
      key: 'ingredients',
      title: templateTexts.ingredients,
      reached: 0,
      draw: () => (
        <>
          <PortionsControl portions={portions} onChange={onPortions} />
          <Ingredients
            ingredients={ingredients}
            factor={factor}
            ticked={ticked}
            onToggle={onToggle}
          />
        </>
      ),
    },
    ...stepPages(steps, stepKeys, (step, number) => (
      <RecipeStep step={step} number={number} recipe={recipe} />
    )),
  ];
}

/**
 * The pages of a tutorial: its prerequisites when it has any, one for each step that says something, then
 * what comes of it, titled by the first of the two there is (design D1).
 */
export function tutorialPages({
  prerequisites,
  steps: written,
  expected_result: result,
  troubleshooting,
}: Pick<Tutorial, 'prerequisites' | 'steps' | 'expected_result' | 'troubleshooting'>): StepPage[] {
  const filled = filledSteps(written);
  const steps = filled.map(({ step }) => step);
  const pages = stepPages(
    steps,
    filled.map(({ key }) => key),
    (step) => <TutorialStep step={step} />,
  );
  if (prerequisites.length > 0) {
    pages.unshift({
      key: 'prerequisites',
      title: templateTexts.prerequisites,
      reached: 0,
      draw: () => <TextList items={prerequisites} />,
    });
  }
  if (result !== null || troubleshooting.length > 0) {
    pages.push({
      key: 'outcome',
      title: result === null ? templateTexts.troubleshooting : templateTexts.expectedResult,
      reached: steps.length,
      draw: () => <Outcome result={result} troubleshooting={troubleshooting} />,
    });
  }
  return pages;
}

/** The steps of a tutorial that are read, each with its place in the fiche. */
export function filledSteps(steps: Tutorial['steps']) {
  return steps.flatMap((step, index) => (isFilled(step) ? [{ key: `steps/${index}`, step }] : []));
}

function stepPages<T>(
  steps: readonly T[],
  keys: readonly string[],
  draw: (step: T, number: number) => ReactNode,
): StepPage[] {
  return steps.map((step, index) => ({
    // Two steps may have the same text: it is not what they are.
    key: keys[index] ?? `steps/${index}`,
    title: stepPageTitle(index + 1, steps.length),
    reached: index + 1,
    draw: () => draw(step, index + 1),
  }));
}

function RecipeStep({
  step,
  number,
  recipe: { ingredients, portions, factor, editsOf },
}: {
  step: string;
  number: number;
  recipe: RecipeToFollow;
}) {
  // As the title of the item (`ItemTitle`).
  const large = useAccessibilityTextSize();
  const madeFor = stepPortionsText(portions);
  return (
    <>
      {madeFor === null ? null : (
        <ThemedText size="caption" color="textMuted" style={styles.madeFor}>
          {madeFor}
        </ThemedText>
      )}
      {factor === 1 ? null : (
        <ThemedText size="caption" color="textMuted" style={styles.madeFor}>
          {stepsPortionsText(portions)}
        </ThemedText>
      )}
      <View>
        <ThemedText size="callout" weight="bold" color="accent">
          {stepLabel(number)}
        </ThemedText>
        <StepStroke />
      </View>
      <FicheText text={step} size={large ? 'subheading' : 'heading'} editsOf={editsOf} />
      <StepIngredients step={step} ingredients={ingredients} factor={factor} />
    </>
  );
}

function TutorialStep({ step: { title, body, code = [] } }: { step: Tutorial['steps'][number] }) {
  // As the title of the item (`ItemTitle`).
  const large = useAccessibilityTextSize();
  return (
    <>
      <View>
        <Title size={large ? 'subheading' : 'heading'} accessibilityRole="header">
          {title}
        </Title>
        <StepStroke />
      </View>
      {isShown(body) ? <FicheText text={body} size="subheading" /> : null}
      {code.map((block, index) => (
        <CodeBlock
          key={index}
          language={block.language}
          code={block.code}
          caption={block.caption}
        />
      ))}
    </>
  );
}

/** Under the title of the page, which says the first of the two. */
function Outcome({
  result,
  troubleshooting,
}: {
  result: string | null;
  troubleshooting: readonly string[];
}) {
  const theme = useTheme();
  return (
    <>
      {result === null ? null : <FicheText text={result} size="subheading" />}
      {troubleshooting.length === 0 ? null : (
        <View style={{ gap: theme.spacing.sm }}>
          {result === null ? null : <SectionTitle title={templateTexts.troubleshooting} />}
          <TextList items={troubleshooting} />
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  madeFor: {
    textAlign: 'center',
  },
});
