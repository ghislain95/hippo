import { View } from 'react-native';

import type { components } from '@/api/schema.gen';
import { useTheme } from '@/ui/theme/useTheme';

import { templateTexts } from '../texts';
import { FicheSection } from './FicheSection';
import { FicheText } from './FicheText';
import { SectionTitle } from './SectionTitle';
import { TextList } from './TextList';

type Fiche = components['schemas']['FicheGeneric'];

/** The generic fiche (E5): its summary, its sections with their code, then « Points clés ». */
export function GenericTemplate({ fiche }: { fiche: Fiche }) {
  const theme = useTheme();
  return (
    <View style={{ gap: theme.spacing.xl }}>
      <FicheText text={fiche.summary} />
      {fiche.sections.map((section, index) => (
        <FicheSection key={index} section={section} />
      ))}
      {fiche.key_points.length === 0 ? null : (
        <View style={{ gap: theme.spacing.sm }}>
          <SectionTitle title={templateTexts.keyPoints} />
          <TextList items={fiche.key_points} />
        </View>
      )}
    </View>
  );
}
