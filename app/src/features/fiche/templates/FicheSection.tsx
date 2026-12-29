import type { components } from '@/api/schema.gen';
import { Inked } from '@/ui/motion/Inked';

import { CodeBlock } from '../CodeBlock';
import { FicheProse, useHasProse } from './FicheProse';
import { Part } from './Part';

type Section = components['schemas']['FicheSection'];

type Props = {
  /** Its key in `outlineOf`: its rank, for a title is not an identity. */
  id: string;
  /** The path of its text in the fiche. */
  at: string;
  section: Section;
};

/**
 * A section written by the AI: its heading, its text if it has one, then its code blocks in their order.
 * Nothing when it says nothing; once its user removed its text, the line that puts it back.
 */
export function FicheSection({ id, at, section }: Props) {
  const hasProse = useHasProse()(at, section.body);
  const code = section.code ?? [];
  return !hasProse && code.length === 0 ? null : (
    <Part id={id} title={section.heading}>
      {hasProse ? (
        <Inked>
          <FicheProse at={at} text={section.body} />
        </Inked>
      ) : null}
      {code.map((block, index) => (
        <Inked key={index}>
          <CodeBlock language={block.language} code={block.code} caption={block.caption} />
        </Inked>
      ))}
    </Part>
  );
}
