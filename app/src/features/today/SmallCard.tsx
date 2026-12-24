import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { CoverImage } from '@/features/covers/CoverImage';
import { coverOf } from '@/features/covers/coverOf';
import { HighlightedTitle } from '@/features/library/HighlightedTitle';
import {
  categoryPath,
  kindIcons,
  metaParts,
  percentText,
  standingOf,
} from '@/features/library/itemText';
import { StandingBadges } from '@/features/library/StandingBadges';
import type { LibraryEntry } from '@/features/offline/queries';
import { CategoryIcon } from '@/ui/CategoryIcon';
import { Icon } from '@/ui/Icon';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

type Props = { entry: LibraryEntry };

/**
 * The inside of a small card of Aujourd'hui (« À lire », « Remonté à la surface »): what the item is,
 * its cover beside its title. It draws only; the card around it says how it is touched.
 */
export function SmallCard({
  entry,
  children,
}: Props & { /** Under the title. */ children?: ReactNode }) {
  const theme = useTheme();
  const large = useAccessibilityTextSize();
  const { summary, category } = entry;
  return (
    <View style={{ gap: theme.spacing.xs, padding: theme.spacing.md }}>
      <FilingLine entry={entry} />
      <View style={[styles.beside, { gap: theme.spacing.md }]}>
        <View style={[styles.texts, { gap: theme.spacing.xs }]}>
          <HighlightedTitle
            title={summary.title}
            q=""
            lines={3}
            muted={summary.read_status === 'read'}
          />
          {children}
          <NatureLine entry={entry} />
        </View>
        {/* At the largest sizes it would leave the title no room. */}
        {large ? null : (
          <CoverImage
            id={summary.id}
            cover={coverOf(summary)}
            kind={summary.kind}
            colour={category?.color}
            place="card"
          />
        )}
      </View>
    </View>
  );
}

/** Where the item is filed, its badges, its pin, its lock, and whether it is read. */
export function FilingLine({ entry: { summary, category } }: Props) {
  const theme = useTheme();
  const path = categoryPath(category);
  const read = summary.read_status === 'read';
  return (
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
      <StandingBadges standing={standingOf(summary)} />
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
  );
}

/** The kind of the item, its site, its type, its minutes, and how much of it is read. */
export function NatureLine({ entry: { summary, contentTypeName } }: Props) {
  const theme = useTheme();
  const meta = metaParts(summary, contentTypeName);
  if (summary.read_status === 'in_progress') {
    meta.push(percentText(summary));
  }
  return (
    <View style={[styles.row, styles.start, { gap: theme.spacing.sm }]}>
      <Icon name={kindIcons[summary.kind]} />
      <ThemedText size="caption" color="textMuted" style={styles.shrink}>
        {meta.join(' · ')}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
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
  beside: {
    alignItems: 'flex-start',
    flexDirection: 'row',
  },
  texts: {
    flex: 1,
  },
  shrink: {
    flexShrink: 1,
  },
});
