import type { components } from '@/api/schema.gen';

import { templateTexts } from '../texts';
import { Lead } from './Lead';
import { Part } from './Part';
import { TextList } from './TextList';

type Fiche = components['schemas']['FicheNote'];

/**
 * A personal note (I3): the idea, the key points, the leads; an empty list without its heading
 * (RG-42). The text of the note stays below, shown by the fiche screen (RG-45).
 */
export function NoteTemplate({ fiche }: { fiche: Fiche }) {
  return (
    <>
      <Lead title={templateTexts.idea} text={fiche.idea} />
      {fiche.key_points.length === 0 ? null : (
        <Part id="key_points" title={templateTexts.keyPoints}>
          <TextList items={fiche.key_points} />
        </Part>
      )}
      {fiche.leads.length === 0 ? null : (
        <Part id="leads" title={templateTexts.leads}>
          <TextList items={fiche.leads} />
        </Part>
      )}
    </>
  );
}
