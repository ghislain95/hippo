import { useRouter } from 'expo-router';
import { memo, useCallback, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { alsoIn, correctionHref } from '@/features/classification';
import { HighlightedTitle } from '@/features/library/HighlightedTitle';
import { categoryPath, metaParts, standingOf } from '@/features/library/itemText';
import type { ReviewEntry } from '@/features/offline/queries';
import { Badge } from '@/ui/Badge';
import { CategoryIcon } from '@/ui/CategoryIcon';
import { ContextMenu, type MenuAction } from '@/ui/ContextMenu';
import { Icon } from '@/ui/Icon';
import { menuAccessibility } from '@/ui/menuAccessibility';
import { Pressable } from '@/ui/motion/Pressable';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { CORRECT_ITEM, OPEN_ITEM, reviewRowLabel } from './texts';

type Props = {
  entry: ReviewEntry;
};

/**
 * An item filed since the last review (mockup R2, review design D6): its categories, title,
 * site and type, tags as chips, a proposed category or type with its badge (warning, as on the shelves).
 * A touch opens the item in the tab; a long press opens its native menu, « Ouvrir » and
 * « Corriger… », offered to VoiceOver too (review-correct design D1, D2): « Corriger… » opens the
 * Corriger sheet above the review, never disabled (D3). Memoised: a first review may list the whole
 * library.
 */
export const ReviewItemRow = memo(function ReviewItemRow({ entry }: Props) {
  const theme = useTheme();
  const router = useRouter();
  const { summary, category } = entry;
  const path = categoryPath(category);
  const others = alsoIn(entry.otherCategories);
  const standing = standingOf(summary);
  const meta = metaParts({ ...summary, reading_minutes: null }, entry.contentTypeName);
  // Not a style function: the link of the context menu drops it (ui/ContextMenu), so the pressed
  // state is kept here.
  const [pressed, setPressed] = useState(false);

  const open = useCallback(
    () => router.navigate({ pathname: '/item/[id]', params: { id: summary.id } }),
    [router, summary.id],
  );
  const actions = useMemo<MenuAction[]>(
    () => [
      { key: 'open', title: OPEN_ITEM, icon: 'arrow.up.forward.app', onPress: open },
      {
        key: 'correct',
        title: CORRECT_ITEM,
        icon: 'slider.horizontal.3',
        onPress: () => router.push(correctionHref(summary.id)),
      },
    ],
    [open, router, summary.id],
  );
  const accessibility = useMemo(() => menuAccessibility(actions), [actions]);

  return (
    <ContextMenu actions={actions}>
      <Pressable
        testID="review-item"
        // `role`, not `accessibilityRole`: the link of the context menu passes `role="link"` to
        // the card, and a prop of the card itself wins over it.
        role="button"
        accessibilityLabel={reviewRowLabel(entry)}
        {...accessibility}
        onPress={open}
        onPressIn={() => setPressed(true)}
        onPressOut={() => setPressed(false)}
        // Flattened: the menu's link (a Radix `Slot`) drops a style array.
        style={StyleSheet.flatten([
          styles.card,
          {
            gap: theme.spacing.xs,
            padding: theme.spacing.md,
            minHeight: theme.sizes.target,
            borderRadius: theme.radius.card,
            borderColor: theme.colors.border,
            backgroundColor: pressed ? theme.colors.border : theme.colors.surface,
          },
        ])}
      >
        <View style={[styles.row, { columnGap: theme.spacing.sm, rowGap: theme.spacing.xs }]}>
          {category === null ? null : <CategoryIcon icon={category.icon} colour={category.color} />}
          {path === null ? null : (
            <ThemedText size="caption" weight="semibold" style={styles.shrink}>
              {path}
            </ThemedText>
          )}
          {category !== null && entry.categoryProposed ? (
            <Badge label="Proposée" color="warning" />
          ) : null}
          {standing.pending ? <Badge label="En attente" color="warning" icon="clock" /> : null}
          {standing.failed ? <Badge label="Échec" color="danger" /> : null}
          {standing.unsorted ? <Badge label="À trier" color="textMuted" dashed /> : null}
          {summary.is_private ? (
            <View style={styles.end}>
              <Icon name="lock.fill" label="Privé" />
            </View>
          ) : null}
        </View>
        {others === null ? null : (
          <ThemedText size="caption" color="textMuted">
            {others}
          </ThemedText>
        )}
        <HighlightedTitle title={summary.title} q="" lines={3} />
        <View style={[styles.row, { columnGap: theme.spacing.sm, rowGap: theme.spacing.xs }]}>
          <ThemedText size="caption" color="textMuted" style={styles.shrink}>
            {meta.join(' · ')}
          </ThemedText>
          {entry.contentTypeName !== null && entry.typeProposed ? (
            <Badge label="Proposé" color="warning" />
          ) : null}
        </View>
        {entry.tags.length === 0 ? null : (
          <View style={[styles.row, { gap: theme.spacing.xs }]}>
            {entry.tags.map((tag) => (
              <View
                key={tag.id}
                testID="review-tag"
                style={{
                  paddingHorizontal: theme.spacing.sm,
                  paddingVertical: theme.spacing.xxs,
                  borderRadius: theme.radius.pill,
                  backgroundColor: theme.colors.border,
                }}
              >
                <ThemedText size="caption">{tag.name}</ThemedText>
              </View>
            ))}
          </View>
        )}
      </Pressable>
    </ContextMenu>
  );
});

const styles = StyleSheet.create({
  card: {
    borderWidth: StyleSheet.hairlineWidth,
  },
  row: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  end: {
    marginLeft: 'auto',
  },
  shrink: {
    flexShrink: 1,
  },
});
