import { Stack, useRouter } from 'expo-router';
import { useRef } from 'react';
import { ScrollView, View, type ScrollViewInstance, type ViewInstance } from 'react-native';

import type { components } from '@/api/schema.gen';
import { CopyGate } from '@/features/offline/CopyGate';
import type { CategoryNode } from '@/features/offline/categoryTree';
import { BarButton } from '@/ui/glass/BarButton';
import { FloatingBar } from '@/ui/glass/FloatingBar';
import { useBarHeight } from '@/ui/glass/measures';
import { PageFade } from '@/ui/glass/PageFade';
import { HeaderButton } from '@/ui/HeaderButton';
import { ITEM_GONE } from '@/ui/itemGone';
import { Entrance } from '@/ui/motion/Entrance';
import { EntranceScope } from '@/ui/motion/EntranceScope';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { useKeyboardHeight } from '@/ui/useKeyboardHeight';
import { useRevealFocused } from '@/ui/useRevealFocused';

import { findInTree } from '../categoryChanges';
import { categoriesOf } from '../filing';
import { filingTexts, notFound, saveLabel } from '../filingTexts';
import { oneLine } from '../names';
import { CategoryChoices } from './CategoryChoices';
import { CreationBlock } from './CreationBlock';
import { FilingField } from './FilingField';
import { FilingHead, useHeadHeight } from './FilingHead';
import { FilingKinds, type FilingKind } from './FilingKinds';
import { PlaceView } from './PlaceView';
import { TagChoices } from './TagChoices';
import { TypeChoices } from './TypeChoices';
import { useChoices } from './useChoices';
import { useCreation } from './useCreation';
import { useFilingDraft, type Draft } from './useFilingDraft';
import { useShownRow } from './useShownRow';
import { useWriting } from './useWriting';

type Props = {
  itemId: string;
  /** What was touched to come here: the kind shown first. */
  opensOn: FilingKind;
};

/**
 * « Ranger » (filing-sheet): the one sheet that files an item, its categories, its type and its tags,
 * found by one field. Nothing is written before its button, which writes what changed and closes it.
 *
 * The kinds and the field stay over the list, and the button at the bottom; at the accessibility sizes
 * all of it scrolls and the button is in the bar of the sheet (design D6).
 */
export function FilingSheet({ itemId, opensOn }: Props) {
  const theme = useTheme();
  const router = useRouter();
  const large = useAccessibilityTextSize();
  const writing = useWriting();
  const { inactive } = writing;
  const item = useFilingDraft(itemId, writing);
  const { opened, draft, tree } = item;

  const keyboardHeight = useKeyboardHeight();
  const [headHeight, setHeadHeight] = useHeadHeight();
  const [barHeight, setBarHeight] = useBarHeight();
  const floats = !large && draft !== null;
  const covered = { headHeight: floats ? headHeight : 0, bottom: floats ? barHeight : 0 };
  const scroll = useRef<ScrollViewInstance>(null);
  const content = useRef<ViewInstance>(null);
  const row = useRef<ViewInstance>(null);
  const { shown, ...list } = useShownRow({ scroll, content, row, ...covered, keyboardHeight });
  const reveal = useRevealFocused(scroll, content);
  const choices = useChoices({ ...item, isWriting: writing.isWriting }, { opensOn, ...list });
  const { kind, search } = choices;
  const creation = useCreation({
    kind,
    typed: choices.typed,
    hasNoCategory: search.categories?.length === 0,
    main: draft?.filing.main ?? null,
    library: item,
    writing,
    onAsk: list.toEnd,
    onArrived: list.toTop,
    onCategory: choices.onCategoryCreated,
    onType: choices.onTypeCreated,
  });

  if (creation.elsewhere) {
    return <PlaceView creation={creation} />;
  }

  const head =
    draft === null ? null : (
      <>
        <FilingKinds
          values={valuesOf(draft, tree, item.types)}
          open={kind}
          onOpen={choices.open}
          disabled={creation.sending}
        />
        <FilingField
          kind={kind}
          value={choices.typed}
          onChange={(text) => {
            creation.forgetTaken();
            choices.type(text);
          }}
          onReturn={choices.onReturn}
          error={creation.error}
          editable={!creation.sending}
        />
      </>
    );

  return (
    <>
      <Stack.Screen
        options={{
          title: filingTexts.title,
          headerLeft: () => (
            <HeaderButton label={filingTexts.cancel} onPress={() => router.back()} />
          ),
          headerRight: large
            ? () => (
                <HeaderButton
                  label={filingTexts.title}
                  bold
                  disabled={draft === null || inactive}
                  onPress={item.save}
                />
              )
            : undefined,
        }}
      />
      <ScrollView
        ref={scroll}
        testID="filing-sheet"
        style={{ backgroundColor: theme.colors.background }}
        contentInsetAdjustmentBehavior="automatic"
        // The top is above the zero offset, under the bar: React Native would stop at zero.
        scrollToOverflowEnabled
        keyboardDismissMode="interactive"
        keyboardShouldPersistTaps="handled"
        onLayout={list.onLayout}
        onContentSizeChange={(_, height) => {
          if (!list.onContentSizeChange(height)) {
            reveal();
          }
        }}
        scrollIndicatorInsets={{ top: covered.headHeight, bottom: covered.bottom }}
      >
        <View
          ref={content}
          testID="filing-content"
          style={{
            gap: theme.spacing.lg,
            paddingHorizontal: theme.spacing.lg,
            paddingTop: floats ? headHeight : theme.spacing.sm,
            // The button is under the keyboard while it is up.
            paddingBottom: Math.max(covered.bottom, keyboardHeight) + theme.spacing.lg,
          }}
        >
          {item.unavailable ? <CopyGate gate="unavailable" /> : null}
          {item.gone ? <ThemedText color="textMuted">{ITEM_GONE}</ThemedText> : null}
          {large ? head : null}
          {draft === null ? null : (
            <EntranceScope key={kind} plays={choices.turned}>
              <Entrance testID="filing-choices">
                {kind === 'category' ? (
                  <CategoryChoices
                    tree={tree}
                    filing={draft.filing}
                    found={search.categories}
                    unfolded={choices.unfolded}
                    onMove={choices.move}
                    onCheck={choices.check}
                    onMakeMain={choices.makeMain}
                    onFold={choices.fold}
                    shown={{ id: shown, ref: row }}
                    created={item.created.categories}
                    disabled={inactive}
                  />
                ) : kind === 'tags' ? (
                  <TagChoices
                    chosen={draft.tags}
                    existing={search.tags}
                    created={search.tagCreated}
                    missing={search.hasNoTag}
                    onAdd={choices.addTag}
                    onTakeOut={choices.takeOutTag}
                    disabled={inactive}
                  />
                ) : search.types.length === 0 ? (
                  <ThemedText color="textMuted" style={{ marginHorizontal: theme.spacing.lg }}>
                    {notFound.type}
                  </ThemedText>
                ) : (
                  <TypeChoices
                    types={search.types}
                    selected={draft.contentType}
                    onChoose={choices.giveType}
                    footnote={item.hasFiche ? filingTexts.keepsLayout : undefined}
                    disabled={inactive}
                  />
                )}
              </Entrance>
            </EntranceScope>
          )}
          {draft === null ? null : <CreationBlock creation={creation} />}
        </View>
      </ScrollView>
      {floats && opened !== null ? (
        <>
          <PageFade height={barHeight} />
          <FilingHead onHeight={setHeadHeight}>{head}</FilingHead>
          <FloatingBar testID="filing-bar" onHeight={setBarHeight}>
            <BarButton
              kind="ink"
              icon="checkmark"
              label={saveLabel(nameOf(tree, draft.filing.main), opened.filing.main === null)}
              alone
              disabled={inactive}
              onPress={item.save}
            />
          </FloatingBar>
        </>
      ) : null}
    </>
  );
}

function nameOf(tree: CategoryNode[], id: number | null): string | null {
  const found = id === null ? null : findInTree(tree, id);
  return found === null ? null : oneLine(found.category.name);
}

/** What the draft holds of each kind: « IA, Infra », the main category first. */
function valuesOf(
  { filing, contentType, tags }: Draft,
  tree: CategoryNode[],
  types: readonly components['schemas']['ContentType'][],
): Record<FilingKind, string> {
  const names = categoriesOf(filing).flatMap((id) => nameOf(tree, id) ?? []);
  const type = types.find(({ key }) => key === contentType);
  return {
    category: names.join(', ') || filingTexts.toSort,
    type: contentType === null ? filingTexts.none : oneLine(type?.name ?? contentType),
    tags: tags.join(', ') || filingTexts.none,
  };
}
