import type { Href } from 'expo-router';
import { useEffect, useRef, type ReactNode } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import { alsoIn, alsoInLabel, filingHref } from '@/features/classification';
import { categoryPath, metaParts, standingOf } from '@/features/library/itemText';
import type { FicheEntry } from '@/features/offline/queries';
import { Badge } from '@/ui/Badge';
import { CategoryIcon } from '@/ui/CategoryIcon';
import { Icon } from '@/ui/Icon';
import { Arrival } from '@/ui/motion/Arrival';
import { Entrance } from '@/ui/motion/Entrance';
import { Fold } from '@/ui/motion/Fold';
import { Pressable } from '@/ui/motion/Pressable';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { useLive, type Live } from './live';
import { ItemTitle } from './ItemTitle';
import { headerTexts, pendingLine, readLabel } from './texts';
import { hippoTitleOf } from './titleWrites';

type Props = {
  entry: FicheEntry;
  /** Offline, the item's writes the server has not received: said under the title (G1). */
  showPending: boolean;
  /** Of a fiche in progress, said to VoiceOver with the meta line: how far it is read. */
  percent: Live<number> | null;
  /** Opens a sheet of the fiche, which is not left (design D12). */
  onOpenSheet: (href: Href) => void;
  onLayout?: (event: LayoutChangeEvent) => void;
};

/**
 * What the item is (E1): category path, or « À trier » as its card says (G3, RG-13), and the other
 * categories, title, « site · type · N min », pin and lock, tags, all as they stand with the pending
 * writes (RG-11, RG-50, RG-59, RG-77, RG-102). A touch on the categories opens « Ranger » on them, one
 * on the line of the type opens it on the types (filing-sheet design D1).
 */
export function FicheHeader({ entry, showPending, percent, onOpenSheet, onLayout }: Props) {
  const theme = useTheme();
  const { item, category } = entry;
  const path = categoryPath(category);
  const others = alsoIn(entry.otherCategories);
  const { unsorted } = standingOf(item);
  const meta = metaParts(item, entry.contentTypeName).join(' · ');
  const typeless = item.content_type === null;
  const typeLabel = [headerTexts.type, typeless ? `${meta} · ${headerTexts.chooseType}` : meta];
  /** What is pinned from then on is seen to come. */
  const drawn = useRef(false);
  useEffect(() => {
    drawn.current = true;
  }, []);
  const chooseType = () => onOpenSheet(filingHref(item.id, 'type'));
  const typeText = (
    <ThemedText size="callout" color="textMuted">
      {meta}
      {typeless ? ' · ' : null}
      {typeless ? (
        <ThemedText size="callout" color="accent">
          {headerTexts.chooseType}
        </ThemedText>
      ) : null}
    </ThemedText>
  );
  return (
    <Entrance testID="fiche-header" style={{ gap: theme.spacing.sm }} onLayout={onLayout}>
      {category === null && others === null && !unsorted ? null : (
        <HeaderLine
          label={[
            headerTexts.file,
            path ?? (unsorted ? headerTexts.unsorted : null),
            alsoInLabel(entry.otherCategories),
          ]}
          onPress={() => onOpenSheet(filingHref(item.id))}
        >
          <View style={[styles.row, { gap: theme.spacing.sm }]}>
            {category !== null ? (
              <CategoryIcon icon={category.icon} colour={category.color} />
            ) : unsorted ? (
              <Icon name="tray" />
            ) : null}
            <View style={styles.shrink}>
              {path === null && !unsorted ? null : (
                <ThemedText
                  size="caption"
                  weight="semibold"
                  color={path === null ? 'textMuted' : 'text'}
                >
                  {path ?? headerTexts.unsorted}
                </ThemedText>
              )}
              {others === null ? null : (
                <ThemedText size="caption" color="textMuted">
                  {others}
                </ThemedText>
              )}
            </View>
          </View>
        </HeaderLine>
      )}
      <ItemTitle title={item.title} given={hippoTitleOf(item)} />
      {percent === null ? (
        <HeaderLine label={typeLabel} onPress={chooseType}>
          {typeText}
        </HeaderLine>
      ) : (
        <ReadLine percent={percent} label={typeLabel} onPress={chooseType}>
          {typeText}
        </ReadLine>
      )}
      <Fold open={showPending} gap={theme.spacing.sm}>
        <ThemedText size="caption" color="warning" weight="semibold">
          {pendingLine(entry.pendingCount)}
        </ThemedText>
      </Fold>
      <Fold
        open={item.is_pinned || item.is_private || entry.tags.length > 0}
        gap={theme.spacing.sm}
      >
        <View style={[styles.row, styles.wrap, { gap: theme.spacing.sm }]}>
          {item.is_pinned ? (
            <Arrival plays={() => drawn.current} lands={() => false}>
              <Badge label={headerTexts.pinned} color="accent" icon="pin.fill" />
            </Arrival>
          ) : null}
          {item.is_private ? (
            <Badge label={headerTexts.private} color="textMuted" icon="lock.fill" />
          ) : null}
          {entry.tags.map((tag) => (
            <Badge key={tag.name} label={tag.name} color="textMuted" dashed={tag.id === null} />
          ))}
        </View>
      </Fold>
    </Entrance>
  );
}

type LineProps = {
  /** What VoiceOver reads: the gesture, then what the line shows. */
  label: (string | null | undefined)[];
  onPress: () => void;
  children: ReactNode;
};

/** The same, that also says how far the fiche is read: alone in the header to follow the scroll. */
function ReadLine({ percent, label, ...props }: LineProps & { percent: Live<number> }) {
  const read = useLive(percent);
  return <HeaderLine {...props} label={[...label, readLabel(read)]} />;
}

/** A line of the header that opens a sheet, with its chevron after its text. */
function HeaderLine({ label, onPress, children }: LineProps) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label.filter(Boolean).join(', ')}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        styles.line,
        {
          gap: theme.spacing.xs,
          minHeight: theme.sizes.target,
          borderRadius: theme.radius.control,
          backgroundColor: pressed ? theme.colors.border : 'transparent',
        },
      ]}
    >
      <View style={styles.shrink}>{children}</View>
      <Icon name="chevron.right" />
    </Pressable>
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
  line: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
  },
  shrink: {
    flexShrink: 1,
  },
});
