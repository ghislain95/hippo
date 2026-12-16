import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { AccessibilityInfo, ScrollView } from 'react-native';

import { CopyGate } from '@/features/offline/CopyGate';
import { listCategories } from '@/features/offline/queries';
import { useCopyQuery } from '@/features/offline/useCopyQuery';
import { HeaderButton } from '@/ui/HeaderButton';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { findInTree, movedAnnouncement, placeChoices, takenNameMessage } from './categoryChanges';
import { tell } from './dialogs';
import { announceMoved } from './moveEvents';
import { oneLine } from './names';
import { PlaceList } from './PlaceList';
import { alertOf } from './problems';
import { reportOutcome } from './useClassificationActions';
import { useClassificationWrites } from './useClassificationWrites';
import { useCloseSheet } from './useCloseSheet';
import { WritePending } from './WritePending';

type Props = { categoryId: number };

/**
 * « Déplacer vers… » (category-order design D11): every place a category can go. A touch on another
 * one than its own moves it at once, without confirmation: the same gesture undoes it.
 */
export function MoveSheet({ categoryId }: Props) {
  const router = useRouter();
  const theme = useTheme();
  const writes = useClassificationWrites();
  const close = useCloseSheet();
  const copy = useCopyQuery(['move'], listCategories);

  // A fresh read first, then each answer is followed: as in `MergeTargetSheet`.
  const [readFresh, setReadFresh] = useState(false);
  if (!readFresh && copy.settled) {
    setReadFresh(true);
  }
  const tree = readFresh || copy.settled ? copy.value : undefined;
  const category = tree === undefined ? null : findInTree(tree, categoryId)?.category;

  const choose = async (parentId: number | null) => {
    if (tree === undefined || !category || writes.pending) {
      return;
    }
    if (parentId === category.parent_id) {
      close();
      return;
    }
    const name = oneLine(category.name);
    const parent = parentId === null ? null : findInTree(tree, parentId);
    const parentName = parent === null ? null : oneLine(parent.category.name);
    const outcome = await writes.updateCategory({
      id: category.id,
      body: { parent_id: parentId },
    });
    switch (outcome.kind) {
      case 'done':
        announceMoved({
          above: parent === null ? [] : [...parent.parents, parent.category].map(({ id }) => id),
        });
        close();
        AccessibilityInfo.announceForAccessibility(movedAnnouncement(name, parentName));
        break;
      case 'nameTaken':
        tell({ title: takenNameMessage(name, parentName) });
        break;
      case 'gone':
        close();
        reportOutcome(outcome, 'category');
        break;
      default:
        reportOutcome(outcome, 'category');
    }
  };

  return (
    <>
      <Stack.Screen
        options={{
          title: category ? `Déplacer « ${oneLine(category.name)} »` : '',
          headerLeft: () => <HeaderButton label="Annuler" onPress={() => router.back()} />,
          headerRight: () => null,
        }}
      />
      <ScrollView
        style={{ backgroundColor: theme.colors.background }}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.lg }}
      >
        {copy.unavailable ? <CopyGate gate="unavailable" /> : null}
        <WritePending pending={writes.pending} />
        {tree === undefined ? null : category ? (
          <PlaceList
            places={placeChoices(category.id, tree)}
            parentId={category.parent_id}
            onChoose={(parentId) => void choose(parentId)}
          />
        ) : (
          <ThemedText color="textMuted">{alertOf({ kind: 'gone' }, 'category')?.title}</ThemedText>
        )}
      </ScrollView>
    </>
  );
}
