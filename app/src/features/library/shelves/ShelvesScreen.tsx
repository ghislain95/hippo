import { Stack } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { View } from 'react-native';

import { ToSendBlock } from '@/features/capture/ToSendBlock';
import { useUnfolded } from '@/features/classification/tree/useUnfolded';
import { useClassificationActions } from '@/features/classification/useClassificationActions';
import { WritePending } from '@/features/classification/WritePending';
import { ActiveFilters } from '@/features/library/ActiveFilters';
import { hasFilter, hasSearch } from '@/features/library/filters';
import { ItemList } from '@/features/library/ItemList';
import { LibraryEmpty } from '@/features/library/LibraryEmpty';
import { useLibraryFilters } from '@/features/library/LibraryFilters';
import { OfflineSearchNotice } from '@/features/library/OfflineSearchNotice';
import { useOpenLibrary } from '@/features/library/openLibrary';
import { resultCount } from '@/features/library/resultCount';
import { ALL_ITEMS } from '@/features/library/scope';
import { SyncTop } from '@/features/library/SyncTop';
import { useList, type ListRow } from '@/features/library/useList';
import { useCopyGate } from '@/features/offline/useCopyGate';
import { EntranceScope } from '@/ui/motion/EntranceScope';
import { Fold } from '@/ui/motion/Fold';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { ElasticShelves, ShelfPart } from './ElasticShelves';
import { ShelvesContent } from './ShelvesContent';
import { Shortcuts } from './Shortcuts';
import { useLandingPlace } from './useLandingPlace';
import { useLeavingSearchBar } from './useLeavingSearchBar';
import { useShelves } from './useShelves';

const NO_ROW: ListRow[] = [];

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
  const results = searching ? found : { ...found, rows: NO_ROW, q: '', asked: '' };
  const bar = useLeavingSearchBar();
  const gate = useCopyGate(shelves.unavailable || (searching && found.unavailable));
  const content = gate === 'content';
  const shown = content && !searching ? shelves.value : undefined;
  const actions = useClassificationActions();
  const landing = useLandingPlace(folding.unfold);
  // Kept by the screen: its number rolls once, whatever is searched after.
  const [seaRead, setSeaRead] = useState(false);
  const onSeaRead = useCallback(() => setSeaRead(true), []);
  const gap = searching ? theme.spacing.sm : theme.spacing.lg;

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
          <View style={{ gap, paddingHorizontal: theme.spacing.lg }}>
            {/* The numbers of the tiles roll as these first come. */}
            <EntranceScope>
              <ElasticShelves still={searching}>
                <ShelfPart testID="shelves-top" style={{ gap }}>
                  <SyncTop content={content} gap={gap} still={folding.still} />
                  {/* Outside the gate: a capture made before the first sync is shown too. */}
                  {searching ? null : <ToSendBlock />}
                  {shown === undefined ? null : (
                    <>
                      <Fold open={actions.pending} gap={gap} still={folding.still}>
                        <WritePending pending={actions.pending} />
                      </Fold>
                      <Shortcuts counts={shown.counts} onOpen={(kind) => openLibrary({ kind })} />
                    </>
                  )}
                </ShelfPart>
                {shown === undefined ? null : (
                  <ShelvesContent
                    shelves={shown}
                    folding={folding}
                    actions={actions}
                    seaRead={seaRead}
                    onSeaRead={onSeaRead}
                    onOpen={openLibrary}
                    landing={landing}
                    gap={gap}
                  />
                )}
              </ElasticShelves>
            </EntranceScope>
            {content && searching ? (
              <>
                <ActiveFilters of="search" withButton gap={gap} />
                <OfflineSearchNotice gap={gap} />
                {found.narrowed && found.count > 0 ? (
                  <ThemedText size="caption" color="textMuted">
                    {resultCount(found.count)}
                  </ThemedText>
                ) : null}
              </>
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
