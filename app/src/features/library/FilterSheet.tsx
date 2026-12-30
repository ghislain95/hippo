import { Stack, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { FlatList, View } from 'react-native';

import { oneLine } from '@/features/classification/names';
import { CopyGate } from '@/features/offline/CopyGate';
import { CategoryIcon } from '@/ui/CategoryIcon';
import { ChoiceRow } from '@/ui/ChoiceRow';
import { HeaderButton } from '@/ui/HeaderButton';
import { Entrance } from '@/ui/motion/Entrance';
import { EntranceScope } from '@/ui/motion/EntranceScope';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { ValueRow } from '@/ui/ValueRow';

import { BackToTop } from './BackToTop';
import { NO_FILTER, READ_STATUSES, type LibraryFilterState } from './filters';
import { useLibraryFilters, useListPage, type FiltersOf } from './LibraryFilters';
import { ALL_ITEMS, offeredBy, type Offered } from './scope';
import { useFilterChoices, type FilterChoice, type FilterKind } from './useFilterChoices';

type Props = {
  of: FiltersOf;
};

const TITLE = 'Filtrer';

const titles: Record<FilterKind, string> = {
  category: 'Catégorie',
  type: 'Type',
  tags: 'Tags',
};

const nothing: Record<FilterKind, string> = {
  category: 'Aucune catégorie',
  type: 'Aucun type',
  tags: 'Aucun tag',
};

/** A row of the sheet: a filter to check, a value with its choices, or one of these choices. */
type SheetRow =
  | { key: string; toggle: { label: string; selected: boolean; next: Partial<LibraryFilterState> } }
  | { key: FilterKind; value: string; first: boolean }
  | { key: string; choice: FilterChoice };

function firstStep(filters: LibraryFilterState, offered: Offered): SheetRow[] {
  const { pinned, readStatus, unsorted, category, type, tags } = filters;
  const toggles: SheetRow[] = [
    ...(offered.pinned
      ? [
          {
            key: 'pinned',
            toggle: { label: 'Épinglés', selected: pinned, next: { pinned: !pinned } },
          },
        ]
      : []),
    ...(offered.readStatus
      ? READ_STATUSES.map(({ status, label }) => {
          const selected = readStatus === status;
          return {
            key: status,
            toggle: { label, selected, next: { readStatus: selected ? null : status } },
          };
        })
      : []),
    ...(offered.unsorted
      ? [
          {
            key: 'unsorted',
            toggle: { label: 'À trier', selected: unsorted, next: { unsorted: !unsorted } },
          },
        ]
      : []),
  ];
  const values: [FilterKind, boolean, string][] = [
    ['category', offered.category, category?.name ?? 'Toutes'],
    ['type', offered.type, type?.name ?? 'Tous'],
    ['tags', offered.tags, tags.map((tag) => tag.name).join(', ') || 'Aucun'],
  ];
  return [
    ...toggles,
    ...values
      .filter(([, shown]) => shown)
      .map(([key, , value], index) => ({ key, value: oneLine(value), first: index === 0 })),
  ];
}

/**
 * « Filtrer », the filters of a list in steps inside one sheet (library-shelves design D5): what can be
 * checked, then the category, the type and the tags, each opening its choices. A choice applies at
 * once. What the list already names is not offered.
 */
export function FilterSheet({ of }: Props) {
  const theme = useTheme();
  const router = useRouter();
  const { filters, change } = useLibraryFilters(of);
  const { page } = useListPage();
  const offered = offeredBy(of === 'page' ? page.scope : ALL_ITEMS);
  const [step, setStep] = useState<FilterKind | null>(null);
  /** The rows of another step are about to be drawn: they enter, those a scroll draws later do not. */
  const [turned, setTurned] = useState(false);
  const goTo = (next: FilterKind | null) => {
    setStep(next);
    setTurned(true);
  };
  const choices = useFilterChoices(step);
  const list = useRef<FlatList<SheetRow>>(null);
  const offset = useRef<number | null>(null);

  // While the choices of a step are read, the answer kept is that of the step before.
  const read = choices.answered ? (choices.value ?? []) : [];
  const rows: SheetRow[] =
    step === null
      ? firstStep(filters, offered)
      : read
          .filter((choice) => step !== 'tags' || choice.key !== `tag-${offered.exceptTag}`)
          .map((choice) => ({ key: choice.key, choice }));

  const renderRow = (row: SheetRow) => {
    if ('toggle' in row) {
      const { label, selected, next } = row.toggle;
      return <ChoiceRow label={label} selected={selected} onPress={() => change(next)} />;
    }
    if ('choice' in row) {
      const { choice } = row;
      return (
        <ChoiceRow
          label={oneLine(choice.name)}
          count={choice.count}
          selected={choice.selected(filters)}
          depth={choice.depth}
          place={choice.place}
          leading={
            choice.drawn === undefined ? undefined : (
              <CategoryIcon {...choice.drawn} depth={choice.depth} />
            )
          }
          onPress={() => change(choice.toggled(filters))}
        />
      );
    }
    return (
      <ValueRow
        label={titles[row.key]}
        value={row.value}
        first={row.first}
        onPress={() => goTo(row.key)}
      />
    );
  };

  return (
    <>
      <Stack.Screen
        options={{
          title: step === null ? TITLE : titles[step],
          headerLeft: () =>
            step === null ? (
              <HeaderButton
                label="Effacer"
                onPress={() => change({ ...NO_FILTER, q: filters.q })}
              />
            ) : (
              <HeaderButton label={TITLE} back onPress={() => goTo(null)} />
            ),
          headerRight: () => <HeaderButton label="OK" bold onPress={() => router.back()} />,
        }}
      />
      {/* One list for every step: the insets follow the first subview of the sheet. */}
      <FlatList
        ref={list}
        testID="filter-sheet"
        style={{ backgroundColor: theme.colors.surface }}
        contentContainerStyle={{ paddingBottom: theme.spacing.xl }}
        contentInsetAdjustmentBehavior="automatic"
        scrollToOverflowEnabled
        scrollEventThrottle={16}
        onScroll={(event) => {
          offset.current = event.nativeEvent.contentOffset.y;
        }}
        data={rows}
        keyExtractor={(row) => row.key}
        renderItem={({ item, index }) => (
          // One for each row: the list itself stays the same.
          <EntranceScope plays={turned}>
            <Entrance order={index}>{renderRow(item)}</Entrance>
          </EntranceScope>
        )}
        onContentSizeChange={rows.length === 0 ? undefined : () => setTurned(false)}
        ListEmptyComponent={
          step === null ? undefined : choices.unavailable ? (
            <CopyGate gate="unavailable" />
          ) : choices.settled ? (
            <View style={{ padding: theme.spacing.xl }}>
              <ThemedText color="textMuted">{nothing[step]}</ThemedText>
            </View>
          ) : undefined
        }
      />
      <BackToTop list={list} offset={offset} of={step} />
    </>
  );
}
