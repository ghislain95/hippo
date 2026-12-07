import { View } from 'react-native';

import type { components } from '@/api/schema.gen';
import { useTheme } from '@/ui/theme/useTheme';

import { templateTexts } from '../texts';
import { LeadBox } from './LeadBox';
import { Part } from './Part';
import { TextList } from './TextList';

type Fiche = components['schemas']['FicheNote'];

/**
 * A personal note (I3): the idea in its box, the key points, the leads; an empty list without its
 * heading (RG-42). The text of the note stays below, shown by the fiche screen (RG-45).
 */
export function NoteTemplate({ fiche }: { fiche: Fiche }) {
  const theme = useTheme();
  return (
    <View style={{ gap: theme.spacing.xl }}>
      <LeadBox title={templateTexts.idea} text={fiche.idea} />
      {fiche.key_points.length === 0 ? null : (
        <Part title={templateTexts.keyPoints}>
          <TextList items={fiche.key_points} />
        </Part>
      )}
      {fiche.leads.length === 0 ? null : (
        <Part title={templateTexts.leads}>
          <TextList items={fiche.leads} />
        </Part>
      )}
    </View>
  );
}
