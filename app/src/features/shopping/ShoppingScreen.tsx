import { Stack, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { confirm } from '@/features/classification/dialogs';
import { useOpenLibrary } from '@/features/library/openLibrary';
import { ShelfSection } from '@/features/library/shelves/ShelfSection';
import { CopyGate, gateMessages } from '@/features/offline/CopyGate';
import { listContentTypes } from '@/features/offline/queries';
import { SyncLineOf, useSaidSync } from '@/features/offline/SyncLine';
import type { ShoppingLine } from '@/features/offline/shopping';
import { useCopyGate } from '@/features/offline/useCopyGate';
import { useCopyQuery } from '@/features/offline/useCopyQuery';
import { useShoppingList } from '@/features/offline/useShoppingList';
import { useRequestSync, useSyncSelector } from '@/features/offline/useSyncState';
import { Button } from '@/ui/Button';
import type { MenuAction } from '@/ui/ContextMenu';
import { headerMenu } from '@/ui/headerIcon';
import { Fold } from '@/ui/motion/Fold';
import { FoldRows } from '@/ui/motion/FoldRows';
import { movements } from '@/ui/motion/movements';
import { stateIcons } from '@/ui/stateIcons';
import { StateMessage } from '@/ui/StateMessage';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { useKeyboardHeight } from '@/ui/useKeyboardHeight';

import { AISLES, aisleOf } from './aisles';
import { CheckRow } from './CheckRow';
import { shoppingRows, type ShoppingRow } from './rows';
import { ShoppingField } from './ShoppingField';
import {
  aisleTitles,
  basketTitle,
  emptyConfirmation,
  listTexts,
  seeRecipeText,
  waitingText,
} from './texts';
import { useShoppingGestures } from './useShoppingGestures';
import { useTicks } from './useTicks';

const NONE: readonly ShoppingLine[] = [];

/** How far the shadow of a group of rows goes (points). */
const SHADOW = 16;

/**
 * The shopping list (RG-109, shopping-list design D7): what is left to buy by aisle, then what is in
 * the basket. Read from the copy and changed through the queue, with or without network.
 */
export function ShoppingScreen() {
  const theme = useTheme();
  const router = useRouter();
  const keyboardHeight = useKeyboardHeight();
  const make = useShoppingGestures();
  const { value: list, unavailable } = useShoppingList();
  const isUnavailable = useCopyGate(unavailable) === 'unavailable';
  const lines = list?.lines ?? NONE;
  const { places, toggle } = useTicks(lines);
  /** What the list holds, which its texts and its gestures follow at once. */
  const rows = useMemo(() => shoppingRows(lines), [lines]);
  const ticked = rows.filter((row) => row.ticked);
  /** Where it is drawn: a row just ticked is not yet in the basket. */
  const drawn = useMemo(() => shoppingRows(lines, places), [lines, places]);
  const left = drawn.filter(({ inBasket }) => !inBasket);
  const basket = drawn.filter(({ inBasket }) => inBasket);

  const removeRows = (gone: readonly ShoppingRow[]) =>
    make({ kind: 'remove', ids: gone.flatMap(({ ids }) => ids) });

  const removeTicked = async () => {
    if (await removeRows(ticked)) {
      AccessibilityInfo.announceForAccessibility(listTexts.tickedRemoved);
    }
  };

  const empty = async () => {
    // The rows seen when it was asked: one the other iPhone adds meanwhile stays.
    if (await confirm(emptyConfirmation)) {
      await removeRows(rows);
    }
  };

  const actionsOf = (row: ShoppingRow): MenuAction[] => {
    const held = row.recipes.filter(({ id }) => list?.recipes.includes(id));
    return [
      ...held.map(({ id, title }) => ({
        key: id,
        title: seeRecipeText(title, held.length > 1),
        icon: 'book' as const,
        onPress: () => router.navigate({ pathname: '/item/[id]', params: { id } }),
      })),
      {
        key: 'remove',
        title: listTexts.remove,
        icon: 'trash',
        destructive: true,
        onPress: () => void removeRows([row]),
      },
    ];
  };

  const rowsOf = (shown: readonly ShoppingRow[]) => (
    <FoldRows>
      {shown.map((row, index) => (
        <CheckRow
          key={row.key}
          checked={row.ticked}
          name={row.name}
          detail={row.detail}
          detailLabel={row.detailLabel}
          amount={row.amount}
          listed
          first={index === 0}
          onPress={() => void toggle(row)}
          actions={actionsOf(row)}
        />
      ))}
    </FoldRows>
  );
  /** A part of the page that comes and goes with what it holds. */
  const part = { gap: theme.spacing.lg, bleed: SHADOW };

  return (
    <>
      <Stack.Screen
        options={{
          unstable_headerRightItems: () => [
            headerMenu(theme, {
              label: listTexts.more,
              actions: [
                {
                  key: 'empty',
                  title: listTexts.empty,
                  icon: 'trash',
                  destructive: true,
                  disabled: rows.length === 0,
                  onPress: () => void empty(),
                },
              ],
            }),
          ],
        }}
      />
      <ScrollView
        testID="shopping-list"
        style={{ backgroundColor: theme.colors.background }}
        contentInsetAdjustmentBehavior="automatic"
        // A row is ticked while the next line is being typed.
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        contentContainerStyle={{
          gap: theme.spacing.lg,
          padding: theme.spacing.lg,
          paddingTop: theme.spacing.sm,
          paddingBottom: theme.spacing.lg + keyboardHeight,
        }}
      >
        {/* Anew once the list is read: what it says then is simply there. */}
        <Worth key={list === undefined ? 'reading' : 'read'} waiting={list?.waiting ?? 0} />
        {isUnavailable ? <CopyGate gate="unavailable" /> : null}
        {isUnavailable || list === undefined ? null : (
          <>
            <ShoppingField />
            {AISLES.map((aisle) => {
              const own = left.filter(({ name }) => aisleOf(name) === aisle);
              return (
                <Fold key={aisle} open={own.length > 0} {...part}>
                  <ShelfSection heading={<Heading title={aisleTitles[aisle]} />}>
                    {rowsOf(own)}
                  </ShelfSection>
                </Fold>
              );
            })}
            <Fold open={basket.length > 0} {...part}>
              <ShelfSection
                heading={
                  <View style={[styles.line, styles.basket]}>
                    <Heading title={basketTitle(ticked.length)} />
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => void removeTicked()}
                      style={({ pressed }) => [
                        styles.removeTicked,
                        { minHeight: theme.sizes.target, opacity: pressed ? 0.6 : 1 },
                      ]}
                    >
                      <ThemedText size="callout" weight="semibold" color="accent">
                        {listTexts.removeTicked}
                      </ThemedText>
                    </Pressable>
                  </View>
                }
              >
                {rowsOf(basket)}
              </ShelfSection>
            </Fold>
            <Fold open={!list.received || rows.length === 0} gap={theme.spacing.lg}>
              {!list.received ? <NotReceived /> : <NothingToBuy />}
            </Fold>
          </>
        )}
      </ScrollView>
    </>
  );
}

function Heading({ title }: { title: string }) {
  return (
    <ThemedText size="caption" weight="semibold" color="textMuted" accessibilityRole="header">
      {title}
    </ThemedText>
  );
}

/** An empty list the server never gave says nothing of what there is to buy. */
function NotReceived() {
  const requestSync = useRequestSync();
  const kind = useSyncSelector((state) => state.kind);
  // While it is asked again, the reason before stays.
  const [cause, setCause] = useState(kind);
  if (kind !== cause && kind !== 'syncing' && kind !== 'resyncing') {
    setCause(kind);
  }
  const { icon, text } =
    cause === 'tokenRefused' || cause === 'failed'
      ? gateMessages[cause]
      : { icon: stateIcons.noAnswer, text: listTexts.notReceivedHint };
  return (
    <StateMessage icon={icon} title={listTexts.notReceived} text={text}>
      <Button label={listTexts.retry} onPress={() => void requestSync()} />
    </StateMessage>
  );
}

function NothingToBuy() {
  const openLibrary = useOpenLibrary();
  const { value: recipes } = useCopyQuery(['recipe-type'], async (db) =>
    (await listContentTypes(db)).find(
      ({ key, item_count: count }) => key === 'recipe' && count > 0,
    ),
  );
  return (
    <StateMessage icon="cart" title={listTexts.nothing} text={listTexts.nothingHint}>
      {recipes === undefined ? null : (
        <Button
          label={listTexts.seeRecipes}
          kind="secondary"
          onPress={() => openLibrary({ kind: 'type', id: recipes.key, name: recipes.name })}
        />
      )}
    </StateMessage>
  );
}

/** What the list is worth: the line of the sync, then how many changes wait; nothing without either. */
function Worth({ waiting }: { waiting: number }) {
  const theme = useTheme();
  const said = useSaidSync();
  const lasts = useLasting(waiting > 0);
  return (
    <Fold open={said !== null || lasts} gap={theme.spacing.lg}>
      <View testID="shopping-worth" style={[styles.line, { columnGap: theme.spacing.xs }]}>
        {said === null ? null : <SyncLineOf {...said} />}
        {!lasts ? null : (
          <ThemedText size="caption" color="textMuted" accessibilityLabel={waitingText(waiting)}>
            {said === null ? waitingText(waiting) : `· ${waitingText(waiting)}`}
          </ThemedText>
        )}
      </View>
    </Fold>
  );
}

/**
 * Whether something waits, once it has for a moment: a change sent at once would move the list down and up
 * again, under the finger that ticks. What waits when it is first drawn is said at once.
 */
function useLasting(waits: boolean): boolean {
  const [lasts, setLasts] = useState(waits);
  if (!waits && lasts) {
    setLasts(false);
  }
  useEffect(() => {
    if (!waits) {
      return;
    }
    const timer = setTimeout(() => setLasts(true), movements.trace.duration);
    return () => clearTimeout(timer);
  }, [waits]);
  return waits && lasts;
}

const styles = StyleSheet.create({
  line: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  basket: {
    justifyContent: 'space-between',
  },
  removeTicked: {
    justifyContent: 'center',
  },
});
