import type { components } from '@/api/schema.gen';

import { CodeBlock } from '../CodeBlock';
import { FicheText } from './FicheText';
import { Part } from './Part';

type Section = components['schemas']['FicheSection'];

type Props = {
  /** Its key in `outlineOf`: its rank, for a title is not an identity. */
  id: string;
  section: Section;
};

/** A section written by the AI: its heading, its text, then its code blocks in their order. */
export function FicheSection({ id, section }: Props) {
  return (
    <Part id={id} title={section.heading}>
      <FicheText text={section.body} />
      {(section.code ?? []).map((block, index) => (
        <CodeBlock
          key={index}
          language={block.language}
          code={block.code}
          caption={block.caption}
        />
      ))}
    </Part>
  );
}
