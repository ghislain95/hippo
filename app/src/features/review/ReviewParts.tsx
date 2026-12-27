import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { alsoIn } from '@/features/classification';
import { categoryPath, metaParts, standingOf } from '@/features/library/itemText';
import type { ReviewEntry } from '@/features/offline/queries';
import { Badge } from '@/ui/Badge';
import { CategoryIcon } from '@/ui/CategoryIcon';
import { Icon } from '@/ui/Icon';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { usePillRadius } from '@/ui/usePillRadius';

type Props = { entry: ReviewEntry };

/**
 * Where an item of the review is filed: its category with its path, its states and the lock, then its
 * other categories. The same on its row and on its card; `children` are badges of one of them, and
 * `othersLines` the most lines of the other categories.
 */
export function ReviewFiling({
  entry,
  othersLines,
  children,
}: Props & { othersLines?: number; children?: ReactNode }) {
  const theme = useTheme();
  const { summary, category } = entry;
  const path = categoryPath(category);
  const others = alsoIn(entry.otherCategories);
  const standing = standingOf(summary);
  return (
    <>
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
        {children}
        {summary.is_private ? (
          <View style={styles.end}>
            <Icon name="lock.fill" label="Privé" />
          </View>
        ) : null}
      </View>
      {others === null ? null : (
        <ThemedText size="caption" color="textMuted" numberOfLines={othersLines}>
          {others}
        </ThemedText>
      )}
    </>
  );
}

/** « helm.sh · Tuto », with « Proposé » when the type is. */
export function ReviewMeta({ entry }: Props) {
  const theme = useTheme();
  const meta = metaParts({ ...entry.summary, reading_minutes: null }, entry.contentTypeName);
  return (
    <View style={[styles.row, { columnGap: theme.spacing.sm, rowGap: theme.spacing.xs }]}>
      <ThemedText size="caption" color="textMuted" style={styles.shrink}>
        {meta.join(' · ')}
      </ThemedText>
      {entry.contentTypeName !== null && entry.typeProposed ? (
        <Badge label="Proposé" color="warning" />
      ) : null}
    </View>
  );
}

/** The tags of an item as chips; nothing without any. */
export function ReviewTags({ entry }: Props) {
  const theme = useTheme();
  const borderRadius = usePillRadius();
  return entry.tags.length === 0 ? null : (
    <View style={[styles.row, { gap: theme.spacing.xs }]}>
      {entry.tags.map((tag) => (
        <View
          key={tag.id}
          testID="review-tag"
          style={{
            paddingHorizontal: theme.spacing.sm,
            paddingVertical: theme.spacing.xxs,
            borderRadius,
            backgroundColor: theme.colors.border,
          }}
        >
          <ThemedText size="caption">{tag.name}</ThemedText>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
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
