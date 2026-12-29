import type { ComponentType } from 'react';

import { Inked } from '@/ui/motion/Inked';

import { FicheProse, useHasProse } from './FicheProse';
import { Part } from './Part';
import { useRows } from './rows';
import { TextList } from './TextList';

type ListProps = {
  /** The field it shows: its key in `outlineOf` too. */
  at: string;
  title: string;
  items: readonly string[];
  /** How its lines are drawn. */
  List?: ComponentType<{ at?: string; items: readonly string[] }>;
};

/**
 * A titled list of a fiche; nothing without a line (RG-41, RG-42). One whose user removed every line keeps
 * its title: what puts them back stays at hand (RG-164).
 */
export function ListPart({ at, title, items, List = TextList }: ListProps) {
  return useRows(at, items).length === 0 ? null : (
    <Part id={at} title={title}>
      <List at={at} items={items} />
    </Part>
  );
}

type ProseProps = { at: string; title: string; text: string | null; plain?: boolean };

/** The same of one text. */
export function ProsePart({ at, title, text, plain }: ProseProps) {
  const hasProse = useHasProse()(at, text);
  return text !== null || hasProse ? (
    <Part id={at} title={title}>
      <Inked>
        <FicheProse at={at} text={text} plain={plain} />
      </Inked>
    </Part>
  ) : null;
}
