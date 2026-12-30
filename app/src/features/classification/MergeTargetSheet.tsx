import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';

import { CopyGate } from '@/features/offline/CopyGate';
import { pathOf } from '@/features/offline/categoryTree';
import { listCategories, listContentTypes, listTags } from '@/features/offline/queries';
import { useCopyQuery } from '@/features/offline/useCopyQuery';
import { FormSection } from '@/ui/FormSection';
import { CategoryIcon } from '@/ui/CategoryIcon';
import { ChoiceRow } from '@/ui/ChoiceRow';
import { HeaderButton } from '@/ui/HeaderButton';
import { Fold } from '@/ui/motion/Fold';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { findInTree } from './categoryChanges';
import {
  categoryMergeConfirmation,
  categoryMergeLine,
  tagMergeConfirmation,
  typeMergeConfirmation,
  type Confirmation,
} from './confirmations';
import { askRetryMerge, confirm } from './dialogs';
import { announceMerged } from './mergeEvents';
import {
  categoryMergeTargets,
  hasSubcategories,
  searchTags,
  tagMergeTargets,
  typeMergeTargets,
} from './mergeTargets';
import { oneLine, placeLabel } from './names';
import { alertOf, type Subject, type WriteOutcome } from './problems';
import { reportOutcome } from './useClassificationActions';
import { useClassificationWrites } from './useClassificationWrites';
import { useCloseSheet } from './useCloseSheet';
import { WritePending } from './WritePending';

export type MergeKind = Subject;

type Props = {
  kind: MergeKind;
  /** A category id, a type key or a tag id. */
  id: string;
};

/** A target as the sheet lists it. */
type Target = {
  key: string;
  name: string;
  count: number;
  /** How many categories are above a category. */
  depth?: number;
  /** Where a subcategory is. */
  place?: string | null;
  /** The icon of a category, with its colour. */
  drawn?: { icon: string; colour: string };
  confirmation: Confirmation;
  /** The merge; a done one answers the final target. */
  send: () => Promise<WriteOutcome<{ name: string }>>;
};

const OWN_TEMPLATE = 'Ce type a son propre format : il ne se fusionne pas.';

/** Said instead of an empty « Dans »: a search without result, or nothing to merge into. */
const noTarget: Record<MergeKind, string> = {
  category: 'Aucune catégorie',
  type: 'Aucun type',
  tag: 'Aucun tag',
};

/**
 * The sheet that chooses where a category, a type or a tag is merged (explore design D11): the
 * valid targets only, then a confirmation, then the write. A merge without answer can be sent
 * again as is: the request is kept, never rebuilt from the copy (design D8).
 */
export function MergeTargetSheet({ kind, id }: Props) {
  const router = useRouter();
  const theme = useTheme();
  const writes = useClassificationWrites();
  const close = useCloseSheet();
  const [query, setQuery] = useState('');
  const copy = useCopyQuery(['merge'], async (db) => ({
    categories: await listCategories(db),
    types: await listContentTypes(db),
    tags: await listTags(db),
  }));

  // A fresh read first: a cached answer may predate the last sync (a merged source, a new target).
  // Then each answer is followed, the previous one kept while the copy is read again, so that the
  // list is never taken down (a flash, the search, the VoiceOver focus).
  const [readFresh, setReadFresh] = useState(false);
  if (!readFresh && copy.settled) {
    setReadFresh(true);
  }
  const value = readFresh || copy.settled ? copy.value : undefined;
  let source: { name: string; line?: string; targets: Target[] } | null = null;
  if (value !== undefined && kind === 'category') {
    const found = findInTree(value.categories, Number(id));
    if (found !== null) {
      const { category } = found;
      const withSubcategories = hasSubcategories(category, value.categories);
      source = {
        name: category.name,
        line: categoryMergeLine(category.item_count),
        targets: categoryMergeTargets(category, value.categories).map(
          ({ category: t, parents, depth }) => {
            const body = { target_id: t.id };
            return {
              key: String(t.id),
              name: t.name,
              count: t.item_count,
              depth,
              place: placeLabel(parents),
              drawn: { icon: t.display_icon, colour: t.display_color },
              confirmation: categoryMergeConfirmation(
                category,
                pathOf(t, parents),
                withSubcategories,
              ),
              send: () => writes.mergeCategory({ id: category.id, body }),
            };
          },
        ),
      };
    }
  } else if (value !== undefined && kind === 'type') {
    // Only a type without its own template is merged (RG-72): another one is no source.
    const type = value.types.find((t) => t.key === id && !t.has_template);
    if (type !== undefined) {
      source = {
        name: type.name,
        targets: typeMergeTargets(type, value.types).map((t) => {
          const body = { target_key: t.key };
          return {
            key: t.key,
            name: t.name,
            count: t.item_count,
            confirmation: typeMergeConfirmation(type, t),
            send: () => writes.mergeContentType({ key: type.key, body }),
          };
        }),
      };
    }
  } else if (value !== undefined) {
    const tag = value.tags.find((t) => String(t.id) === id);
    if (tag !== undefined) {
      source = {
        name: tag.name,
        targets: searchTags(tagMergeTargets(tag, value.tags), query).map((t) => {
          const body = { target_id: t.id };
          return {
            key: String(t.id),
            name: t.name,
            count: t.item_count,
            confirmation: tagMergeConfirmation(tag, t),
            send: () => writes.mergeTag({ id: tag.id, body }),
          };
        }),
      };
    }
  }

  const choose = async (target: Target) => {
    if (writes.pending || !(await confirm(target.confirmation))) {
      return;
    }
    // The very same request each time: the server answers the target without writing when the
    // first one went through (contract, « Sent again »).
    let outcome = await target.send();
    while (outcome.kind === 'noAnswer' && (await askRetryMerge())) {
      outcome = await target.send();
    }
    if (outcome.kind === 'noAnswer' || outcome.kind === 'busy') {
      return;
    }
    if (outcome.kind === 'done') {
      // The screen that opened the sheet (the review) shows where the source went.
      announceMerged({ kind, id, targetName: outcome.data.name });
    }
    if (outcome.kind === 'done' || outcome.kind === 'gone') {
      close();
    }
    reportOutcome(outcome, kind);
  };

  return (
    <>
      <Stack.Screen
        options={{
          title: source === null ? '' : `Fusionner « ${oneLine(source.name)} »`,
          headerLeft: () => <HeaderButton label="Annuler" onPress={() => router.back()} />,
          headerRight: () => null,
        }}
      />
      {kind === 'tag' ? (
        <Stack.SearchBar
          placeholder="Rechercher"
          autoCapitalize="none"
          hideWhenScrolling={false}
          onChangeText={(event) => setQuery(event.nativeEvent.text)}
        />
      ) : null}
      <ScrollView
        style={{ backgroundColor: theme.colors.background }}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.lg }}
      >
        {copy.unavailable ? <CopyGate gate="unavailable" /> : null}
        {value !== undefined && source === null ? (
          <ThemedText color="textMuted">
            {/* Opened by a link, or given its own template while the sheet was open. */}
            {kind === 'type' && value.types.some((t) => t.key === id)
              ? OWN_TEMPLATE
              : alertOf({ kind: 'gone' }, kind)?.title}
          </ThemedText>
        ) : null}
        <Fold open={writes.pending} gap={theme.spacing.lg}>
          <WritePending pending={writes.pending} />
        </Fold>
        {source === null ? null : (
          <>
            {source.line === undefined ? null : (
              <ThemedText size="callout" color="textMuted">
                {source.line}
              </ThemedText>
            )}
            {source.targets.length === 0 ? (
              <ThemedText color="textMuted">{noTarget[kind]}</ThemedText>
            ) : (
              <FormSection title="Dans">
                <View testID="merge-targets">
                  {source.targets.map((target) => (
                    <ChoiceRow
                      key={target.key}
                      label={oneLine(target.name)}
                      count={target.count}
                      selected={false}
                      depth={target.depth}
                      place={target.place}
                      leading={
                        target.drawn === undefined ? undefined : (
                          <CategoryIcon {...target.drawn} depth={target.depth} />
                        )
                      }
                      onPress={() => void choose(target)}
                    />
                  ))}
                </View>
              </FormSection>
            )}
          </>
        )}
      </ScrollView>
    </>
  );
}
