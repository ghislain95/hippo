import { useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { ScrollView, type ScrollViewInstance } from 'react-native';

import type { components } from '@/api/schema.gen';
import { useTheme } from '@/ui/theme/useTheme';

import { Chip } from './Chip';
import { useLibraryFilters } from './LibraryFilters';
import type { FilterKind } from './filterKind';

type ReadStatus = components['schemas']['ReadStatus'];

type ChipOf = { key: string; label: string; selected: boolean; toggle: () => void };

const readStatuses: { status: ReadStatus; label: string }[] = [
  { status: 'to_read', label: 'À lire' },
  { status: 'in_progress', label: 'En cours' },
  { status: 'read', label: 'Lu' },
];

const sheets: { kind: FilterKind; label: string }[] = [
  { kind: 'type', label: 'Type' },
  { kind: 'category', label: 'Catégorie' },
  { kind: 'tags', label: 'Tags' },
];

/** The filters of the library (RG-96): the active ones first, filled, removed by a press. */
export function FilterChips() {
  const theme = useTheme();
  const router = useRouter();
  const { filters, change } = useLibraryFilters();

  const toggles: ChipOf[] = [
    {
      key: 'pinned',
      label: 'Épinglés',
      selected: filters.pinned,
      toggle: () => change({ pinned: !filters.pinned }),
    },
    ...readStatuses.map(({ status, label }) => ({
      key: status,
      label,
      selected: filters.readStatus === status,
      toggle: () => change({ readStatus: filters.readStatus === status ? null : status }),
    })),
    {
      key: 'unsorted',
      label: 'À trier',
      selected: filters.unsorted,
      toggle: () => change({ unsorted: !filters.unsorted }),
    },
  ];
  const choices: ChipOf[] = [
    ...(filters.type === null
      ? []
      : [
          {
            key: `type-${filters.type.id}`,
            label: filters.type.name,
            selected: true,
            toggle: () => change({ type: null }),
          },
        ]),
    ...(filters.category === null
      ? []
      : [
          {
            key: `category-${filters.category.id}`,
            label: filters.category.name,
            selected: true,
            toggle: () => change({ category: null }),
          },
        ]),
    ...filters.tags.map((tag) => ({
      key: `tag-${tag.id}`,
      label: tag.name,
      selected: true,
      toggle: () => change({ tags: filters.tags.filter((other) => other.id !== tag.id) }),
    })),
  ];
  const chips = [...toggles, ...choices];
  const active = chips.filter((chip) => chip.selected).map((chip) => chip.key);

  // The active filters come first: a change shows them, whatever the row was showing.
  const row = useRef<ScrollViewInstance>(null);
  const activeKeys = active.join(' ');
  const shown = useRef(activeKeys);
  useEffect(() => {
    if (shown.current !== activeKeys) {
      shown.current = activeKeys;
      row.current?.scrollTo({ x: 0, animated: false });
    }
  }, [activeKeys]);

  return (
    <ScrollView
      ref={row}
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ gap: theme.spacing.sm, paddingHorizontal: theme.spacing.lg }}
    >
      {[...chips.filter((chip) => chip.selected), ...chips.filter((chip) => !chip.selected)].map(
        (chip) => (
          <Chip key={chip.key} label={chip.label} selected={chip.selected} onPress={chip.toggle} />
        ),
      )}
      {sheets.map(({ kind, label }) => (
        <Chip
          key={kind}
          label={label}
          opensSheet
          onPress={() => router.navigate({ pathname: '/filter/[kind]', params: { kind } })}
        />
      ))}
    </ScrollView>
  );
}
