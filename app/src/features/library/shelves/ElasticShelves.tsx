import type { ComponentProps, ReactNode } from 'react';

import { useListAround } from '@/features/library/followedList';
import { ElasticPart, ElasticScope } from '@/ui/motion/elastic';

/**
 * The shelves, which a fast scroll stretches (living-library design D2): around all its parts. `still` over
 * the results of a search, whose lines do not follow.
 */
export function ElasticShelves({ still, children }: { still: boolean; children: ReactNode }) {
  return (
    <ElasticScope distance={useListAround().distance} still={still}>
      {children}
    </ElasticScope>
  );
}

type PartProps = Omit<ComponentProps<typeof ElasticPart>, 'above'>;

/** A block of the shelves, from the top of the list: one that did not follow would be gone over. */
export function ShelfPart(props: PartProps) {
  return <ElasticPart testID="shelf-part" {...props} above={useListAround().bar} />;
}
