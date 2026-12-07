import { Stack, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';

import type { components } from '@/api/schema.gen';
import { CopyGate } from '@/features/offline/CopyGate';
import { listCategories, type CategoryNode } from '@/features/offline/queries';
import { useCopyQuery } from '@/features/offline/useCopyQuery';
import { HeaderButton } from '@/ui/HeaderButton';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import {
  changedMembers,
  creationBody,
  descriptionError,
  fieldsOf,
  findInTree,
  isNameValid,
  nameError,
  newFields,
  placeChoices,
  takenNameMessage,
  type CategoryFields,
} from './categoryChanges';
import { ColourSwatches } from './ColourSwatches';
import { FormSection } from './FormSection';
import { hasSubcategories } from './mergeTargets';
import { oneLine } from './names';
import { OptionRow } from './OptionRow';
import { FIXED_ROOT, PlacePicker } from './PlacePicker';
import { alertOf } from './problems';
import { reportOutcome } from './useClassificationActions';
import { useCloseSheet } from './useCloseSheet';
import { WritePending } from './WritePending';
import { useClassificationWrites } from './useClassificationWrites';

type Category = components['schemas']['Category'];

type Props = {
  /** The category edited; null creates one. */
  categoryId: number | null;
  /** Where a new category goes first: a root (null) or under this root. */
  parentId?: number | null;
};

const AI_READS = "Le nom et la description sont lus par l'IA pour ranger tes éléments.";
const PROPOSAL =
  "Proposée par l'IA. Renommer l'accepte ; changer la description, l'emplacement ou la couleur, non.";

/**
 * The sheet that creates or edits a category (explore design D10). Edition starts from the copy as
 * it was when the sheet opened: a sync meanwhile does not reset what is typed.
 */
export function CategoryForm({ categoryId, parentId = null }: Props) {
  const router = useRouter();
  const theme = useTheme();
  const tree = useCopyQuery(['categoryForm'], listCategories);
  const [opened, setOpened] = useState<{ category: Category | null } | null>(null);

  // The snapshot is taken once, at the first fresh read of the copy (a cached answer may predate
  // the last sync): React's state adjusted while rendering, not an effect, so that the sheet never
  // draws the fields twice.
  if (opened === null && tree.settled && tree.value !== undefined) {
    setOpened({
      category: categoryId === null ? null : (findInTree(tree.value, categoryId)?.category ?? null),
    });
  }

  const gone = opened !== null && categoryId !== null && opened.category === null;
  if (tree.unavailable || gone || opened === null || tree.value === undefined) {
    return (
      <>
        <Stack.Screen
          options={{
            title: categoryId === null ? 'Nouvelle catégorie' : 'Modifier',
            headerLeft: () => <HeaderButton label="Annuler" onPress={() => router.back()} />,
            headerRight: () => null,
          }}
        />
        <View style={{ padding: theme.spacing.xl }}>
          {tree.unavailable ? (
            <CopyGate gate="unavailable" />
          ) : gone ? (
            <ThemedText color="textMuted">
              {alertOf({ kind: 'gone' }, 'category')?.title}
            </ThemedText>
          ) : null}
        </View>
      </>
    );
  }
  const { category } = opened;
  return (
    <CategoryFormBody
      category={category}
      initial={category === null ? newFields(parentId) : fieldsOf(category)}
      tree={tree.value}
    />
  );
}

type BodyProps = {
  category: Category | null;
  initial: CategoryFields;
  tree: CategoryNode[];
};

function CategoryFormBody({ category, initial, tree }: BodyProps) {
  const router = useRouter();
  const theme = useTheme();
  const writes = useClassificationWrites();
  const close = useCloseSheet();
  const [fields, setFields] = useState(initial);
  const [view, setView] = useState<'form' | 'place'>('form');
  const [taken, setTaken] = useState<string | null>(null);

  const creating = category === null;
  const patch = creating ? null : changedMembers(initial, fields);
  const checksName = patch === null || 'name' in patch;
  const checksDescription = patch === null || 'description' in patch;
  const nameProblem = checksName ? nameError(fields.name) : null;
  const descriptionProblem = checksDescription ? descriptionError(fields.description) : null;
  const nameSaid = nameProblem ?? taken;
  // An error under a field is read by VoiceOver when it appears (a live region is Android only).
  useEffect(() => {
    if (nameSaid !== null) {
      AccessibilityInfo.announceForAccessibility(nameSaid);
    }
  }, [nameSaid]);
  useEffect(() => {
    if (descriptionProblem !== null) {
      AccessibilityInfo.announceForAccessibility(descriptionProblem);
    }
  }, [descriptionProblem]);
  const canSend =
    !writes.pending &&
    (!checksName || isNameValid(fields.name)) &&
    descriptionProblem === null &&
    (patch === null || Object.keys(patch).length > 0);
  const fixedRoot = category !== null && hasSubcategories(category, tree);
  const parentName =
    fields.parentId === null
      ? null
      : oneLine(findInTree(tree, fields.parentId)?.category.name ?? '') || null;
  const title = creating ? 'Nouvelle catégorie' : 'Modifier';
  const change = (next: Partial<CategoryFields>) => setFields((now) => ({ ...now, ...next }));

  const submit = async () => {
    if (!canSend) {
      return;
    }
    const outcome =
      category === null
        ? await writes.createCategory(creationBody(fields))
        : await writes.updateCategory({ id: category.id, body: patch ?? {} });
    switch (outcome.kind) {
      case 'done':
        close();
        break;
      case 'nameTaken':
        setTaken(takenNameMessage(fields.name.trim(), parentName));
        break;
      case 'gone':
        reportOutcome(outcome, 'category');
        close();
        break;
      default:
        reportOutcome(outcome, 'category');
    }
  };

  if (view === 'place') {
    return (
      <>
        <Stack.Screen
          options={{
            title: 'Emplacement',
            headerLeft: () => <HeaderButton label={title} back onPress={() => setView('form')} />,
            headerRight: () => null,
          }}
        />
        <PlacePicker
          name={fields.name}
          roots={placeChoices(category?.id ?? null, tree)}
          parentId={fields.parentId}
          onChoose={(chosen) => {
            change({ parentId: chosen });
            setView('form');
          }}
        />
      </>
    );
  }

  const input = {
    fontSize: theme.textSizes.body,
    color: theme.colors.text,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.md,
    minHeight: theme.sizes.target,
  };

  return (
    <>
      <Stack.Screen
        options={{
          title,
          headerLeft: () => <HeaderButton label="Annuler" onPress={() => router.back()} />,
          headerRight: () =>
            writes.pending ? (
              <ActivityIndicator
                accessibilityLabel="Envoi au serveur…"
                color={theme.colors.textMuted}
              />
            ) : (
              <HeaderButton
                label={creating ? 'Créer' : 'Enregistrer'}
                bold
                disabled={!canSend}
                onPress={() => void submit()}
              />
            ),
        }}
      />
      <ScrollView
        style={{ backgroundColor: theme.colors.background }}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.lg }}
      >
        <WritePending pending={writes.pending} />
        {category?.status === 'proposed' ? (
          <View
            style={[
              styles.banner,
              {
                padding: theme.spacing.md,
                borderRadius: theme.radius.control,
                borderColor: theme.colors.warning,
                backgroundColor: theme.colors.surface,
              },
            ]}
          >
            <ThemedText size="callout">{PROPOSAL}</ThemedText>
          </View>
        ) : null}
        <FormSection title="Nom" error={nameSaid}>
          <TextInput
            accessibilityLabel="Nom"
            accessibilityHint={nameSaid ?? undefined}
            value={fields.name}
            onChangeText={(name) => {
              setTaken(null);
              change({ name });
            }}
            autoCapitalize="sentences"
            returnKeyType="done"
            style={input}
          />
        </FormSection>
        <FormSection
          title="Description (facultative)"
          error={descriptionProblem}
          footnote={AI_READS}
        >
          <TextInput
            accessibilityLabel="Description (facultative)"
            accessibilityHint={descriptionProblem ?? undefined}
            value={fields.description}
            onChangeText={(description) => change({ description })}
            placeholder="Ce qui va dans cette catégorie"
            placeholderTextColor={theme.colors.textMuted}
            multiline
            style={[input, { minHeight: theme.sizes.target * 2, textAlignVertical: 'top' }]}
          />
        </FormSection>
        <FormSection title="Emplacement" footnote={fixedRoot ? FIXED_ROOT : undefined}>
          {fixedRoot ? (
            <OptionRow label="Catégorie racine" selected disabled first onPress={() => undefined} />
          ) : (
            <>
              <OptionRow
                label="Catégorie racine"
                selected={fields.parentId === null}
                first
                onPress={() => change({ parentId: null })}
              />
              <OptionRow
                label={
                  fields.parentId === null || parentName === null
                    ? 'Sous une autre catégorie…'
                    : `Sous ${parentName}`
                }
                selected={fields.parentId !== null}
                opens
                onPress={() => setView('place')}
              />
            </>
          )}
        </FormSection>
        <FormSection title="Couleur">
          <ColourSwatches
            value={fields.color}
            withRootColour={fields.parentId !== null}
            onChange={(color) => change({ color })}
          />
        </FormSection>
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  banner: {
    borderWidth: StyleSheet.hairlineWidth,
  },
});
