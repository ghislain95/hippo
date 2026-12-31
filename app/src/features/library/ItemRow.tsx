import { useRouter } from 'expo-router';
import { memo, useCallback, useMemo, useState } from 'react';
import { StyleSheet, View, type ViewInstance } from 'react-native';

import { useArrivals } from '@/features/classification/useArrivals';
import { CoverImage } from '@/features/covers/CoverImage';
import { coverOf } from '@/features/covers/coverOf';
import {
  cardMenu,
  deleteAction,
  itemActions,
  type ItemAction,
} from '@/features/item-actions/itemActions';
import type { LibraryEntry } from '@/features/offline/queries';
import { isRead, placeKept } from '@/features/offline/reading';
import { useSyncSelector } from '@/features/offline/useSyncState';
import { CategoryIcon } from '@/ui/CategoryIcon';
import { ContextMenu } from '@/ui/ContextMenu';
import { Icon } from '@/ui/Icon';
import { menuAccessibility } from '@/ui/menuAccessibility';
import { Arrival } from '@/ui/motion/Arrival';
import { Pressable } from '@/ui/motion/Pressable';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { HighlightedTitle } from './HighlightedTitle';
import { kindIcons, percentText, rowLabel, rowMeta, standingOf } from './itemText';
import { StandingBadges } from './StandingBadges';

/** What the rows of a list are given: the same object for all of them, that never changes. */
export type RowGestures = {
  run: (id: string, action: ItemAction) => Promise<void>;
  /** Asks, then deletes the item (RG-79). */
  remove: (id: string) => Promise<void>;
  /** Told the view of each row drawn, for the focus of VoiceOver; what it gives is called once it is not. */
  seen: (id: string, view: ViewInstance) => () => void;
};

type Props = {
  entry: LibraryEntry;
  /** The search whose words are marked in the title. */
  q: string;
  gestures: RowGestures;
  /** The first row of its surface: its upper corners, and no line above it. */
  first?: boolean;
  /** The last row of its surface: its lower corners. */
  last?: boolean;
};

/**
 * One item of a list of the library, as one button that opens it (library-shelves design D7). A long
 * press or VoiceOver gives every action (RG-137, signs-and-gestures design D5). Memoised: a list draws
 * many.
 */
export const ItemRow = memo(function ItemRow({
  entry,
  q,
  gestures,
  first = false,
  last = false,
}: Props) {
  const theme = useTheme();
  const router = useRouter();
  const large = useAccessibilityTextSize();
  const { summary, category } = entry;
  const { id } = summary;
  const { run, remove, seen } = gestures;
  const offline = useSyncSelector((state) => state.kind === 'offline');
  // A plain style for the menu's link (`ContextMenu`): the pressed look by hand.
  const [pressed, setPressed] = useState(false);
  const setView = useCallback(
    (view: ViewInstance | null) => (view === null ? undefined : seen(id, view)),
    [id, seen],
  );
  const open = useCallback(
    () => router.navigate({ pathname: '/item/[id]', params: { id } }),
    [id, router],
  );
  const menu = useMemo(
    () => [
      ...cardMenu(itemActions(summary), { open, run: (action) => void run(id, action) }),
      ...deleteAction(summary, { offline, onPress: () => void remove(id) }),
    ],
    [summary, id, offline, open, remove, run],
  );
  const standing = standingOf(summary);
  const badged = standing.pending || standing.failed || standing.unsorted;
  const marks = <Marks summary={summary} />;

  return (
    <ContextMenu actions={menu}>
      <Pressable
        ref={setView}
        testID="item-row"
        // `role`, as on the shelves (ShelfRow): it wins over the link's `role="link"`.
        role="button"
        accessibilityLabel={rowLabel(entry)}
        // VoiceOver opens it by activating it: « Ouvrir » is the menu's only.
        {...menuAccessibility(menu.slice(1))}
        onPress={open}
        onPressIn={() => setPressed(true)}
        onPressOut={() => setPressed(false)}
        // One shadow for its band, whose last row it is: a list may hold the whole library.
        raised={last ? 'row' : undefined}
        style={StyleSheet.flatten([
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
        ])}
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
          <HighlightedTitle title={summary.title} q={q} lines={2} muted={isRead(summary)} />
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
    </ContextMenu>
  );
});

/** Where its reading is, then its pin and its lock: one that comes while the row is there grows into it. */
function Marks({ summary }: { summary: LibraryEntry['summary'] }) {
  const theme = useTheme();
  const arrivals = useArrivals();
  return (
    <>
      {summary.read_status === 'to_read' ? (
        <Arrival {...arrivals}>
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
        </Arrival>
      ) : null}
      {placeKept(summary) ? (
        <ThemedText size="caption" color="textMuted">
          {percentText(summary)}
        </ThemedText>
      ) : null}
      {isRead(summary) ? (
        <Arrival {...arrivals}>
          <Icon name="checkmark" label="Lu" />
        </Arrival>
      ) : null}
      {summary.is_pinned ? (
        <Arrival {...arrivals}>
          <Icon name="pin.fill" color="accent" label="Épinglé" />
        </Arrival>
      ) : null}
      {summary.is_private ? (
        <Arrival {...arrivals}>
          <Icon name="lock.fill" label="Privé" />
        </Arrival>
      ) : null}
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
