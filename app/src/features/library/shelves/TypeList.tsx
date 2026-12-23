import type { components } from '@/api/schema.gen';
import { oneLine } from '@/features/classification/names';
import { menuTitle, rowLabel } from '@/features/classification/tree/labels';
import { ShelfRow } from '@/features/classification/tree/ShelfRow';
import type { MenuAction } from '@/ui/ContextMenu';
import { CreationRow } from '@/ui/CreationRow';
import { Icon, type IconName } from '@/ui/Icon';
import { itemCount } from '@/ui/itemCount';

type ContentType = components['schemas']['ContentType'];

type Props = {
  types: ContentType[];
  actionsOf: (type: ContentType) => MenuAction[];
  onOpen: (type: ContentType) => void;
  onNew: () => void;
};

/** The symbols of the starting types, by key (library-shelves design D11). */
const symbols = new Map<string, IconName>([
  ['tech_article', 'doc.text'],
  ['tutorial', 'list.number'],
  ['tip', 'lightbulb'],
  ['recipe', 'fork.knife'],
  ['place', 'mappin.and.ellipse'],
  ['resource', 'wrench.and.screwdriver'],
  ['note', 'note.text'],
]);

/**
 * The content types of the copy by name, with their counts and « Proposé »; last, « Nouveau type »
 * (RG-57).
 */
export function TypeList({ types, actionsOf, onOpen, onNew }: Props) {
  return (
    <>
      {types.map((type) => (
        <ShelfRow
          key={type.key}
          testID="type"
          name={oneLine(type.name)}
          count={type.item_count}
          label={rowLabel([
            oneLine(type.name),
            type.status === 'proposed' ? 'proposé' : null,
            itemCount(type.item_count),
          ])}
          badge={type.status === 'proposed' ? 'Proposé' : undefined}
          menuTitle={menuTitle(type, 'Proposé')}
          depth={1}
          leading={<Icon name={symbols.get(type.key) ?? 'square.text.square'} size="callout" />}
          actions={actionsOf(type)}
          onPress={() => onOpen(type)}
        />
      ))}
      <CreationRow label="Nouveau type" depth={1} onPress={onNew} />
    </>
  );
}
