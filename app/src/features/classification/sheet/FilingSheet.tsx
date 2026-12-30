import { Stack, useRouter } from 'expo-router';
import { useEffect, useEffectEvent, useMemo, useRef } from 'react';
import {
  Keyboard,
  ScrollView,
  View,
  type ScrollViewInstance,
  type ViewInstance,
} from 'react-native';

import type { components } from '@/api/schema.gen';
import { CopyGate } from '@/features/offline/CopyGate';
import type { CategoryNode } from '@/features/offline/categoryTree';
import type { Filing } from '@/features/offline/itemCategories';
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
import { onCreated, type CreatedEvent } from '../createdEvents';
import { placeOffered } from '../creation';
import { categoriesOf } from '../filing';
import { filingTexts, notFound, saveLabel } from '../filingTexts';
import { useFlightPlace } from '../flight/flight';
import { oneLine } from '../names';
import { useIsShown } from '../useCloseSheet';
import { CategoryChips } from './CategoryChips';
import { CategoryChoices } from './CategoryChoices';
import { CreationBlock } from './CreationBlock';
import { FilingField } from './FilingField';
import { FilingHead, useHeadHeight } from './FilingHead';
import { FilingKinds, type FilingKind } from './FilingKinds';
import { TagChoices } from './TagChoices';
import { TypeChoices } from './TypeChoices';
import { useChoices, useFiledKind } from './useChoices';
import { useCreation } from './useCreation';
import { useFilingDraft, type Draft } from './useFilingDraft';
import { useShownRow } from './useShownRow';
import { useWriting } from './useWriting';

type Props = {
  itemId: string;
  /** What was touched to come here: the kind shown first. */
  opensOn: FilingKind;
  /** The word that was touched to come here. */
  title: string;
};

/**
 * « Ranger » (filing-sheet): the one sheet that files an item, its categories, its type and its tags,
 * found by one field. Nothing is written before its button, which writes what changed and closes it.
 *
 * The kinds and the field stay over the list, and the button at the bottom; at the accessibility sizes
 * all of it scrolls and the button is in the bar of the sheet (design D6).
 */
export function FilingSheet({ itemId, opensOn, title }: Props) {
  const theme = useTheme();
  const router = useRouter();
  const large = useAccessibilityTextSize();
  const writing = useWriting();
  const { inactive } = writing;
  const item = useFilingDraft(itemId, writing);
  const { opened, draft, tree } = item;

  const keyboardHeight = useKeyboardHeight();
  const field = useFiledKind(opensOn);
  const { kind, typed, chips } = field;
  const [headHeight, setHeadHeight, headTold] = useHeadHeight(chips);
  const [barHeight, setBarHeight] = useBarHeight();
  const floats = !large && draft !== null;
  const covered = { headHeight: floats ? headHeight : 0, bottom: floats ? barHeight : 0 };
  const scroll = useRef<ScrollViewInstance>(null);
  const content = useRef<ViewInstance>(null);
  const row = useRef<ViewInstance>(null);
  const { shown, ...list } = useShownRow({
    scroll,
    content,
    row,
    ...covered,
    headTold,
    chips,
    keyboardHeight,
    onPlaced: useFlightPlace(),
  });
  const isOnTop = useIsShown();
  // The keyboard of the card over the sheet is not its own.
  const typedIn = useMemo(
    () => ({
      get current() {
        return isOnTop() ? scroll.current : null;
      },
    }),
    [isOnTop],
  );
  const reveal = useRevealFocused(typedIn, content);
  /** Another text is another name: what refused the last one no longer holds. */
  const forgetTaken = useRef<() => void>(() => undefined);
  const choices = useChoices(
    { ...item, isWriting: writing.isWriting },
    { field, ...list, onTyped: () => forgetTaken.current() },
  );
  const { search } = choices;
  const creation = useCreation({
    kind,
    typed,
    types: item.types,
    writing,
    onType: choices.onTypeCreated,
  });

  useEffect(() => {
    forgetTaken.current = creation.forgetTaken;
  });

  /** The card of a new category, over the sheet: what is typed is its name. */
  const newCategory = () => {
    // Two touches at once open one: `navigate` goes to the same route.
    if (writing.isWriting()) {
      return;
    }
    Keyboard.dismiss();
    const { name } = creation;
    const parent = placeOffered(tree, draft?.filing.main ?? null);
    router.navigate({
      pathname: '/category/new',
      params: {
        item: itemId,
        ...(name === '' ? {} : { name }),
        ...(parent === null ? {} : { parent: String(parent) }),
      },
    });
  };
  const hear = useEffectEvent(({ category, itemId: of, shown: isStill }: CreatedEvent) => {
    if (of !== itemId) {
      return false;
    }
    choices.onCategoryCreated(category, isStill);
    return true;
  });
  useEffect(() => onCreated((event) => hear(event)), []);

  const filed = draft === null ? [] : categoriesIn(tree, draft.filing);
  const head =
    draft === null ? null : (
      <>
        <FilingKinds
          values={valuesOf(draft, filed, item.types)}
          several={filed.length > 1}
          open={kind}
          onOpen={choices.open}
          disabled={creation.sending}
        />
        {chips ? (
          <CategoryChips categories={filed} onTakeOut={choices.takeOut} disabled={inactive} />
        ) : null}
        <FilingField
          kind={kind}
          value={typed}
          onChange={choices.onChangeText}
          onFocus={choices.onFocus}
          onReturn={choices.onReturn}
          error={creation.error}
          editable={!creation.sending}
          onNew={kind === 'category' ? newCategory : undefined}
          disabled={inactive}
        />
      </>
    );

  return (
    <>
      <Stack.Screen
        options={{
          title,
          headerLeft: () => (
            <HeaderButton label={filingTexts.cancel} onPress={() => router.back()} />
          ),
          headerRight: large
            ? () => (
                <HeaderButton
                  label={filingTexts.save}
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
        onScroll={list.onScroll}
        onContentSizeChange={reveal}
        scrollIndicatorInsets={{ top: covered.headHeight, bottom: covered.bottom }}
      >
        <View
          ref={content}
          testID="filing-content"
          style={{
            gap: theme.spacing.lg,
            paddingHorizontal: theme.spacing.lg,
            // Clear of the fade: the bar may be a little less high than it is said to be.
            paddingTop: floats ? headHeight + theme.spacing.lg : theme.spacing.sm,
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
                    still={choices.still}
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
                    searches={typed.trim() !== ''}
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
          {draft === null ? null : (
            <CreationBlock
              creation={creation}
              onNewCategory={kind === 'category' ? newCategory : undefined}
              disabled={inactive}
            />
          )}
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
              label={saveLabel(
                filed.map(({ name }) => oneLine(name)),
                opened.filing.main === null,
              )}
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

/** The categories of a filing, the main one first. */
function categoriesIn(tree: CategoryNode[], filing: Filing): CategoryNode[] {
  return categoriesOf(filing).flatMap((id) => findInTree(tree, id)?.category ?? []);
}

/** What the draft holds of each kind: « IA, Infra », the main category first. */
function valuesOf(
  { contentType, tags }: Draft,
  categories: readonly CategoryNode[],
  types: readonly components['schemas']['ContentType'][],
): Record<FilingKind, string> {
  const names = categories.map(({ name }) => oneLine(name));
  const type = types.find(({ key }) => key === contentType);
  return {
    category: names.join(', ') || filingTexts.toSort,
    type: contentType === null ? filingTexts.none : oneLine(type?.name ?? contentType),
    tags: tags.join(', ') || filingTexts.none,
  };
}
