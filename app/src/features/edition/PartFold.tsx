import { useContext, useState, type ComponentProps } from 'react';

import { Fold } from '@/ui/motion/Fold';
import { ColumnContext, createColumn, RevealsContext } from '@/ui/motion/Reveal';

/**
 * A `Fold` around parts of a page that follow their own place in it (`Reveal`, `ElasticReveal`): they are
 * counted through it, as through a `RevealColumn`.
 */
export function PartFold(props: Omit<ComponentProps<typeof Fold>, 'onLayout'>) {
  const reveals = useContext(RevealsContext);
  const parent = useContext(ColumnContext);
  const [column] = useState(() => createColumn(parent));
  return (
    <ColumnContext.Provider value={column}>
      <Fold
        {...props}
        onLayout={({ nativeEvent }) => {
          column.moved(nativeEvent.layout.y);
          reveals?.columnMoved();
        }}
      />
    </ColumnContext.Provider>
  );
}
