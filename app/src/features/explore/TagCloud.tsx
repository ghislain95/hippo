import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { components } from '@/api/schema.gen';
import { oneLine } from '@/features/classification/names';
import { ContextMenu, type MenuAction } from '@/ui/ContextMenu';
import { itemCount } from '@/ui/itemCount';
import { menuAccessibility } from '@/ui/menuAccessibility';
import { ThemedText } from '@/ui/ThemedText';
import type { TextSize } from '@/ui/theme/theme';
import { useTheme } from '@/ui/theme/useTheme';

import { cloudSize, type CloudSize } from './cloudSize';

type Tag = components['schemas']['Tag'];

type Props = {
  /** The tags carried by at least one item, by name. */
  tags: Tag[];
  actionsOf: (tag: Tag) => MenuAction[];
  onOpen: (tag: Tag) => void;
};

/** Three sizes from the theme, so that Dynamic Type still applies (explore design D3). */
const looks: Record<CloudSize, { size: TextSize; weight: 'regular' | 'semibold' }> = {
  large: { size: 'subheading', weight: 'semibold' },
  medium: { size: 'body', weight: 'semibold' },
  small: { size: 'callout', weight: 'regular' },
};

/** The tag cloud: each tag sized by its number of items. */
export function TagCloud({ tags, actionsOf, onOpen }: Props) {
  const theme = useTheme();
  const max = Math.max(...tags.map((tag) => tag.item_count));

  return (
    <View
      style={[
        styles.cloud,
        { columnGap: theme.spacing.md, padding: theme.spacing.sm + theme.spacing.xs },
      ]}
    >
      {tags.map((tag) => {
        const look = looks[cloudSize(tag.item_count, max)];
        const actions = actionsOf(tag);
        return (
          <TagChip
            key={tag.id}
            tag={tag}
            look={look}
            actions={actions}
            onOpen={() => onOpen(tag)}
          />
        );
      })}
    </View>
  );
}

type ChipProps = {
  tag: Tag;
  look: { size: TextSize; weight: 'regular' | 'semibold' };
  actions: MenuAction[];
  onOpen: () => void;
};

/** One tag of the cloud: a touch opens the library on it, a long press its gestures. */
function TagChip({ tag, look, actions, onOpen }: ChipProps) {
  const theme = useTheme();
  // Not a style function: the context menu's link drops it (see ExploreRow).
  const [pressed, setPressed] = useState(false);

  return (
    <ContextMenu actions={actions}>
      <Pressable
        // `role`, as on the rows (ExploreRow): it wins over the link's `role="link"`.
        role="button"
        accessibilityLabel={`${oneLine(tag.name)}, ${itemCount(tag.item_count)}`}
        {...menuAccessibility(actions)}
        onPress={onOpen}
        onPressIn={() => setPressed(true)}
        onPressOut={() => setPressed(false)}
        // Flattened: the menu's link (a Radix `Slot`) drops a style array (seen on the simulator).
        style={StyleSheet.flatten([
          styles.tag,
          {
            minWidth: theme.sizes.target,
            minHeight: theme.sizes.target,
            paddingHorizontal: theme.spacing.xs,
            borderRadius: theme.radius.control,
            backgroundColor: pressed ? theme.colors.border : undefined,
          },
        ])}
      >
        <ThemedText size={look.size} weight={look.weight}>
          {oneLine(tag.name)}
        </ThemedText>
      </Pressable>
    </ContextMenu>
  );
}

const styles = StyleSheet.create({
  cloud: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  tag: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
