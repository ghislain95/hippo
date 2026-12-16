import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import { categoryPath, metaParts, standingOf } from '@/features/library/itemText';
import type { FicheEntry } from '@/features/offline/queries';
import { Badge } from '@/ui/Badge';
import { CategoryIcon } from '@/ui/CategoryIcon';
import { Icon } from '@/ui/Icon';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { headerTexts, pendingLine } from './texts';

type Props = {
  entry: FicheEntry;
  /** Offline, the item's writes the server has not received: said under the title (G1). */
  showPending: boolean;
  /** Said to VoiceOver with the meta line: how far the fiche is read. */
  readLabel: string | null;
  onLayout?: (event: LayoutChangeEvent) => void;
};

/**
 * What the item is (E1): category path, or « À trier » as its card says (G3, RG-13), title, « site · type · N min », pin and lock, tags, all
 * as they stand with the pending writes (RG-11, RG-59, RG-77, RG-102).
 */
export function FicheHeader({ entry, showPending, readLabel, onLayout }: Props) {
  const theme = useTheme();
  const { item, category } = entry;
  const path = categoryPath(category);
  const meta = metaParts(item, entry.contentTypeName).join(' · ');
  return (
    <View testID="fiche-header" style={{ gap: theme.spacing.sm }} onLayout={onLayout}>
      {category !== null ? (
        <View style={[styles.row, { gap: theme.spacing.sm }]}>
          <CategoryIcon icon={category.icon} colour={category.color} />
          <ThemedText size="caption" weight="semibold" style={styles.shrink}>
            {path}
          </ThemedText>
        </View>
      ) : standingOf(item).unsorted ? (
        <View style={[styles.row, { gap: theme.spacing.sm }]}>
          <Icon name="tray" />
          <ThemedText size="caption" weight="semibold" color="textMuted">
            {headerTexts.unsorted}
          </ThemedText>
        </View>
      ) : null}
      <ThemedText size="heading" weight="bold" accessibilityRole="header" selectable>
        {item.title}
      </ThemedText>
      <ThemedText
        size="callout"
        color="textMuted"
        accessibilityLabel={readLabel === null ? undefined : `${meta}, ${readLabel}`}
      >
        {meta}
      </ThemedText>
      {showPending ? (
        <ThemedText size="caption" color="warning" weight="semibold">
          {pendingLine(entry.pendingCount)}
        </ThemedText>
      ) : null}
      {item.is_pinned || item.is_private || entry.tags.length > 0 ? (
        <View style={[styles.row, styles.wrap, { gap: theme.spacing.sm }]}>
          {item.is_pinned ? (
            <Badge label={headerTexts.pinned} color="accent" icon="pin.fill" />
          ) : null}
          {item.is_private ? (
            <Badge label={headerTexts.private} color="textMuted" icon="lock.fill" />
          ) : null}
          {entry.tags.map((tag) => (
            <Badge key={tag.name} label={tag.name} color="textMuted" dashed={tag.id === null} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  wrap: {
    flexWrap: 'wrap',
  },
  shrink: {
    flexShrink: 1,
  },
});
