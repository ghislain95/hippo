import { Stack, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';

import { ITEM_GONE } from '@/ui/itemGone';
import { CopyGate } from '@/features/offline/CopyGate';
import type { Filing } from '@/features/offline/itemCategories';
import type { FicheEntry } from '@/features/offline/queries';
import { useItemWrites } from '@/features/offline/useItemWrites';
import { useOpenedItem } from '@/features/offline/useOpenedItem';
import { HeaderButton } from '@/ui/HeaderButton';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { ValueRow } from '@/ui/ValueRow';

import { findInTree } from './categoryChanges';
import { ContentTypeList } from './ContentTypeList';
import { correctTexts } from './correctTexts';
import { tell } from './dialogs';
import { carriedOver, categoriesOf, openFiling, sameFiling } from './filing';
import { NOT_KEPT } from './filingTexts';
import { FilingTree } from './FilingTree';
import { oneLine } from './names';
import { sameTags } from './tagChoice';
import { TagsSheet } from './TagsSheet';
import { useCloseSheet } from './useCloseSheet';

type Props = {
  itemId: string;
};

/** What the sheet corrects: the categories, the type and the tags, by name. */
type Draft = { filing: Filing; contentType: string | null; tags: string[] };

type Step = 'rows' | 'category' | 'type' | 'tags';

const stepTitles: Record<Step, string> = {
  rows: correctTexts.title,
  category: correctTexts.category,
  type: correctTexts.type,
  tags: correctTexts.tags,
};

function draftOf(entry: FicheEntry): Draft {
  return {
    filing: openFiling(entry),
    contentType: entry.item.content_type,
    tags: entry.tags.map((tag) => tag.name),
  };
}

const isKept = ({ status }: PromiseSettledResult<unknown>) => status === 'fulfilled';

/**
 * The Corriger sheet of an item (F2, F3, design D16): the rows Catégorie, Type and Tags with their
 * value as it stands with the pending writes, each opening its choice in place, that of the category
 * being the tree of « Ranger » (secondary-categories design D8); « OK » writes each changed field
 * alone through the queue, with or without network (RG-102), and leaves the sheet open when the
 * iPhone could not keep one; « Annuler » writes nothing. Opened by an item id (`correctionHref`),
 * from the fiche and from the review.
 */
export function CorrectSheet({ itemId }: Props) {
  const theme = useTheme();
  const router = useRouter();
  const close = useCloseSheet();
  const writes = useItemWrites();
  const { value: read, unavailable } = useOpenedItem(itemId);
  const [changed, setChanged] = useState<{ opened: Draft; draft: Draft } | null>(null);
  const [step, setStep] = useState<Step>('rows');
  /** « OK » is being written: pressed again meanwhile, it does nothing. */
  const saving = useRef(false);

  const entry = read?.entry ?? null;
  const tree = read?.tree ?? [];
  const types = read?.types ?? [];
  const now = entry === null ? null : draftOf(entry);
  // The item is followed until something is changed: a sync does not reset the draft. Only a
  // category that left the copy leaves it too.
  const kept = (values: Draft): Draft | null =>
    changed === null || now === null
      ? null
      : {
          ...values,
          filing: carriedOver(values.filing, {
            before: changed.opened.filing,
            now: now.filing,
            tree,
          }),
        };
  const opened = changed === null ? now : kept(changed.opened);
  const draft = changed === null ? now : kept(changed.draft);
  const gone = read !== undefined && entry === null;

  const save = async () => {
    if (opened === null || draft === null || saving.current) {
      return;
    }
    saving.current = true;
    // Asked together: each is in the queue even if the copy is slow to show the one before.
    const [filing, contentType, tags] = await Promise.allSettled([
      sameFiling(draft.filing, opened.filing) ? null : writes.setFiling(itemId, draft.filing),
      draft.contentType === null || draft.contentType === opened.contentType
        ? null
        : writes.setContentType(itemId, draft.contentType),
      sameTags(draft.tags, opened.tags) ? null : writes.setTags(itemId, draft.tags),
    ]);
    saving.current = false;
    if ([filing, contentType, tags].every(isKept)) {
      close();
      return;
    }
    // What is in the queue is what the item is now: « OK » again writes the rest alone.
    setChanged({
      opened: {
        filing: isKept(filing) ? draft.filing : opened.filing,
        contentType: isKept(contentType) ? draft.contentType : opened.contentType,
        tags: isKept(tags) ? draft.tags : opened.tags,
      },
      draft,
    });
    tell(NOT_KEPT);
  };

  const change = (next: Partial<Draft>, back = true) => {
    if (opened !== null && draft !== null) {
      setChanged({ opened, draft: { ...draft, ...next } });
    }
    if (back) {
      setStep('rows');
    }
  };

  /** « IA, Infra », the main one first; « À trier » without any. */
  const filingText = (filing: Filing): string => {
    const names = categoriesOf(filing).flatMap((id) => findInTree(tree, id)?.category.name ?? []);
    return names.length === 0 ? correctTexts.unsorted : names.map(oneLine).join(', ');
  };
  const typeName = (key: string | null): string =>
    key === null ? correctTexts.none : oneLine(types.find((type) => type.key === key)?.name ?? key);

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
        {unavailable ? <CopyGate gate="unavailable" /> : null}
        {gone ? <ThemedText color="textMuted">{ITEM_GONE}</ThemedText> : null}
        {draft === null ? null : step === 'category' ? (
          <FilingTree
            tree={tree}
            filing={draft.filing}
            onChange={(filing) => change({ filing }, false)}
            footnote={correctTexts.correctionKept}
          />
        ) : step === 'type' ? (
          <ContentTypeList
            types={types}
            selected={draft.contentType}
            onChoose={(contentType) => change({ contentType })}
            footnote={correctTexts.correctionKept}
          />
        ) : step === 'tags' ? (
          <TagsSheet selected={draft.tags} onChange={(tags) => change({ tags }, false)} />
        ) : (
          <View style={{ borderRadius: theme.radius.control, overflow: 'hidden' }}>
            <ValueRow
              label={correctTexts.category}
              value={filingText(draft.filing)}
              onPress={() => setStep('category')}
              first
            />
            <ValueRow
              label={correctTexts.type}
              value={typeName(draft.contentType)}
              onPress={() => setStep('type')}
            />
            <ValueRow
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
