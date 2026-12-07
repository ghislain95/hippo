import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { ITEM_GONE } from '@/ui/itemGone';
import { useFicheEntry } from '@/features/offline/useFicheEntry';
import { CopyGate } from '@/features/offline/CopyGate';
import { listCategories, listContentTypes, type FicheEntry } from '@/features/offline/queries';
import { useCopyQuery } from '@/features/offline/useCopyQuery';
import { useItemWrites } from '@/features/offline/useItemWrites';
import { HeaderButton } from '@/ui/HeaderButton';
import { Icon } from '@/ui/Icon';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { findInTree } from './categoryChanges';
import { CategorySheet } from './CategorySheet';
import { ContentTypeSheet } from './ContentTypeSheet';
import { correctTexts } from './correctTexts';
import { oneLine } from './names';
import { sameTags } from './tagChoice';
import { TagsSheet } from './TagsSheet';
import { useCloseSheet } from './useCloseSheet';

type Props = {
  itemId: string;
};

/** What the sheet corrects: the category (null: À trier), the type and the tags, by name. */
type Draft = { categoryId: number | null; contentType: string | null; tags: string[] };

type Step = 'rows' | 'category' | 'type' | 'tags';

const stepTitles: Record<Step, string> = {
  rows: correctTexts.title,
  category: correctTexts.category,
  type: correctTexts.type,
  tags: correctTexts.tags,
};

function draftOf(entry: FicheEntry): Draft {
  return {
    categoryId: entry.item.category_id,
    contentType: entry.item.content_type,
    tags: entry.tags.map((tag) => tag.name),
  };
}

/**
 * The Corriger sheet of an item (F2, F3, design D16): the rows Catégorie, Type and Tags with their
 * value as it stands with the pending writes, each opening its choice in place; « OK » writes each
 * changed field alone through the queue, with or without network (RG-102); « Annuler » writes
 * nothing. Opened by an item id (`correctionHref`), from the fiche and from the review.
 */
export function CorrectSheet({ itemId }: Props) {
  const theme = useTheme();
  const router = useRouter();
  const close = useCloseSheet();
  const writes = useItemWrites();
  const fiche = useFicheEntry(itemId);
  const names = useCopyQuery(['correct', 'names'], async (db) => ({
    tree: await listCategories(db),
    types: await listContentTypes(db),
  }));
  const [opened, setOpened] = useState<Draft | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [step, setStep] = useState<Step>('rows');

  // The values are taken once, at the first fresh read of the copy: a sync does not reset them.
  if (opened === null && fiche.settled && fiche.value) {
    const values = draftOf(fiche.value);
    setOpened(values);
    setDraft(values);
  }
  const gone = opened === null && fiche.settled && fiche.value === null;

  const save = async () => {
    if (opened !== null && draft !== null) {
      try {
        if (draft.categoryId !== opened.categoryId) {
          await writes.setCategory(itemId, draft.categoryId);
        }
        if (draft.contentType !== null && draft.contentType !== opened.contentType) {
          await writes.setContentType(itemId, draft.contentType);
        }
        if (!sameTags(draft.tags, opened.tags)) {
          await writes.setTags(itemId, draft.tags);
        }
      } catch {
        // Only an unavailable copy rejects: the fiche says so.
      }
    }
    close();
  };

  const change = (next: Partial<Draft>, back = true) => {
    setDraft((current) => (current === null ? current : { ...current, ...next }));
    if (back) {
      setStep('rows');
    }
  };

  const categoryName = (id: number | null): string => {
    if (id === null) {
      return correctTexts.unsorted;
    }
    const found = names.value === undefined ? null : findInTree(names.value.tree, id);
    return oneLine(found?.category.name ?? fiche.value?.category?.name ?? correctTexts.unsorted);
  };
  const typeName = (key: string | null): string => {
    if (key === null) {
      return correctTexts.none;
    }
    const found = names.value?.types.find((type) => type.key === key);
    return oneLine(found?.name ?? fiche.value?.contentTypeName ?? key);
  };

  return (
    <>
      <Stack.Screen
        options={{
          title: stepTitles[step],
          headerLeft: () =>
            step === 'rows' ? (
              <HeaderButton label={correctTexts.cancel} onPress={() => router.back()} />
            ) : (
              <HeaderButton label={correctTexts.title} back onPress={() => setStep('rows')} />
            ),
          headerRight: () => (
            <HeaderButton
              label={correctTexts.ok}
              bold
              disabled={draft === null}
              onPress={() => void save()}
            />
          ),
        }}
      />
      <ScrollView
        testID="correct-sheet"
        style={{ backgroundColor: theme.colors.background }}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.lg }}
      >
        {fiche.unavailable ? <CopyGate gate="unavailable" /> : null}
        {gone ? <ThemedText color="textMuted">{ITEM_GONE}</ThemedText> : null}
        {draft === null ? null : step === 'category' ? (
          <CategorySheet
            selected={draft.categoryId}
            onChoose={(categoryId) => change({ categoryId })}
          />
        ) : step === 'type' ? (
          <ContentTypeSheet
            selected={draft.contentType}
            onChoose={(contentType) => change({ contentType })}
          />
        ) : step === 'tags' ? (
          <TagsSheet selected={draft.tags} onChange={(tags) => change({ tags }, false)} />
        ) : (
          <View style={{ borderRadius: theme.radius.control, overflow: 'hidden' }}>
            <CorrectRow
              label={correctTexts.category}
              value={categoryName(draft.categoryId)}
              onPress={() => setStep('category')}
              first
            />
            <CorrectRow
              label={correctTexts.type}
              value={typeName(draft.contentType)}
              onPress={() => setStep('type')}
            />
            <CorrectRow
              label={correctTexts.tags}
              value={draft.tags.length === 0 ? correctTexts.none : draft.tags.join(', ')}
              onPress={() => setStep('tags')}
            />
          </View>
        )}
      </ScrollView>
    </>
  );
}

type RowProps = {
  label: string;
  value: string;
  onPress: () => void;
  first?: boolean;
};

/** A row of the sheet: what it corrects, its value, and a chevron to its choice. */
function CorrectRow({ label, value, onPress, first = false }: RowProps) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${value}`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        {
          gap: theme.spacing.md,
          minHeight: theme.sizes.target,
          paddingVertical: theme.spacing.md,
          paddingHorizontal: theme.spacing.lg,
          borderTopWidth: first ? 0 : StyleSheet.hairlineWidth,
          borderTopColor: theme.colors.border,
          backgroundColor: pressed ? theme.colors.border : theme.colors.surface,
        },
      ]}
    >
      <ThemedText>{label}</ThemedText>
      <ThemedText color="textMuted" style={styles.value}>
        {value}
      </ThemedText>
      <Icon name="chevron.right" size="body" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  value: {
    flex: 1,
    textAlign: 'right',
  },
});
