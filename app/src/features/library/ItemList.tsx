import { useCallback, useMemo, useRef, useState, type ReactElement } from 'react';
import {
  RefreshControl,
  StyleSheet,
  View,
  type FlatList,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import Animated from 'react-native-reanimated';

import { useItemDeletion } from '@/features/item-actions/useItemDeletion';
import { useItemRunner } from '@/features/item-actions/useItemRunner';
import { CopyGate } from '@/features/offline/CopyGate';
import type { CopyGateState } from '@/features/offline/useCopyGate';
import { Entrance } from '@/ui/motion/Entrance';
import { Fold } from '@/ui/motion/Fold';
import type { FoldedRow } from '@/ui/motion/foldedRows';
import { useFollowedList } from '@/ui/motion/scroll';
import { useTheme } from '@/ui/theme/useTheme';

import { BackToTop } from './BackToTop';
import { BandTitle } from './BandTitle';
import { FollowedListContext, type ListAround } from './followedList';
import { ItemRow, type RowGestures } from './ItemRow';
import type { ListRow, ShownList } from './useList';
import { usePullToSync } from './usePullToSync';
import { useRowFocus } from './useRowFocus';
import { useShownRows } from './useShownRows';

type Props = {
  list: ShownList;
  gate: CopyGateState;
  /** Above the rows, scrolling with them. */
  header: ReactElement;
  /** Why the list is empty, once it has been read; null when nothing is to be said. */
  empty: ReactElement | null;
  /** What is listed: the list goes back to its top when this changes. */
  of: unknown;
  /** Over the list, under the native bar. It follows its scroll as its header may (`useListAround`). */
  over?: ReactElement;
  /** The colour written on what a pull uncovers, when its header fills it: that of the wheel. */
  wheel?: string;
};

type ShownRow = FoldedRow<ListRow>;

const NO_ROW: ShownRow[] = [];

/** How far the shadow of a row goes, in points: a fold that moves cuts what is further. */
const SHADOW = 16;

/**
 * The items of a list of the library under the titles of their bands, in one `FlatList`: the first
 * subview of its screen, which the large title and the insets follow (library design D6). Titles
 * scroll with the rows: a sticky one would stick behind the translucent bar (library-shelves
 * design D6). What is in its header may move with its scroll (`useListAround`), on the UI thread.
 */
export function ItemList({ list, gate, header, empty, of, over, wheel }: Props) {
  const theme = useTheme();
  const pull = usePullToSync();
  const scroll = useRef<FlatList<ShownRow>>(null);
  const offset = useRef<number | null>(null);
  const { ref, followed } = useFollowedList(scroll);
  const [around] = useState<ListAround>(() => ({
    ...followed,
    scrollBy: (points, between) => {
      const { from, height, window } = placeOf(scroll.current) ?? {
        from: offset.current ?? -followed.bar.get(),
        height: Infinity,
        window: 0,
      };
      let to = from + points;
      if (between !== undefined) {
        const end = Math.max(height + between.bottom - window, -between.bar);
        to = Math.min(Math.max(to, -between.bar), end);
      }
      // Less than a point: it is there already.
      if (Math.abs(to - from) < 1) {
        return false;
      }
      scroll.current?.scrollToOffset({ offset: to, animated: false });
      return true;
    },
  }));
  const { q } = list;
  // Those that left are drawn until they have folded: what is counted or said reads `list.rows`.
  const { rows, onSettled } = useShownRows(list);
  const runItem = useItemRunner();
  const deleteItem = useItemDeletion();
  const focus = useRowFocus(list.rows, of);
  // One for every row, that never changes: only the rows that changed are drawn again.
  const gestures = useMemo<RowGestures>(
    () => ({
      seen: focus.seen,
      run: async (id, action) => {
        focus.acts(id, action.key);
        if (!(await runItem(id, action, { onUndo: () => focus.undone(id) }))) {
          focus.failed(id);
        }
      },
      // Followed once it leaves: its question and its answer may take long, and something else come.
      remove: (id) => deleteItem(id, () => focus.acts(id, 'delete')),
    }),
    [focus, runItem, deleteItem],
  );

  const onScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    offset.current = event.nativeEvent.contentOffset.y;
  }, []);
  const renderItem = useCallback(
    ({ item: { key, item: row, open, appears }, index }: { item: ShownRow; index: number }) => (
      <Fold
        testID="list-fold"
        open={open}
        appears={appears}
        bleed={SHADOW}
        // Between two rows only: the first and the last have the round corners of the card.
        ground={
          row.band !== null || row.first || row.last
            ? undefined
            : {
                marginHorizontal: SHADOW + theme.spacing.lg,
                backgroundColor: theme.colors.surface,
              }
        }
        onSettled={(isOpen) => onSettled(key, isOpen)}
      >
        <Entrance order={index} style={{ paddingHorizontal: theme.spacing.lg }}>
          {row.band === null ? (
            <ItemRow
              entry={row.entry}
              q={q}
              gestures={gestures}
              first={row.first}
              last={row.last}
            />
          ) : (
            <BandTitle band={row.band} />
          )}
        </Entrance>
      </Fold>
    ),
    [theme, q, gestures, onSettled],
  );

  return (
    <FollowedListContext value={around}>
      <Animated.FlatList
        ref={ref}
        testID="library-list"
        style={{ backgroundColor: theme.colors.background }}
        contentContainerStyle={[styles.grow, { paddingBottom: theme.spacing.xl }]}
        contentInsetAdjustmentBehavior="automatic"
        scrollToOverflowEnabled
        onScroll={onScroll}
        scrollEventThrottle={16}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        data={gate === 'content' ? rows : NO_ROW}
        keyExtractor={keyOf}
        renderItem={renderItem}
        onEndReached={list.more}
        onEndReachedThreshold={1}
        refreshing={pull.refreshing}
        onRefresh={pull.onRefresh}
        refreshControl={
          // iOS puts the wheel under the content, which `zIndex` changes (React Native,
          // `RCTPullToRefreshViewComponentView.mm`): a header that fills the pull would hide it.
          <RefreshControl
            refreshing={pull.refreshing}
            onRefresh={pull.onRefresh}
            tintColor={wheel}
            style={wheel === undefined ? undefined : styles.wheel}
          />
        }
        ListHeaderComponent={
          // Without bands, nothing else keeps the first row away from what is above it.
          <View
            testID="list-header"
            style={{ paddingBottom: q === '' || list.rows.length === 0 ? 0 : theme.spacing.lg }}
          >
            {header}
          </View>
        }
        ListEmptyComponent={
          gate !== 'content' ? (
            <CopyGate gate={gate} />
          ) : list.settled ? (
            (empty ?? undefined)
          ) : undefined
        }
      />
      {/* After the list, which the native screen looks for first. */}
      {over}
      {/* The text of the list shown, which keeps the former one until the copy answers: erased while
          the field stays open, the bar is still short when what is listed changes (ListScreen test
          « A search goes back to the top of the bar iOS shows while it is typed »). */}
      <BackToTop list={scroll} offset={offset} of={of} searching={q !== ''} bar={followed.bar} />
    </FollowedListContext>
  );
}

/**
 * Where the list is as iOS counts it, how high its content is and what it is seen through; null before it
 * is laid out. Measured: iOS tells nothing before the first scroll, and the list then starts higher than
 * its bar, by a large title and a search.
 */
function placeOf(list: FlatList<ShownRow> | null) {
  const view = list?.getNativeScrollRef();
  const content = view?.getInnerViewRef()?.getBoundingClientRect();
  if (view == null || content === undefined || content.height === 0) {
    return null;
  }
  const seen = view.getBoundingClientRect();
  return { from: seen.y - content.y, height: content.height, window: seen.height };
}

function keyOf(row: ShownRow): string {
  return row.key;
}

const styles = StyleSheet.create({
  grow: {
    flexGrow: 1,
  },
  wheel: {
    zIndex: 1,
  },
});
