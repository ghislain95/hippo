import { View } from 'react-native';

import type { components } from '@/api/schema.gen';
import { useTheme } from '@/ui/theme/useTheme';

import { templateTexts } from '../texts';
import { LeadBox } from './LeadBox';
import { NumberedList } from './NumberedList';
import { Part } from './Part';
import { TextList } from './TextList';
import { WarningList } from './WarningList';

type Fiche = components['schemas']['FicheTip'];

/**
 * A tip (H1): the tip in its box, the steps numbered, the materials, each warning in its own box;
 * an empty list without its heading (RG-42).
 */
export function TipTemplate({ fiche }: { fiche: Fiche }) {
  const theme = useTheme();
  return (
    <View style={{ gap: theme.spacing.xl }}>
      <LeadBox title={templateTexts.tip} text={fiche.tip} />
      {fiche.steps.length === 0 ? null : (
        <Part title={templateTexts.steps}>
          <NumberedList items={fiche.steps} />
        </Part>
      )}
      {fiche.materials.length === 0 ? null : (
        <Part title={templateTexts.materials}>
          <TextList items={fiche.materials} />
        </Part>
      )}
      {fiche.warnings.length === 0 ? null : (
        <Part title={templateTexts.warnings}>
          <WarningList items={fiche.warnings} />
        </Part>
      )}
    </View>
  );
}
