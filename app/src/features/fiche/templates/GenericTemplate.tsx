import type { components } from '@/api/schema.gen';

import { templateTexts } from '../texts';
import { FicheSection } from './FicheSection';
import { isFilled } from './outline';
import { Lead } from './Lead';
import { Part } from './Part';
import { TextList } from './TextList';

type Fiche = components['schemas']['FicheGeneric'];

/**
 * The generic fiche (E5), also the one of a type the user created: its summary, « Points clés »,
 * then its sections with their code.
 */
export function GenericTemplate({ fiche }: { fiche: Fiche }) {
  return (
    <>
      <Lead text={fiche.summary} />
      {fiche.key_points.length === 0 ? null : (
        <Part id="key_points" title={templateTexts.keyPoints}>
          <TextList items={fiche.key_points} />
        </Part>
      )}
      {fiche.sections.map((section, index) =>
        isFilled(section) ? (
          <FicheSection key={index} id={`section:${index}`} section={section} />
        ) : null,
      )}
    </>
  );
}
