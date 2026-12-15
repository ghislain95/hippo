import { Stack } from 'expo-router';
import { useCallback, useRef } from 'react';
import {
  FlatList,
  StyleSheet,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';

import { ToSendBlock } from '@/features/capture/ToSendBlock';
import { CopyGate } from '@/features/offline/CopyGate';
import type { LibraryEntry } from '@/features/offline/queries';
import { ResyncNotice } from '@/features/offline/ResyncNotice';
import { SyncLine } from '@/features/offline/SyncLine';
import { useCopyGate } from '@/features/offline/useCopyGate';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { BackToTop } from './BackToTop';
import { FilterChips } from './FilterChips';
import { hasFilter, hasSearch } from './filters';
import { ItemCard } from './ItemCard';
import { LibraryEmpty } from './LibraryEmpty';
import { useLibraryFilters } from './LibraryFilters';
import { OfflineSearchNotice } from './OfflineSearchNotice';
import { useLibrary } from './useLibrary';
import { usePullToSync } from './usePullToSync';

/** Bibliothèque: every item of the copy as a card, its search and its filters (RG-96, RG-97). */
export function LibraryScreen() {
  const theme = useTheme();
  const { filters, change, searchBar } = useLibraryFilters();
  const library = useLibrary(filters);
  const gate = useCopyGate(library.unavailable);
  const pull = usePullToSync();
  const { q } = library;
  const list = useRef<FlatList<LibraryEntry>>(null);
  const offset = useRef<number | null>(null);

  const onScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    offset.current = event.nativeEvent.contentOffset.y;
  }, []);

  const onChangeText = useCallback(
    (event: { nativeEvent: { text: string } }) => change({ q: event.nativeEvent.text }),
    [change],
  );
  const renderItem = useCallback(
    ({ item }: { item: LibraryEntry }) => (
      <View style={{ paddingHorizontal: theme.spacing.lg, paddingBottom: theme.spacing.md }}>
        <ItemCard entry={item} q={q} />
      </View>
    ),
    [theme, q],
  );

  const content = gate === 'content';
  return (
    <>
      <Stack.SearchBar
        ref={searchBar}
        placeholder="Rechercher"
        placement="stacked"
        autoCapitalize="none"
        hideWhenScrolling={false}
        onChangeText={onChangeText}
      />
      {/* The first subview of the screen: the large title and the insets follow it (design D6). */}
      <FlatList
        ref={list}
        testID="library-list"
        style={{ backgroundColor: theme.colors.background }}
        contentContainerStyle={[styles.grow, { paddingBottom: theme.spacing.xl }]}
        contentInsetAdjustmentBehavior="automatic"
        scrollToOverflowEnabled
        onScroll={onScroll}
        scrollEventThrottle={16}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        data={content ? library.entries : []}
        keyExtractor={keyOf}
        renderItem={renderItem}
        onEndReached={library.more}
        onEndReachedThreshold={1}
        refreshing={pull.refreshing}
        onRefresh={pull.onRefresh}
        ListHeaderComponent={
          <View style={{ gap: theme.spacing.sm, paddingBottom: theme.spacing.sm }}>
            <View style={{ gap: theme.spacing.sm, paddingHorizontal: theme.spacing.lg }}>
              <SyncLine />
              {content ? <ResyncNotice /> : null}
            </View>
            {content ? <FilterChips /> : null}
            {content ? (
              <View style={{ gap: theme.spacing.sm, paddingHorizontal: theme.spacing.lg }}>
                {hasSearch(filters) ? <OfflineSearchNotice /> : null}
                {library.count ? (
                  <ThemedText size="caption" color="textMuted">
                    {library.count === 1 ? '1 résultat' : `${library.count} résultats`}
                  </ThemedText>
                ) : null}
              </View>
            ) : null}
            {hasSearch(filters) || hasFilter(filters) ? null : (
              <View style={{ paddingHorizontal: theme.spacing.lg }}>
                <ToSendBlock />
              </View>
            )}
          </View>
        }
        ListEmptyComponent={
          gate !== 'content' ? (
            <CopyGate gate={gate} />
          ) : library.settled ? (
            <LibraryEmpty searching={hasSearch(filters)} filtering={hasFilter(filters)} />
          ) : undefined
        }
      />
      <BackToTop list={list} offset={offset} of={filters} />
    </>
  );
}

function keyOf(entry: LibraryEntry): string {
  return entry.summary.id;
}

const styles = StyleSheet.create({
  grow: {
    flexGrow: 1,
  },
});
