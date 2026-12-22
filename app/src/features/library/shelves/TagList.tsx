import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { components } from '@/api/schema.gen';
import { oneLine } from '@/features/classification/names';
import { ContextMenu, type MenuAction } from '@/ui/ContextMenu';
import { itemCount } from '@/ui/itemCount';
import { menuAccessibility } from '@/ui/menuAccessibility';
import { Pressable } from '@/ui/motion/Pressable';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

type Tag = components['schemas']['Tag'];

type Props = {
  /** The tags carried by at least one item, by name. */
  tags: Tag[];
  actionsOf: (tag: Tag) => MenuAction[];
  onOpen: (tag: Tag) => void;
};

/** The tags as chips that wrap, each with its number of items (library-shelves design D11). */
export function TagList({ tags, actionsOf, onOpen }: Props) {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.tags,
        {
          gap: theme.spacing.sm,
          paddingHorizontal: theme.spacing.lg,
          paddingBottom: theme.spacing.md,
        },
      ]}
    >
      {tags.map((tag) => (
        <TagChip key={tag.id} tag={tag} actions={actionsOf(tag)} onOpen={() => onOpen(tag)} />
      ))}
    </View>
  );
}

type ChipProps = {
  tag: Tag;
  actions: MenuAction[];
  onOpen: () => void;
};

/** One tag: a touch opens its list, a long press its gestures. */
function TagChip({ tag, actions, onOpen }: ChipProps) {
  const theme = useTheme();
  // Not a style function: the context menu's link drops it (see ShelfRow).
  const [pressed, setPressed] = useState(false);

  return (
    <ContextMenu actions={actions}>
      <Pressable
        testID="tag"
        // `role`, as on the rows (ShelfRow): it wins over the link's `role="link"`.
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
            gap: theme.spacing.sm,
            minWidth: theme.sizes.target,
            minHeight: theme.sizes.target,
            paddingHorizontal: theme.spacing.md,
            paddingVertical: theme.spacing.xs,
            borderRadius: theme.radius.control,
            backgroundColor: pressed ? theme.colors.border : theme.colors.background,
          },
        ])}
      >
        <ThemedText size="callout" style={styles.name}>
          {oneLine(tag.name)}
        </ThemedText>
        <ThemedText size="callout" color="textMuted">
          {String(tag.item_count)}
        </ThemedText>
      </Pressable>
    </ContextMenu>
  );
}

const styles = StyleSheet.create({
  tags: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  tag: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
    maxWidth: '100%',
  },
  name: {
    flexShrink: 1,
  },
});
