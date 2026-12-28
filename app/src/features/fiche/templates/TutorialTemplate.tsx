import { memo, useMemo } from 'react';
import { View } from 'react-native';

import type { components } from '@/api/schema.gen';
import { Button } from '@/ui/Button';
import { Inked, InkedColumn } from '@/ui/motion/Inked';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { Anchor } from '../Anchor';
import { CodeBlock } from '../CodeBlock';
import { isShown, stepModeTexts, templateTexts } from '../texts';
import { FicheText } from './FicheText';
import { Lead } from './Lead';
import { MarkedRow } from './MarkedRow';
import { Part } from './Part';
import { StepMode } from './StepMode';
import { StepNumber } from './StepNumber';
import { filledSteps, tutorialPages } from './stepPages';
import { StepsHeader } from './StepsHeader';
import { TextList } from './TextList';
import { useStepMode } from './useStepMode';

type Fiche = components['schemas']['FicheTutorial'];
type Step = Fiche['steps'][number];

/**
 * A tutorial (E3, E4): goal, « Pas à pas », prerequisites, the steps numbered and all expanded with
 * their code and « Pas à pas » again, the expected result when there is one, troubleshooting; nothing of
 * an empty list, nor of a step its user emptied. The page « Pas à pas » was left at lives while the fiche
 * is open, in memory only, whatever the user changes: `hippo` is the fiche before that.
 */
export function TutorialTemplate({ fiche, hippo }: { fiche: Fiche; hippo: Fiche }) {
  const theme = useTheme();
  const { prerequisites } = fiche;
  const steps = useMemo(() => filledSteps(fiche.steps), [fiche]);
  const followed = useMemo(() => JSON.stringify([hippo.prerequisites, hippo.steps]), [hippo]);
  const pages = useMemo(() => tutorialPages(fiche), [fiche]);
  const stepMode = useStepMode(followed, pages);
  return (
    <>
      <Lead title={templateTexts.goal} text={fiche.goal} />
      {steps.length === 0 ? null : <Button label={stepMode.label} onPress={stepMode.open} />}
      {prerequisites.length === 0 ? null : (
        <Part id="prerequisites" title={templateTexts.prerequisites}>
          <TextList items={prerequisites} />
        </Part>
      )}
      {steps.length === 0 ? null : (
        <Anchor id="steps" enters style={{ gap: theme.spacing.sm }}>
          <StepsHeader
            label={stepMode.label}
            openLabel={stepModeTexts.tutorialLabel}
            onOpen={stepMode.open}
          />
          <InkedColumn style={{ gap: theme.spacing.lg }}>
            {steps.map(({ key, step }, index) => (
              <Inked key={key}>
                <TutorialStep step={step} number={index + 1} />
              </Inked>
            ))}
          </InkedColumn>
        </Anchor>
      )}
      {fiche.expected_result === null ? null : (
        <Part id="expected_result" title={templateTexts.expectedResult}>
          <Inked>
            <FicheText text={fiche.expected_result} />
          </Inked>
        </Part>
      )}
      {fiche.troubleshooting.length === 0 ? null : (
        <Part id="troubleshooting" title={templateTexts.troubleshooting}>
          <TextList items={fiche.troubleshooting} />
        </Part>
      )}
      {steps.length === 0 ? null : <StepMode {...stepMode.mode} pages={pages} />}
    </>
  );
}

/** Memoised: turning a page of « Pas à pas », above the fiche, draws no code again. */
const TutorialStep = memo(function TutorialStep({ step, number }: { step: Step; number: number }) {
  const theme = useTheme();
  return (
    <MarkedRow mark={<StepNumber number={number} />}>
      <View style={{ gap: theme.spacing.sm }}>
        <ThemedText weight="semibold" accessibilityRole="header">
          {step.title}
        </ThemedText>
        {isShown(step.body) ? <FicheText text={step.body} /> : null}
        {(step.code ?? []).map((block, index) => (
          <CodeBlock
            key={index}
            language={block.language}
            code={block.code}
            caption={block.caption}
          />
        ))}
      </View>
    </MarkedRow>
  );
});
