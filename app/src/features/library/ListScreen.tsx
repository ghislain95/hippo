import { useLayoutEffect, useState } from 'react';
import { View } from 'react-native';

import { oneLine } from '@/features/classification/names';
import { WritePending } from '@/features/classification/WritePending';
import { useCopyGate } from '@/features/offline/useCopyGate';
import { categoryFill } from '@/ui/colour';
import { EntranceScope } from '@/ui/motion/EntranceScope';
import { Fold } from '@/ui/motion/Fold';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { ClosesFromEdge } from '@/ui/zoom';

import { ActiveFilters } from './ActiveFilters';
import { hasFilter, hasSearch } from './filters';
import { ItemList } from './ItemList';
import { LibraryEmpty } from './LibraryEmpty';
import { ListBar } from './ListBar';
import { useLibraryFilters, useListPage } from './LibraryFilters';
import { OfflineSearchNotice } from './OfflineSearchNotice';
import { CategoryBar } from './page/CategoryBar';
import { CategoryHeader } from './page/CategoryHeader';
import { usePageMenu } from './page/usePageMenu';
import { PageSummary } from './PageSummary';
import { resultCount } from './resultCount';
import { scopeTitle } from './scope';
import { SubcategoryRow } from './SubcategoryRow';
import { SyncTop } from './SyncTop';
import { useList } from './useList';

/**
 * A list of the library, over its first screen: what it was opened on is its title, and a category
 * has its page, which opens on a header in its colour (RG-131, library-shelves design D1 to D6,
 * library-tiles design D4).
 */
export function ListScreen() {
  const theme = useTheme();
  const large = useAccessibilityTextSize();
  const { page, narrow, take } = useListPage();
  // Before anything is drawn: what was left of another list is never seen.
  useLayoutEffect(take, [take]);
  const { clear } = useLibraryFilters('page');
  const list = useList(page);
  const gate = useCopyGate(list.unavailable);
  const content = gate === 'content';
  const { scope } = page;
  const category = list.category?.category;
  const { menu, name, pending } = usePageMenu(scope);

  // What the copy gave last: a category it no longer holds keeps its colour, as its name.
  const [lastColour, setLastColour] = useState<string | null>(null);
  if (category !== undefined && category.display_color !== lastColour) {
    setLastColour(category.display_color);
  }
  const ofCategory = scope.kind === 'category';
  const title = name === null ? scopeTitle(scope) : oneLine(name);
  const colour = ofCategory ? (lastColour ?? scope.colour) : null;
  const colours = colour === null ? undefined : categoryFill(colour);
  const inset = { paddingHorizontal: theme.spacing.lg };
  const gap = theme.spacing.sm;
  const counted = list.narrowed && list.count > 0 && !ofCategory;

  const subcategories =
    content && category !== undefined && category.subcategories.length > 0 ? (
      <SubcategoryRow
        category={category}
        selected={list.narrowedTo}
        onSelect={narrow}
        over={large ? undefined : colours}
      />
    ) : null;

  return (
    // The first rows enter as they are first read.
    <EntranceScope>
      <ItemList
        list={list}
        gate={gate}
        of={page}
        wheel={colours?.on}
        over={
          colour === null ? (
            <ListBar title={title} filterable={content} menu={menu} />
          ) : (
            <CategoryBar title={title} filterable={content} colour={colour} menu={menu} />
          )
        }
        header={
          // The number of a category's page rolls as it first comes.
          <EntranceScope>
            <View style={{ gap }}>
              {ofCategory && colours !== undefined ? (
                <CategoryHeader id={scope.id} colours={colours}>
                  <View style={inset}>
                    <PageSummary list={list} read={content && list.answered} on={colours.on} />
                  </View>
                  {large ? null : subcategories}
                </CategoryHeader>
              ) : null}
              <SyncTop content={content} gap={gap} style={inset} />
              <Fold open={pending} gap={gap} style={inset}>
                <WritePending pending={pending} />
              </Fold>
              {/* Wrapped, they have no limit of height: on the page, in its colours. */}
              {large ? subcategories : null}
              {content ? (
                <View style={[inset, { gap }]}>
                  <ActiveFilters of="page" withButton={hasSearch(page)} gap={gap} />
                  {hasSearch(page) ? <OfflineSearchNotice gap={gap} /> : null}
                  <Fold open={counted} gap={gap}>
                    <ThemedText size="caption" color="textMuted">
                      {resultCount(list.count)}
                    </ThemedText>
                  </Fold>
                </View>
              ) : null}
            </View>
          </EntranceScope>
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
      <ClosesFromEdge />
    </EntranceScope>
  );
}
