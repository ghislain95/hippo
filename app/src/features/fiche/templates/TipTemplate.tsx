import type { components } from '@/api/schema.gen';

import { templateTexts } from '../texts';
import { Lead } from './Lead';
import { NumberedList } from './NumberedList';
import { WarningList } from './WarningList';
import { ListPart } from './TextPart';

type Fiche = components['schemas']['FicheTip'];

/**
 * A tip (H1): the tip, then what to know and to have before starting, each warning in its own box
 * and the materials, then the steps numbered; an empty list without its heading (RG-42).
 */
export function TipTemplate({ fiche }: { fiche: Fiche }) {
  return (
    <>
      <Lead title={templateTexts.tip} at="tip" text={fiche.tip} />
      <ListPart
        at="warnings"
        title={templateTexts.warnings}
        items={fiche.warnings}
        List={WarningList}
      />
      <ListPart at="materials" title={templateTexts.materials} items={fiche.materials} />
      <ListPart at="steps" title={templateTexts.steps} items={fiche.steps} List={NumberedList} />
    </>
  );
}
