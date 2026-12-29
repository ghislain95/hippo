import type { components } from '@/api/schema.gen';

import { templateTexts } from '../texts';
import { Lead } from './Lead';
import { ListPart } from './TextPart';

type Fiche = components['schemas']['FicheNote'];

/**
 * A personal note (I3): the idea, the key points, the leads; an empty list without its heading
 * (RG-42). The text of the note stays below, shown by the fiche screen (RG-45).
 */
export function NoteTemplate({ fiche }: { fiche: Fiche }) {
  return (
    <>
      <Lead title={templateTexts.idea} at="idea" text={fiche.idea} />
      <ListPart at="key_points" title={templateTexts.keyPoints} items={fiche.key_points} />
      <ListPart at="leads" title={templateTexts.leads} items={fiche.leads} />
    </>
  );
}
