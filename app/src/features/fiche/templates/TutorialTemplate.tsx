import { memo, useMemo } from 'react';
import { View } from 'react-native';

import type { components } from '@/api/schema.gen';
import { Button } from '@/ui/Button';
import { Inked, InkedColumn } from '@/ui/motion/Inked';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { Anchor } from '../Anchor';
import { CodeBlock } from '../CodeBlock';
import { stepModeTexts, templateTexts } from '../texts';
import { FicheProse, useHasProse } from './FicheProse';
import { Lead } from './Lead';
import { MarkedRow } from './MarkedRow';
import { StepMode } from './StepMode';
import { StepNumber } from './StepNumber';
import { filledSteps, tutorialPages } from './stepPages';
import { StepsHeader } from './StepsHeader';
import { useStepMode } from './useStepMode';
import { ListPart, ProsePart } from './TextPart';

type Fiche = components['schemas']['FicheTutorial'];
type Step = Fiche['steps'][number];

/**
 * A tutorial (E3, E4): goal, « Pas à pas », prerequisites, the steps numbered and all expanded with
 * their code and « Pas à pas » again, the expected result when there is one, troubleshooting; nothing of
 * an empty list. A step its user emptied keeps its title, without a number: the line that puts its text back
 * stands under it (RG-164). The page « Pas à pas » was left at lives while the fiche
 * is open, in memory only, whatever the user changes: `hippo` is the fiche before that.
 */
export function TutorialTemplate({ fiche, hippo }: { fiche: Fiche; hippo: Fiche }) {
  const theme = useTheme();
  const { prerequisites } = fiche;
  const steps = useMemo(() => filledSteps(fiche.steps), [fiche]);
  const followed = useMemo(() => JSON.stringify([hippo.prerequisites, hippo.steps]), [hippo]);
  const hasProse = useHasProse();
  const numbers = new Map(steps.map(({ key }, index) => [key, index + 1]));
  const drawn = fiche.steps.flatMap((step, index) => {
    const [key, at] = [`steps/${index}`, `steps/${index}/body`];
    const number = numbers.get(key) ?? null;
    return number !== null || hasProse(at, step.body) ? [{ key, at, step, number }] : [];
  });
  const pages = useMemo(() => tutorialPages(fiche), [fiche]);
  const stepMode = useStepMode(followed, pages);
  return (
    <>
      <Lead title={templateTexts.goal} at="goal" text={fiche.goal} />
      {steps.length === 0 ? null : <Button label={stepMode.label} onPress={stepMode.open} />}
      <ListPart at="prerequisites" title={templateTexts.prerequisites} items={prerequisites} />
      {drawn.length === 0 ? null : (
        <Anchor id="steps" enters style={{ gap: theme.spacing.sm }}>
          <StepsHeader
            label={stepMode.label}
            openLabel={stepModeTexts.tutorialLabel}
            onOpen={steps.length === 0 ? null : stepMode.open}
          />
          <InkedColumn style={{ gap: theme.spacing.lg }}>
            {drawn.map(({ key, ...step }) => (
              <Inked key={key}>
                <TutorialStep {...step} />
              </Inked>
            ))}
          </InkedColumn>
        </Anchor>
      )}
      <ProsePart
        at="expected_result"
        title={templateTexts.expectedResult}
        text={fiche.expected_result}
      />
      <ListPart
        at="troubleshooting"
        title={templateTexts.troubleshooting}
        items={fiche.troubleshooting}
      />
      {steps.length === 0 ? null : <StepMode {...stepMode.mode} pages={pages} />}
    </>
  );
}

type StepProps = {
  step: Step;
  /** The path of its text. */
  at: string;
  /** Null for one that says nothing any more. */
  number: number | null;
};

/** Memoised: turning a page of « Pas à pas », above the fiche, draws no code again. */
const TutorialStep = memo(function TutorialStep({ step, at, number }: StepProps) {
  const theme = useTheme();
  const above = useAccessibilityTextSize();
  const hasProse = useHasProse()(at, step.body);
  const content = (
    <View style={{ gap: theme.spacing.sm }}>
      <ThemedText weight="semibold" accessibilityRole="header">
        {step.title}
      </ThemedText>
      {hasProse ? (
        <FicheProse
          at={at}
          text={step.body}
          // Its margin is the one of the page: past its number, that `MarkedRow` has beside it or above.
          aside={above ? 0 : theme.sizes.swatch + theme.spacing.md}
        />
      ) : null}
      {(step.code ?? []).map((block, index) => (
        <CodeBlock
          key={index}
          language={block.language}
          code={block.code}
          caption={block.caption}
        />
      ))}
    </View>
  );
  return number === null ? (
    content
  ) : (
    <MarkedRow mark={<StepNumber number={number} />}>{content}</MarkedRow>
  );
});
