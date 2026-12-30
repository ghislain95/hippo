import { useContext, useState, type ComponentProps } from 'react';

import { Fold } from '@/ui/motion/Fold';
import { ColumnContext, createColumn, RevealsContext } from '@/ui/motion/Reveal';

import { FoldTopContext } from './Anchor';
import { createLive } from './live';

/**
 * A `Fold` in the page of a fiche, around what tells its own place: an `Anchor`, or what takes its ink
 * (`Inked`). They are laid out in it, and counted from the page: it says where it is, each time it is laid
 * out, for them to be where they are seen once it is at rest.
 */
export function FoldedPart(props: Omit<ComponentProps<typeof Fold>, 'onLayout' | 'testID'>) {
  const reveals = useContext(RevealsContext);
  const parent = useContext(ColumnContext);
  const [column] = useState(() => createColumn(parent));
  const [top] = useState(() => createLive(0));
  return (
    <ColumnContext.Provider value={column}>
      <FoldTopContext.Provider value={top}>
        <Fold
          {...props}
          testID="fold-part"
          onLayout={({ nativeEvent: { layout } }) => {
            column.moved(layout.y);
            reveals?.columnMoved();
            top.set(layout.y);
          }}
        />
      </FoldTopContext.Provider>
    </ColumnContext.Provider>
  );
}
