import { Stack, useRouter } from 'expo-router';
import { FlatList, View } from 'react-native';

import { CopyGate } from '@/features/offline/CopyGate';
import { CategoryIcon } from '@/ui/CategoryIcon';
import { ChoiceRow } from '@/ui/ChoiceRow';
import { HeaderButton } from '@/ui/HeaderButton';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import type { FilterKind } from './filterKind';
import { useLibraryFilters } from './LibraryFilters';
import { useClearFilter, useFilterChoices } from './useFilterChoices';

type Props = {
  kind: FilterKind;
};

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

/** The sheet of a filter of the library: one category, one type, or several tags. */
export function FilterSheet({ kind }: Props) {
  const theme = useTheme();
  const router = useRouter();
  const { filters, change } = useLibraryFilters();
  const choices = useFilterChoices(kind);
  const clear = useClearFilter(kind);

  return (
    <>
      <Stack.Screen
        options={{
          title: titles[kind],
          headerLeft: () => <HeaderButton label="Effacer" onPress={clear} />,
          headerRight: () => <HeaderButton label="OK" bold onPress={() => router.back()} />,
        }}
      />
      <FlatList
        style={{ backgroundColor: theme.colors.surface }}
        contentContainerStyle={{ paddingBottom: theme.spacing.xl }}
        contentInsetAdjustmentBehavior="automatic"
        data={choices.value ?? []}
        keyExtractor={(choice) => choice.key}
        renderItem={({ item: choice }) => (
          <ChoiceRow
            label={choice.name}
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
        )}
        ListEmptyComponent={
          choices.unavailable ? (
            <CopyGate gate="unavailable" />
          ) : choices.settled ? (
            <View style={{ padding: theme.spacing.xl }}>
              <ThemedText color="textMuted">{nothing[kind]}</ThemedText>
            </View>
          ) : undefined
        }
      />
    </>
  );
}
