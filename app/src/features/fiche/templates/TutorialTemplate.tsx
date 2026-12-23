import { View } from 'react-native';

import type { components } from '@/api/schema.gen';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { CodeBlock } from '../CodeBlock';
import { templateTexts } from '../texts';
import { FicheText } from './FicheText';
import { Lead } from './Lead';
import { MarkedRow } from './MarkedRow';
import { Part } from './Part';
import { StepNumber } from './StepNumber';
import { TextList } from './TextList';

type Fiche = components['schemas']['FicheTutorial'];
type Step = Fiche['steps'][number];

/**
 * A tutorial (E3, E4): goal, prerequisites, the steps numbered and all expanded with their code,
 * the expected result when there is one, troubleshooting; an empty list without its heading.
 */
export function TutorialTemplate({ fiche }: { fiche: Fiche }) {
  const theme = useTheme();
  return (
    <>
      <Lead title={templateTexts.goal} text={fiche.goal} />
      {fiche.prerequisites.length === 0 ? null : (
        <Part id="prerequisites" title={templateTexts.prerequisites}>
          <TextList items={fiche.prerequisites} />
        </Part>
      )}
      {fiche.steps.length === 0 ? null : (
        <Part id="steps" title={templateTexts.steps}>
          <View style={{ gap: theme.spacing.lg }}>
            {fiche.steps.map((step, index) => (
              <TutorialStep key={index} step={step} number={index + 1} />
            ))}
          </View>
        </Part>
      )}
      {fiche.expected_result === null ? null : (
        <Part id="expected_result" title={templateTexts.expectedResult}>
          <FicheText text={fiche.expected_result} />
        </Part>
      )}
      {fiche.troubleshooting.length === 0 ? null : (
        <Part id="troubleshooting" title={templateTexts.troubleshooting}>
          <TextList items={fiche.troubleshooting} />
        </Part>
      )}
    </>
  );
}

function TutorialStep({ step, number }: { step: Step; number: number }) {
  const theme = useTheme();
  return (
    <MarkedRow mark={<StepNumber number={number} />}>
      <View style={{ gap: theme.spacing.sm }}>
        <ThemedText weight="semibold" accessibilityRole="header">
          {step.title}
        </ThemedText>
        <FicheText text={step.body} />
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
}
