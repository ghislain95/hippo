import type { components } from '@/api/schema.gen';

import { FicheSection } from './FicheSection';

type Props = {
  /** Absent from a fiche that has none. */
  sections: components['schemas']['FicheExtraSections'] | undefined;
};

/**
 * The free sections of a fiche (RG-103), each one with its own heading; nothing without them. A
 * fragment: each section is a part of the fiche, spaced as the parts of a template.
 */
export function ExtraSections({ sections = [] }: Props) {
  return (
    <>
      {sections.map((section, index) => (
        <FicheSection
          key={index}
          id={`extra:${index}`}
          at={`extra_sections/${index}/body`}
          section={section}
        />
      ))}
    </>
  );
}
