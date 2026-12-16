import { useRouter } from 'expo-router';
import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { LibraryEntry } from '@/features/offline/queries';
import { Badge } from '@/ui/Badge';
import { CategoryIcon } from '@/ui/CategoryIcon';
import { categoryColour } from '@/ui/colour';
import { Icon, type IconName } from '@/ui/Icon';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { HighlightedTitle } from './HighlightedTitle';
import {
  cardLabel,
  categoryPath,
  metaParts,
  percentRead,
  percentText,
  standingOf,
} from './itemText';
import { ProgressBar } from '@/ui/ProgressBar';

type Props = {
  entry: LibraryEntry;
  /** The search whose words are marked in the title. */
  q?: string;
};

const kindIcons: Record<LibraryEntry['summary']['kind'], IconName> = {
  link: 'link',
  image: 'photo',
  note: 'note.text',
};

/** One item of the library, as one button that opens it. Memoised: a list draws many. */
export const ItemCard = memo(function ItemCard({ entry, q = '' }: Props) {
  const theme = useTheme();
  const router = useRouter();
  const { summary, category } = entry;
  const path = categoryPath(category);
  const standing = standingOf(summary);
  const read = summary.read_status === 'read';
  const inProgress = summary.read_status === 'in_progress';
  const meta = metaParts(summary, entry.contentTypeName);
  if (inProgress) {
    meta.push(percentText(summary));
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={cardLabel(entry)}
      onPress={() => router.navigate({ pathname: '/item/[id]', params: { id: summary.id } })}
      style={({ pressed }) => [
        styles.card,
        {
          minHeight: theme.sizes.target,
          borderRadius: theme.radius.card,
          borderColor: theme.colors.border,
          backgroundColor: pressed ? theme.colors.border : theme.colors.surface,
        },
      ]}
    >
      <View style={{ gap: theme.spacing.xs, padding: theme.spacing.md }}>
        <View style={[styles.row, { columnGap: theme.spacing.sm, rowGap: theme.spacing.xs }]}>
          {category === null ? null : <CategoryIcon icon={category.icon} colour={category.color} />}
          {path === null ? null : (
            <ThemedText
              size="caption"
              color={read ? 'textMuted' : 'text'}
              weight="semibold"
              style={styles.shrink}
            >
              {path}
            </ThemedText>
          )}
          {standing.pending ? <Badge label="En attente" color="warning" icon="clock" /> : null}
          {standing.failed ? <Badge label="Échec" color="danger" /> : null}
          {standing.unsorted ? <Badge label="À trier" color="textMuted" dashed /> : null}
          <View style={[styles.row, styles.end, { gap: theme.spacing.sm }]}>
            {summary.is_pinned ? <Icon name="pin.fill" color="accent" label="Épinglé" /> : null}
            {summary.is_private ? <Icon name="lock.fill" label="Privé" /> : null}
            {read ? (
              <View style={[styles.row, { gap: theme.spacing.xxs }]}>
                <ThemedText size="caption" color="textMuted">
                  Lu
                </ThemedText>
                <Icon name="checkmark" />
              </View>
            ) : null}
          </View>
        </View>
        <HighlightedTitle title={summary.title} q={q} muted={read} />
        <View style={[styles.row, styles.start, { gap: theme.spacing.sm }]}>
          <Icon name={kindIcons[summary.kind]} />
          <ThemedText size="caption" color="textMuted" style={styles.shrink}>
            {meta.join(' · ')}
          </ThemedText>
        </View>
      </View>
      {inProgress ? (
        <ProgressBar
          percent={percentRead(summary)}
          colour={categoryColour(category?.color, theme.scheme, theme.colors.accent)}
          height="thinBar"
        />
      ) : null}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  card: {
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
  },
  row: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  start: {
    flexWrap: 'nowrap',
  },
  end: {
    marginLeft: 'auto',
  },
  shrink: {
    flexShrink: 1,
  },
});
