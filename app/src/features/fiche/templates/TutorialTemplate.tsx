import { StyleSheet, View } from 'react-native';

import type { components } from '@/api/schema.gen';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { CodeBlock } from '../CodeBlock';
import { templateTexts } from '../texts';
import { FicheText } from './FicheText';
import { SectionTitle } from './SectionTitle';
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
    <View style={{ gap: theme.spacing.xl }}>
      <View style={{ gap: theme.spacing.sm }}>
        <SectionTitle title={templateTexts.goal} />
        <FicheText text={fiche.goal} />
      </View>
      {fiche.prerequisites.length === 0 ? null : (
        <View style={{ gap: theme.spacing.sm }}>
          <SectionTitle title={templateTexts.prerequisites} />
          <TextList items={fiche.prerequisites} />
        </View>
      )}
      {fiche.steps.length === 0 ? null : (
        <View style={{ gap: theme.spacing.lg }}>
          <SectionTitle title={templateTexts.steps} />
          {fiche.steps.map((step, index) => (
            <TutorialStep key={index} step={step} number={index + 1} />
          ))}
        </View>
      )}
      {fiche.expected_result === null ? null : (
        <View style={{ gap: theme.spacing.sm }}>
          <SectionTitle title={templateTexts.expectedResult} />
          <FicheText text={fiche.expected_result} />
        </View>
      )}
      {fiche.troubleshooting.length === 0 ? null : (
        <View style={{ gap: theme.spacing.sm }}>
          <SectionTitle title={templateTexts.troubleshooting} />
          <TextList items={fiche.troubleshooting} />
        </View>
      )}
    </View>
  );
}

function TutorialStep({ step, number }: { step: Step; number: number }) {
  const theme = useTheme();
  return (
    <View style={[styles.step, { gap: theme.spacing.md }]}>
      <View
        style={[
          styles.number,
          {
            minWidth: theme.sizes.swatch,
            minHeight: theme.sizes.swatch,
            borderRadius: theme.radius.pill,
            borderColor: theme.colors.accent,
          },
        ]}
      >
        <ThemedText testID="fiche-step-number" size="callout" weight="bold" color="accent">
          {String(number)}
        </ThemedText>
      </View>
      <View style={[styles.body, { gap: theme.spacing.sm }]}>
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
    </View>
  );
}

const styles = StyleSheet.create({
  step: {
    flexDirection: 'row',
  },
  number: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
  },
  body: {
    flex: 1,
  },
});
