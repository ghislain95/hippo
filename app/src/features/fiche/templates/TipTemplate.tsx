import type { components } from '@/api/schema.gen';

import { templateTexts } from '../texts';
import { Lead } from './Lead';
import { NumberedList } from './NumberedList';
import { Part } from './Part';
import { TextList } from './TextList';
import { WarningList } from './WarningList';

type Fiche = components['schemas']['FicheTip'];

/**
 * A tip (H1): the tip, then what to know and to have before starting, each warning in its own box
 * and the materials, then the steps numbered; an empty list without its heading (RG-42).
 */
export function TipTemplate({ fiche }: { fiche: Fiche }) {
  return (
    <>
      <Lead title={templateTexts.tip} text={fiche.tip} />
      {fiche.warnings.length === 0 ? null : (
        <Part id="warnings" title={templateTexts.warnings}>
          <WarningList items={fiche.warnings} />
        </Part>
      )}
      {fiche.materials.length === 0 ? null : (
        <Part id="materials" title={templateTexts.materials}>
          <TextList items={fiche.materials} />
        </Part>
      )}
      {fiche.steps.length === 0 ? null : (
        <Part id="steps" title={templateTexts.steps}>
          <NumberedList items={fiche.steps} />
        </Part>
      )}
    </>
  );
}
