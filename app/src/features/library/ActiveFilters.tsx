import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { oneLine } from '@/features/classification/names';
import { useArrivals } from '@/features/classification/useArrivals';
import { Chip } from '@/ui/Chip';
import { Arrival } from '@/ui/motion/Arrival';
import { Fold } from '@/ui/motion/Fold';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { useTheme } from '@/ui/theme/useTheme';

import { READ_STATUSES, type LibraryFilterState } from './filters';
import { useLibraryFilters, type FiltersOf } from './LibraryFilters';

type Props = {
  of: FiltersOf;
  /** « Filtrer » before them: iOS hides the buttons of the bar during a search. */
  withButton?: boolean;
  /** The gap of what they are in. */
  gap: number;
};

type ActiveFilter = { key: string; name: string; without: Partial<LibraryFilterState> };

/** The filters chosen, by the name each was chosen with, even when its target is gone. */
function activeFiltersOf(filters: LibraryFilterState): ActiveFilter[] {
  const { pinned, readStatus, unsorted, type, category, tags } = filters;
  const status = READ_STATUSES.find((shown) => shown.status === readStatus);
  return [
    ...(pinned ? [{ key: 'pinned', name: 'Épinglés', without: { pinned: false } }] : []),
    ...(status === undefined
      ? []
      : [{ key: status.status, name: status.label, without: { readStatus: null } }]),
    ...(unsorted ? [{ key: 'unsorted', name: 'À trier', without: { unsorted: false } }] : []),
    ...(type === null ? [] : [{ key: 'type', name: type.name, without: { type: null } }]),
    ...(category === null
      ? []
      : [{ key: 'category', name: category.name, without: { category: null } }]),
    ...tags.map((tag) => ({
      key: `tag-${tag.id}`,
      name: tag.name,
      without: { tags: tags.filter((other) => other.id !== tag.id) },
    })),
  ];
}

/** What is active, written above the list, each removed by a press (RG-96, RG-131). */
export function ActiveFilters({ of, withButton = false, gap }: Props) {
  const { filters } = useLibraryFilters(of);
  const active = activeFiltersOf(filters);
  return (
    <Fold testID="active-filters" open={active.length > 0 || withButton} gap={gap}>
      <Chips of={of} active={active} withButton={withButton} />
    </Fold>
  );
}

type ChipsProps = Pick<Props, 'of' | 'withButton'> & { active: ActiveFilter[] };

function Chips({ of, active, withButton }: ChipsProps) {
  const theme = useTheme();
  const router = useRouter();
  const large = useAccessibilityTextSize();
  const { change } = useLibraryFilters(of);
  const arrivals = useArrivals();
  // The target of a chip is higher than its pill, but at the accessibility sizes.
  const { sm } = theme.spacing;
  return (
    <View style={[styles.chips, { columnGap: sm, rowGap: large ? sm : 0 }]}>
      {withButton ? (
        <Arrival {...arrivals} style={styles.chip}>
          <Chip
            label="Filtrer"
            icon="line.3.horizontal.decrease"
            hint="Ouvre la liste des filtres"
            onPress={() => router.navigate({ pathname: '/filter', params: { of } })}
          />
        </Arrival>
      ) : null}
      {active.map(({ key, name, without }) => (
        <Arrival key={key} {...arrivals} style={styles.chip}>
          <Chip
            testID="active-filter"
            label={oneLine(name)}
            selected
            removable
            hint="Retire ce filtre"
            onPress={() => change(without)}
          />
        </Arrival>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  // A long name keeps to the width of the line.
  chip: {
    maxWidth: '100%',
  },
});
