import type { components } from '@/api/schema.gen';

import { templateTexts } from '../texts';
import { FicheSection } from './FicheSection';
import { Lead } from './Lead';
import { ListPart } from './TextPart';

type Fiche = components['schemas']['FicheGeneric'];

/**
 * The generic fiche (E5), also the one of a type the user created: its summary, « Points clés »,
 * then its sections with their code.
 */
export function GenericTemplate({ fiche }: { fiche: Fiche }) {
  return (
    <>
      <Lead at="summary" text={fiche.summary} />
      <ListPart at="key_points" title={templateTexts.keyPoints} items={fiche.key_points} />
      {fiche.sections.map((section, index) => (
        <FicheSection
          key={index}
          id={`section:${index}`}
          at={`sections/${index}/body`}
          section={section}
        />
      ))}
    </>
  );
}
