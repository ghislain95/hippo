import { useRouter } from 'expo-router';
import { memo } from 'react';
import { StyleSheet, View } from 'react-native';

import { CoverImage } from '@/features/covers/CoverImage';
import { coverOf } from '@/features/covers/coverOf';
import type { LibraryEntry } from '@/features/offline/queries';
import { CategoryIcon } from '@/ui/CategoryIcon';
import { Icon } from '@/ui/Icon';
import { Pressable } from '@/ui/motion/Pressable';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { HighlightedTitle } from './HighlightedTitle';
import { kindIcons, percentText, rowLabel, rowMeta, standingOf } from './itemText';
import { StandingBadges } from './StandingBadges';

type Props = {
  entry: LibraryEntry;
  /** The search whose words are marked in the title. */
  q: string;
  /** The first row of its surface: its upper corners, and no line above it. */
  first?: boolean;
  /** The last row of its surface: its lower corners. */
  last?: boolean;
};

/**
 * One item of a list of the library, as one button that opens it (library-shelves design D7).
 * Memoised: a list draws many.
 */
export const ItemRow = memo(function ItemRow({ entry, q, first = false, last = false }: Props) {
  const theme = useTheme();
  const router = useRouter();
  const large = useAccessibilityTextSize();
  const { summary, category } = entry;
  const standing = standingOf(summary);
  const badged = standing.pending || standing.failed || standing.unsorted;
  const marks = <Marks summary={summary} />;

  return (
    <Pressable
      testID="item-row"
      accessibilityRole="button"
      accessibilityLabel={rowLabel(entry)}
      onPress={() => router.navigate({ pathname: '/item/[id]', params: { id: summary.id } })}
      // One shadow for its band, whose last row it is: a list may hold the whole library.
      raised={last ? 'row' : undefined}
      style={({ pressed }) => [
        styles.row,
        {
          gap: theme.spacing.md,
          minHeight: theme.sizes.row,
          paddingVertical: theme.spacing.md,
          paddingHorizontal: theme.spacing.lg,
          borderTopWidth: first ? 0 : StyleSheet.hairlineWidth,
          borderTopColor: theme.colors.border,
          borderTopLeftRadius: first ? theme.radius.card : 0,
          borderTopRightRadius: first ? theme.radius.card : 0,
          borderBottomLeftRadius: last ? theme.radius.card : 0,
          borderBottomRightRadius: last ? theme.radius.card : 0,
          backgroundColor: pressed ? theme.colors.border : theme.colors.surface,
        },
      ]}
    >
      {category === null ? (
        <View style={{ padding: large ? 0 : theme.spacing.xs }}>
          <Icon name={kindIcons[summary.kind]} size={large ? 'caption' : 'body'} />
        </View>
      ) : (
        // In its square at any level: a row has one form.
        <CategoryIcon icon={category.icon} colour={category.color} depth={0} />
      )}
      <View testID="row-texts" style={[styles.texts, { gap: theme.spacing.xxs }]}>
        <HighlightedTitle
          title={summary.title}
          q={q}
          lines={2}
          muted={summary.read_status === 'read'}
        />
        <ThemedText size="caption" color="textMuted" numberOfLines={large ? undefined : 1}>
          {rowMeta(entry)}
        </ThemedText>
        {badged || large ? (
          <View style={[styles.line, { gap: theme.spacing.sm, paddingTop: theme.spacing.xxs }]}>
            <StandingBadges standing={standing} />
            {large ? marks : null}
          </View>
        ) : null}
      </View>
      {/* At the largest sizes they would leave the title no room: they are then under it. */}
      {large ? null : <View style={[styles.end, { gap: theme.spacing.xs }]}>{marks}</View>}
      {large ? null : (
        <CoverImage
          id={summary.id}
          cover={coverOf(summary)}
          kind={summary.kind}
          colour={category?.color}
          place="row"
        />
      )}
    </Pressable>
  );
});

/** Where its reading is, then its pin and its lock. */
function Marks({ summary }: { summary: LibraryEntry['summary'] }) {
  const theme = useTheme();
  return (
    <>
      {summary.read_status === 'to_read' ? (
        <View
          accessibilityRole="image"
          accessibilityLabel="À lire"
          style={{
            width: theme.sizes.dot,
            height: theme.sizes.dot,
            borderRadius: theme.radius.pill,
            backgroundColor: theme.colors.signal,
          }}
        />
      ) : null}
      {summary.read_status === 'in_progress' ? (
        <ThemedText size="caption" color="textMuted">
          {percentText(summary)}
        </ThemedText>
      ) : null}
      {summary.read_status === 'read' ? <Icon name="checkmark" label="Lu" /> : null}
      {summary.is_pinned ? <Icon name="pin.fill" color="accent" label="Épinglé" /> : null}
      {summary.is_private ? <Icon name="lock.fill" label="Privé" /> : null}
    </>
  );
}

const styles = StyleSheet.create({
  row: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  texts: {
    flex: 1,
  },
  line: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  end: {
    alignItems: 'center',
  },
});
