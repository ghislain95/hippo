import { useLayoutEffect, useState } from 'react';
import { View, type ViewStyle } from 'react-native';

import { oneLine } from '@/features/classification/names';
import { WritePending } from '@/features/classification/WritePending';
import { ResyncNotice } from '@/features/offline/ResyncNotice';
import { SyncLineOf, useSaidSync } from '@/features/offline/SyncLine';
import { useCopyGate } from '@/features/offline/useCopyGate';
import { categoryFill } from '@/ui/colour';
import { EntranceScope } from '@/ui/motion/EntranceScope';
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
  const { menu, pending } = usePageMenu(scope);

  // What the copy gave last: a category it no longer holds keeps its name and its colour.
  const [last, setLast] = useState<{ name: string; colour: string } | null>(null);
  if (
    category !== undefined &&
    (category.name !== last?.name || category.display_color !== last.colour)
  ) {
    setLast({ name: category.name, colour: category.display_color });
  }
  const ofCategory = scope.kind === 'category';
  const title = ofCategory && last !== null ? oneLine(last.name) : scopeTitle(scope);
  const colour = ofCategory ? (last?.colour ?? scope.colour) : null;
  const colours = colour === null ? undefined : categoryFill(colour);
  const inset = { paddingHorizontal: theme.spacing.lg };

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
    // The number of a category's page rolls as it first comes.
    <EntranceScope>
      <ItemList
        list={list}
        gate={gate}
        of={page}
        wheel={colours?.on}
        over={
          colour === null ? (
            <ListBar title={title} filterable={content} />
          ) : (
            <CategoryBar title={title} filterable={content} colour={colour} menu={menu} />
          )
        }
        header={
          <View style={{ gap: theme.spacing.sm }}>
            {ofCategory && colours !== undefined ? (
              <CategoryHeader id={scope.id} colours={colours}>
                <View style={inset}>
                  <PageSummary list={list} read={content && list.answered} on={colours.on} />
                </View>
                {large ? null : subcategories}
              </CategoryHeader>
            ) : null}
            <SyncTop content={content} inset={inset} />
            {ofCategory && pending ? (
              <View style={inset}>
                <WritePending pending />
              </View>
            ) : null}
            {/* Wrapped, they have no limit of height: on the page, in its colours. */}
            {large ? subcategories : null}
            {content ? (
              <View style={[inset, { gap: theme.spacing.sm }]}>
                <ActiveFilters of="page" withButton={hasSearch(page)} />
                {hasSearch(page) ? <OfflineSearchNotice /> : null}
                {list.narrowed && list.count > 0 && !ofCategory ? (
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
      <ClosesFromEdge />
    </EntranceScope>
  );
}

/**
 * What the copy is worth, over a list; nothing while there is nothing to say of it, nor any room. Apart
 * from the screen, which is not drawn again after each page of a sync.
 */
function SyncTop({ content, inset }: { content: boolean; inset: ViewStyle }) {
  const theme = useTheme();
  const said = useSaidSync();
  return said === null ? null : (
    <View testID="sync-top" style={[inset, { gap: theme.spacing.sm }]}>
      <SyncLineOf {...said} />
      {content ? <ResyncNotice /> : null}
    </View>
  );
}
