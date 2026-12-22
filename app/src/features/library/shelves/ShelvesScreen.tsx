import { Stack } from 'expo-router';
import { useMemo } from 'react';
import { View } from 'react-native';

import { ToSendBlock } from '@/features/capture/ToSendBlock';
import { useUnfolded } from '@/features/classification/tree/useUnfolded';
import { ActiveFilters } from '@/features/library/ActiveFilters';
import { hasFilter, hasSearch } from '@/features/library/filters';
import { ItemList } from '@/features/library/ItemList';
import { LibraryEmpty } from '@/features/library/LibraryEmpty';
import { useLibraryFilters } from '@/features/library/LibraryFilters';
import { OfflineSearchNotice } from '@/features/library/OfflineSearchNotice';
import { useOpenLibrary } from '@/features/library/openLibrary';
import { resultCount } from '@/features/library/resultCount';
import { ALL_ITEMS } from '@/features/library/scope';
import { useList } from '@/features/library/useList';
import { ResyncNotice } from '@/features/offline/ResyncNotice';
import { SyncLine } from '@/features/offline/SyncLine';
import { useCopyGate } from '@/features/offline/useCopyGate';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { ShelvesContent } from './ShelvesContent';
import { useLeavingSearchBar } from './useLeavingSearchBar';
import { useShelves } from './useShelves';

/**
 * The library opens on its shelves (RG-131). While a text is searched, the results of the whole
 * copy take their place in the same list: the shelves are its header, without any row
 * (library-shelves design D4).
 */
export function ShelvesScreen() {
  const theme = useTheme();
  const shelves = useShelves();
  const folding = useUnfolded();
  const openLibrary = useOpenLibrary();
  const { filters, change, clear, searchBar } = useLibraryFilters('search');
  const searching = hasSearch(filters);
  const page = useMemo(() => ({ ...filters, scope: ALL_ITEMS, narrowedTo: null }), [filters]);
  const found = useList(page, { results: true });
  const results = searching ? found : { ...found, rows: [], q: '' };
  const bar = useLeavingSearchBar();
  const gate = useCopyGate(shelves.unavailable || (searching && found.unavailable));
  const content = gate === 'content';

  return (
    <>
      {/* On the first screen of a stack, which has no back button: see `useLeavingSearchBar`. */}
      <Stack.Screen options={{ headerBackButtonMenuEnabled: !bar.applied }} />
      <Stack.SearchBar
        ref={searchBar}
        placeholder="Rechercher"
        placement="stacked"
        autoCapitalize="none"
        hideWhenScrolling={bar.leaves}
        onChangeText={(event) => change({ q: event.nativeEvent.text })}
      />
      <ItemList
        list={results}
        gate={gate}
        of={filters}
        header={
          <View
            style={{
              gap: searching ? theme.spacing.sm : theme.spacing.lg,
              paddingHorizontal: theme.spacing.lg,
            }}
          >
            <SyncLine />
            {content ? <ResyncNotice /> : null}
            {/* Outside the gate: a capture made before the first sync is shown too. */}
            {searching ? null : <ToSendBlock />}
            {content && searching ? (
              <>
                <ActiveFilters of="search" withButton />
                <OfflineSearchNotice />
                {found.narrowed && found.count > 0 ? (
                  <ThemedText size="caption" color="textMuted">
                    {resultCount(found.count)}
                  </ThemedText>
                ) : null}
              </>
            ) : null}
            {content && !searching && shelves.value !== undefined ? (
              <ShelvesContent shelves={shelves.value} folding={folding} onOpen={openLibrary} />
            ) : null}
          </View>
        }
        empty={
          searching ? (
            <LibraryEmpty
              searching
              filtering={hasFilter(filters)}
              emptyCopy={found.emptyCopy}
              onClear={clear}
            />
          ) : null
        }
      />
    </>
  );
}
