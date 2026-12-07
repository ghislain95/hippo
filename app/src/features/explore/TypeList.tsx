import type { components } from '@/api/schema.gen';
import { oneLine } from '@/features/classification/names';
import type { MenuAction } from '@/ui/ContextMenu';
import { itemCount } from '@/ui/itemCount';

import { ExploreRow } from './ExploreRow';
import { menuTitle, rowLabel } from './labels';

type ContentType = components['schemas']['ContentType'];

type Props = {
  types: ContentType[];
  actionsOf: (type: ContentType) => MenuAction[];
  onOpen: (type: ContentType) => void;
};

/** The content types of the copy by name, with their counts and « Proposé » (explore design D2). */
export function TypeList({ types, actionsOf, onOpen }: Props) {
  return (
    <>
      {types.map((type, index) => (
        <ExploreRow
          key={type.key}
          name={oneLine(type.name)}
          count={type.item_count}
          label={rowLabel([
            oneLine(type.name),
            type.status === 'proposed' ? 'proposé' : null,
            itemCount(type.item_count),
          ])}
          badge={type.status === 'proposed' ? 'Proposé' : undefined}
          menuTitle={menuTitle(type, 'Proposé')}
          first={index === 0}
          actions={actionsOf(type)}
          onPress={() => onOpen(type)}
        />
      ))}
    </>
  );
}
