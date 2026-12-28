import type { components } from '@/api/schema.gen';
import { Inked } from '@/ui/motion/Inked';

import { CodeBlock } from '../CodeBlock';
import { isShown } from '../texts';
import { FicheText } from './FicheText';
import { Part } from './Part';

type Section = components['schemas']['FicheSection'];

type Props = {
  /** Its key in `outlineOf`: its rank, for a title is not an identity. */
  id: string;
  section: Section;
};

/** A section written by the AI: its heading, its text if it has one, then its code blocks in their order. */
export function FicheSection({ id, section }: Props) {
  return (
    <Part id={id} title={section.heading}>
      {isShown(section.body) ? (
        <Inked>
          <FicheText text={section.body} />
        </Inked>
      ) : null}
      {(section.code ?? []).map((block, index) => (
        <Inked key={index}>
          <CodeBlock language={block.language} code={block.code} caption={block.caption} />
        </Inked>
      ))}
    </Part>
  );
}
