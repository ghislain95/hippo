import { useRouter } from 'expo-router';
import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { HighlightedTitle } from '@/features/library/HighlightedTitle';
import { categoryPath, metaParts, standingOf } from '@/features/library/itemText';
import type { ReviewEntry } from '@/features/offline/queries';
import { Badge } from '@/ui/Badge';
import { CategoryDot } from '@/ui/CategoryDot';
import { Icon } from '@/ui/Icon';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { reviewRowLabel } from './texts';

type Props = {
  entry: ReviewEntry;
};

/**
 * An item filed since the last review (mockup R2, review design D6): its category, title, site
 * and type, tags as chips, a proposed category or type with its badge (warning, as Explorer); one
 * button that opens the item in the tab. Memoised: a first review may list the whole library.
 */
export const ReviewItemRow = memo(function ReviewItemRow({ entry }: Props) {
  const theme = useTheme();
  const router = useRouter();
  const { summary, category } = entry;
  const path = categoryPath(category);
  const standing = standingOf(summary);
  const meta = metaParts({ ...summary, reading_minutes: null }, entry.contentTypeName);

  return (
    <Pressable
      testID="review-item"
      accessibilityRole="button"
      accessibilityLabel={reviewRowLabel(entry)}
      onPress={() => router.navigate({ pathname: '/item/[id]', params: { id: summary.id } })}
      style={({ pressed }) => [
        styles.card,
        {
          gap: theme.spacing.xs,
          padding: theme.spacing.md,
          minHeight: theme.sizes.target,
          borderRadius: theme.radius.card,
          borderColor: theme.colors.border,
          backgroundColor: pressed ? theme.colors.border : theme.colors.surface,
        },
      ]}
    >
      <View style={[styles.row, { columnGap: theme.spacing.sm, rowGap: theme.spacing.xs }]}>
        {category === null ? null : <CategoryDot colour={category.color} />}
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
      <HighlightedTitle title={summary.title} q="" />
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
