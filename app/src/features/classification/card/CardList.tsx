import {
  useCallback,
  useMemo,
  useState,
  type ComponentProps,
  type ReactElement,
  type RefObject,
} from 'react';
import {
  FlatList,
  StyleSheet,
  View,
  type FlatListProps,
  type ListRenderItemInfo,
} from 'react-native';

import type { CategoryNode } from '@/features/offline/categoryTree';
import { Entrance } from '@/ui/motion/Entrance';
import { EntranceScope } from '@/ui/motion/EntranceScope';
import { MakesWay } from '@/ui/motion/MakesWay';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { notFound } from '../filingTexts';
import { useSettledField } from '../useSettledField';
import { cardRows, isPlaceFound, placesOf, type CardRow } from './cardRows';
import type { CardTab } from './cardState';
import { CardSearch } from './CardSearch';
import { FirstLevelRow, PlaceRow } from './PlaceRow';
import { SelfRow } from './SelfRow';
import { useCardList } from './useCardList';

type Props = {
  ref: RefObject<FlatList<CardRow> | null>;
  tree: CategoryNode[];
  /** The category edited; null for a new one. */
  selfId: number | null;
  /** Where it goes: null for the first level, undefined nowhere. */
  parentId: number | null | undefined;
  tab: CardTab;
  search: string;
  onSearch: (text: string) => void;
  onPlace: (parentId: number | null) => void;
  /** Its field is typed in, or no longer. */
  onSearches: (searches: boolean) => void;
  /** The notice over it, which leaves while its field is typed in. */
  noticeHeight: number;
  /** Nothing is chosen while the card is being sent. */
  disabled: boolean;
  /** What is above the list when all of the card scrolls; null when it stays over it. */
  head: ReactElement | null;
  /** « Couleur et icône ». */
  look: ReactElement;
  opensOnSelf: boolean;
  /** What covers its bottom: the button, or the keyboard. */
  coveredBottom: number;
};

const NO_ROWS: CardRow[] = [];
/** A whole window of rows at the first drawing: more, and a long tree would open slowly. */
const FIRST_ROWS = 20;

/**
 * What scrolls in the card (category-card design D3, D7): the places in the order of the shelves, or the
 * colours and the icons. One list for both tabs: what is typed above it when all scrolls is kept from
 * one to the other.
 */
export function CardList({
  ref: list,
  tree,
  selfId,
  parentId,
  tab,
  search,
  onSearch,
  onPlace,
  onSearches,
  noticeHeight,
  disabled,
  head,
  look,
  opensOnSelf,
  coveredBottom,
}: Props) {
  const { colors, radius, spacing } = useTheme();
  const places = useMemo(() => placesOf(selfId, tree), [selfId, tree]);
  const rows = useMemo(() => cardRows(places, parentId, search), [places, parentId, search]);
  const searches = search.trim() !== '';
  const { settle, onFocus, onChangeText } = useSettledField(onSearch);
  const { top, field, ways, ground, way, minHeight, choose, focus, onRowHeight, handlers } =
    useCardList({
      list,
      places,
      rows,
      searches,
      tab,
      scrolls: head !== null,
      opensOnSelf,
      coveredBottom,
      noticeHeight,
      onPlace,
      onSearches,
      onChosen: settle,
    });

  /** What the card opened on is simply there; what a tab brings enters. */
  const [opened, setOpened] = useState<CardTab | null>(tab);
  if (opened !== null && opened !== tab) {
    setOpened(null);
  }

  const last = rows.length - 1;
  const renderItem = useCallback(
    ({ item, index }: ListRenderItemInfo<CardRow>) => (
      <MakesWay
        way={ways.get(item.key) ?? null}
        pace={item.kind === 'self' ? 'sheet' : 'makeWay'}
        onLayout={({ nativeEvent }) => onRowHeight(item.key, nativeEvent.layout.height)}
        style={[
          styles.row,
          { marginHorizontal: spacing.lg, borderTopColor: colors.border },
          index === 0
            ? { borderTopLeftRadius: radius.card, borderTopRightRadius: radius.card }
            : styles.line,
          index === last && {
            borderBottomLeftRadius: radius.card,
            borderBottomRightRadius: radius.card,
          },
        ]}
      >
        {item.kind === 'self' ? (
          <SelfRow depth={item.depth} />
        ) : item.kind === 'first' ? (
          <FirstLevelRow chosen={item.chosen} disabled={disabled} onChoose={choose} />
        ) : (
          <PlaceRow
            place={item.place}
            found={item.found}
            chosen={item.chosen}
            disabled={disabled}
            onChoose={choose}
          />
        )}
      </MakesWay>
    ),
    [choose, colors.border, disabled, last, onRowHeight, radius.card, spacing.lg, ways],
  );

  return (
    <MakesWay way={way} pace="makeWay" style={styles.list}>
      <FlatList
        ref={list}
        testID="category-card"
        style={{ backgroundColor: colors.background }}
        data={tab === 'place' ? rows : NO_ROWS}
        keyExtractor={keyOf}
        renderItem={renderItem}
        CellRendererComponent={Cell}
        initialNumToRender={FIRST_ROWS}
        {...handlers}
        ListHeaderComponent={
          <View ref={top} collapsable={false}>
            {head}
            {tab === 'place' ? (
              <View
                ref={field}
                testID="card-search"
                collapsable={false}
                style={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.md }}
              >
                <CardSearch
                  value={search}
                  onChange={onChangeText}
                  onFocus={onFocus}
                  onFocused={focus}
                  editable={!disabled}
                />
              </View>
            ) : (
              <EntranceScope plays={opened === null}>
                <Entrance style={{ paddingHorizontal: spacing.lg }}>{look}</Entrance>
              </EntranceScope>
            )}
            {ground === null ? null : (
              // Under the rows that slide: between two of them, their surface, not the page.
              <View
                testID="card-ground"
                pointerEvents="none"
                style={[
                  styles.ground,
                  {
                    left: spacing.lg,
                    right: spacing.lg,
                    height: ground,
                    borderRadius: radius.card,
                    backgroundColor: colors.surface,
                  },
                ]}
              />
            )}
          </View>
        }
        ListFooterComponent={
          tab === 'place' && searches && !isPlaceFound(places, search) ? (
            <ThemedText color="textMuted" style={{ margin: spacing.lg }}>
              {notFound.category}
            </ThemedText>
          ) : undefined
        }
        // The button says itself how much of it it covers.
        contentInsetAdjustmentBehavior="never"
        automaticallyAdjustsScrollIndicatorInsets={false}
        contentContainerStyle={{
          minHeight,
          paddingBottom: coveredBottom + spacing.lg,
        }}
        scrollIndicatorInsets={{ bottom: coveredBottom }}
        keyboardDismissMode="interactive"
        keyboardShouldPersistTaps="handled"
      />
    </MakesWay>
  );
}

const keyOf = (row: CardRow) => row.key;

type CellProps = ComponentProps<NonNullable<FlatListProps<CardRow>['CellRendererComponent']>>;

/** The category goes over the rows it passes: under them, one would not see it go to its place. */
function Cell({ item, style, children, onLayout, onFocusCapture }: CellProps) {
  return (
    <View
      onLayout={onLayout}
      onFocusCapture={onFocusCapture}
      style={[style, item.kind === 'self' ? styles.over : null]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    flex: 1,
  },
  row: {
    overflow: 'hidden',
  },
  over: {
    zIndex: 1,
  },
  ground: {
    position: 'absolute',
    top: '100%',
  },
  line: {
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
