import { useCallback, useRef, type ReactElement } from 'react';
import {
  RefreshControl,
  StyleSheet,
  View,
  type FlatList,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import Animated from 'react-native-reanimated';

import { CopyGate } from '@/features/offline/CopyGate';
import type { CopyGateState } from '@/features/offline/useCopyGate';
import { useFollowedList } from '@/ui/motion/scroll';
import { useTheme } from '@/ui/theme/useTheme';

import { BackToTop } from './BackToTop';
import { BandTitle } from './BandTitle';
import { FollowedListContext } from './followedList';
import { ItemRow } from './ItemRow';
import type { ListRow, ShownList } from './useList';
import { usePullToSync } from './usePullToSync';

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

/**
 * The items of a list of the library under the titles of their bands, in one `FlatList`: the first
 * subview of its screen, which the large title and the insets follow (library design D6). Titles
 * scroll with the rows: a sticky one would stick behind the translucent bar (library-shelves
 * design D6). What is in its header may move with its scroll (`useListAround`), on the UI thread.
 */
export function ItemList({ list, gate, header, empty, of, over, wheel }: Props) {
  const theme = useTheme();
  const pull = usePullToSync();
  const scroll = useRef<FlatList<ListRow>>(null);
  const offset = useRef<number | null>(null);
  const { ref, followed } = useFollowedList(scroll);
  const { q } = list;

  const onScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    offset.current = event.nativeEvent.contentOffset.y;
  }, []);
  const renderItem = useCallback(
    ({ item: row }: { item: ListRow }) => (
      <View style={{ paddingHorizontal: theme.spacing.lg }}>
        {row.band === null ? (
          <ItemRow entry={row.entry} q={q} first={row.first} last={row.last} />
        ) : (
          <BandTitle band={row.band} />
        )}
      </View>
    ),
    [theme, q],
  );

  return (
    <FollowedListContext value={followed}>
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
        data={gate === 'content' ? list.rows : []}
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

function keyOf(row: ListRow): string {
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
