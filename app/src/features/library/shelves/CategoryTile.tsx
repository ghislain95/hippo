import { useImperativeHandle, useRef, useState, type ComponentProps, type Ref } from 'react';
import { StyleSheet, View, type ViewInstance } from 'react-native';

import type { CategoryRowProps } from '@/features/classification/tree/CategoryTree';
import type { CategoryNode } from '@/features/offline/categoryTree';
import { InkPattern } from '@/ui/art/InkPattern';
import { categoryPattern } from '@/ui/art/patternOf';
import { Badge, useBadgeHeight } from '@/ui/Badge';
import { CategoryIcon } from '@/ui/CategoryIcon';
import { categoryFill } from '@/ui/colour';
import { ContextMenu, type MenuAction } from '@/ui/ContextMenu';
import { FoldArrow } from '@/ui/FoldArrow';
import { itemCount } from '@/ui/itemCount';
import { menuAccessibility } from '@/ui/menuAccessibility';
import { Landing } from '@/ui/motion/Landing';
import { Pressable } from '@/ui/motion/Pressable';
import type { Rolls } from '@/ui/motion/Odometer';
import { OdometerText } from '@/ui/motion/OdometerText';
import { ThemedText } from '@/ui/ThemedText';
import { Title } from '@/ui/Title';
import { useTheme } from '@/ui/theme/useTheme';
import type { Opening } from '@/ui/zoom';

type Props = Pick<CategoryRowProps, 'name' | 'count' | 'badge' | 'expanded' | 'reducedMotion'> &
  // How long its number waits when it first rolls.
  Pick<Rolls, 'wait'> & {
    category: Pick<CategoryNode, 'id' | 'display_icon' | 'display_color'>;
    ref?: Ref<ViewInstance>;
    /** Alone on its line, as wide as the shelves: it needs less height. */
    wide: boolean;
    /** Moves its curves with the scroll, the same as those of its line (`useGlide`). */
    glide?: ComponentProps<typeof InkPattern>['glide'];
    testID?: string;
    label: string;
    onPress: () => void;
    /** Its page, which grows from it, in place of `onPress`: not for what a touch unfolds. */
    opens?: Opening;
    /** Its long press and its accessibility actions, as those of a row (`ShelfRow`). */
    actions?: MenuAction[];
    /** The AI's reason, above the menu of a proposal. */
    menuTitle?: string;
  };

/**
 * A root category on the shelves, in its colour (library-tiles design D1): a touch unfolds it or opens
 * its page, a long press its gestures. Its name is never cut, and its size says nothing of its number.
 * It takes the height of its place, which a view around it gives (`CategoryTiles`). It settles once the
 * page that grew from it is back.
 */
export function CategoryTile({
  ref,
  category,
  name,
  count,
  badge,
  expanded,
  reducedMotion = false,
  wide,
  glide,
  wait,
  testID,
  label,
  onPress,
  opens,
  actions,
  menuTitle,
}: Props) {
  const theme = useTheme();
  const badgeHeight = useBadgeHeight();
  const { fill, on, curves } = categoryFill(category.display_color);
  // Not a style function: the link of the context menu drops it (see ShelfRow).
  const [pressed, setPressed] = useState(false);
  const tile = useRef<ViewInstance>(null);
  useImperativeHandle<ViewInstance | null, ViewInstance | null>(ref, () => tile.current, []);

  return (
    <Landing card={tile} style={styles.place}>
      <ContextMenu actions={actions} title={menuTitle} opens={opens}>
        <Pressable
          ref={tile}
          testID={testID}
          // `role`, as on the rows (ShelfRow): it wins over the link's `role="link"`.
          role="button"
          accessibilityLabel={label}
          accessibilityState={expanded === undefined ? undefined : { expanded }}
          {...menuAccessibility(actions)}
          onPress={opens === undefined ? onPress : undefined}
          onPressIn={() => setPressed(true)}
          onPressOut={() => setPressed(false)}
          raised="card"
          drop={on}
          // Flattened: the menu's link (a Radix `Slot`) drops a style array (seen on the simulator).
          style={StyleSheet.flatten([
            styles.tile,
            {
              gap: theme.spacing.sm,
              minHeight: wide ? theme.sizes.categoryTileWide : theme.sizes.categoryTile,
              padding: theme.spacing.md,
              borderRadius: theme.radius.card,
              backgroundColor: fill,
              opacity: pressed ? 0.8 : 1,
            },
          ])}
        >
          <InkPattern {...categoryPattern(category.id)} on={curves} scale={1} glide={glide} />
          <View
            testID="tile-top"
            style={[
              styles.top,
              // The room of a badge, which comes and goes: the tile unfolded keeps its height.
              { columnGap: theme.spacing.sm, rowGap: theme.spacing.xs, minHeight: badgeHeight },
            ]}
          >
            <CategoryIcon
              icon={category.display_icon}
              colour={category.display_color}
              depth={0}
              on={on}
            />
            {badge === undefined ? null : <Badge label={badge} color="warning" />}
          </View>
          <View>
            <Title size="body" style={{ color: on }}>
              {name}
            </Title>
            <View style={[styles.bottom, { gap: theme.spacing.sm }]}>
              <OdometerText
                silent
                text={itemCount(count)}
                number={count}
                wait={wait}
                write={(text, style) => (
                  <ThemedText size="callout" style={[style, { color: on }]}>
                    {text}
                  </ThemedText>
                )}
                style={styles.count}
              />
              {expanded === undefined ? null : (
                <FoldArrow expanded={expanded} reducedMotion={reducedMotion} tintColor={on} />
              )}
            </View>
          </View>
        </Pressable>
      </ContextMenu>
    </Landing>
  );
}

const styles = StyleSheet.create({
  place: {
    flexGrow: 1,
  },
  tile: {
    flexGrow: 1,
    justifyContent: 'space-between',
    overflow: 'hidden',
  },
  // A badge too wide to stand beside the icon goes under it.
  top: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  bottom: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  count: {
    flexShrink: 1,
  },
});
