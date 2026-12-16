import { Stack, useRouter } from 'expo-router';
import { useLayoutEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { oneLine } from '@/features/classification/names';
import { ResyncNotice } from '@/features/offline/ResyncNotice';
import { SyncLine } from '@/features/offline/SyncLine';
import { useCopyGate } from '@/features/offline/useCopyGate';
import { HeaderButton } from '@/ui/HeaderButton';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { ActiveFilters } from './ActiveFilters';
import { hasFilter, hasSearch } from './filters';
import { ItemList } from './ItemList';
import { LibraryEmpty } from './LibraryEmpty';
import { useLibraryFilters, useListPage } from './LibraryFilters';
import { OfflineSearchNotice } from './OfflineSearchNotice';
import { PageSummary } from './PageSummary';
import { resultCount } from './resultCount';
import { scopeTitle } from './scope';
import { SubcategoryRow } from './SubcategoryRow';
import { useList } from './useList';

/**
 * A list of the library, over its first screen: what it was opened on is its title, and a category
 * has its page (RG-131, library-shelves design D1 to D6).
 */
export function ListScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { page, narrow, take } = useListPage();
  // Before anything is drawn: what was left of another list is never seen.
  useLayoutEffect(take, [take]);
  const { change, clear, searchBar } = useLibraryFilters('page');
  const list = useList(page);
  const gate = useCopyGate(list.unavailable);
  const content = gate === 'content';
  const { scope } = page;
  const category = list.category?.category;

  // The name the copy gave last: a category it no longer holds keeps it.
  const [name, setName] = useState<string | null>(null);
  if (category !== undefined && category.name !== name) {
    setName(category.name);
  }
  const title = scope.kind === 'category' && name !== null ? oneLine(name) : scopeTitle(scope);
  const inset = { paddingHorizontal: theme.spacing.lg };

  return (
    <>
      <Stack.Screen
        options={{
          title,
          headerRight: () => (
            <View style={styles.buttons}>
              <HeaderButton
                label="Capturer"
                icon="plus"
                onPress={() => router.navigate('/capture')}
              />
              {content ? (
                <HeaderButton
                  label="Filtrer"
                  icon="line.3.horizontal.decrease"
                  onPress={() => router.navigate({ pathname: '/filter', params: { of: 'page' } })}
                />
              ) : null}
            </View>
          ),
        }}
      />
      <Stack.SearchBar
        ref={searchBar}
        placeholder="Rechercher"
        placement="stacked"
        autoCapitalize="none"
        hideWhenScrolling
        onChangeText={(event) => change({ q: event.nativeEvent.text })}
      />
      <ItemList
        list={list}
        gate={gate}
        of={page}
        header={
          <View style={{ gap: theme.spacing.sm }}>
            <View style={[inset, { gap: theme.spacing.sm }]}>
              {content && scope.kind === 'category' ? <PageSummary list={list} /> : null}
              <SyncLine />
              {content ? <ResyncNotice /> : null}
            </View>
            {content && category !== undefined && category.subcategories.length > 0 ? (
              <SubcategoryRow category={category} selected={list.narrowedTo} onSelect={narrow} />
            ) : null}
            {content ? (
              <View style={[inset, { gap: theme.spacing.sm }]}>
                <ActiveFilters of="page" withButton={hasSearch(page)} />
                {hasSearch(page) ? <OfflineSearchNotice /> : null}
                {list.narrowed && list.count > 0 && scope.kind !== 'category' ? (
                  <ThemedText size="caption" color="textMuted">
                    {resultCount(list.count)}
                  </ThemedText>
                ) : null}
              </View>
            ) : null}
          </View>
        }
        empty={
          <LibraryEmpty
            searching={hasSearch(page)}
            filtering={hasFilter(page)}
            emptyCopy={list.emptyCopy}
            onClear={clear}
          />
        }
      />
    </>
  );
}

const styles = StyleSheet.create({
  buttons: {
    flexDirection: 'row',
  },
});
