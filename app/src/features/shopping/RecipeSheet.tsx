import { Stack, type Href } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { components } from '@/api/schema.gen';
import { useCloseSheet } from '@/features/classification/useCloseSheet';
import { PortionsControl } from '@/features/fiche/templates/PortionsControl';
import { templateFor } from '@/features/fiche/templates/templateFor';
import { GONE, portionsTexts } from '@/features/fiche/texts';
import { CopyGate } from '@/features/offline/CopyGate';
import { shownFiche } from '@/features/offline/passages';
import { useFicheEntry } from '@/features/offline/useFicheEntry';
import { useShoppingList } from '@/features/offline/useShoppingList';
import { isKept, metricText, totalText } from '@/features/recipe/quantity';
import { originalPortions, readServings } from '@/features/recipe/servings';
import { Button } from '@/ui/Button';
import { HeaderButton } from '@/ui/HeaderButton';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { CheckRow } from './CheckRow';
import { capitalised } from './names';
import {
  choicesOf,
  factorOf,
  listedRecipe,
  saveGestures,
  type Choice,
  type ListedRecipe,
} from './recipe';
import { announceSavedPortions } from './savedPortions';
import { saveText, sheetTexts } from './texts';
import { useShoppingGestures } from './useShoppingGestures';

/** What the fiche shows when its sheet is opened. */
type Shown = {
  /** Its portions, or what its quantities are multiplied by. */
  chosen: number;
  /** The indexes of its ticked ingredients: already at home. */
  ticked: readonly number[];
};

/** The route of the sheet of a recipe: a formSheet above the tabs. */
export function recipeSheetHref(itemId: string, { chosen, ticked }: Shown): Href {
  return {
    pathname: '/shopping/[id]',
    params: { id: itemId, chosen: String(chosen), ticked: ticked.join(',') },
  };
}

/** What its parameters say; an unreadable one is left out. */
export function shownOf({ chosen, ticked }: { chosen?: string; ticked?: string }): Partial<Shown> {
  const portions = Number(chosen);
  return {
    chosen: portions > 0 && Number.isFinite(portions) ? portions : undefined,
    ticked: (ticked ?? '').split(',').filter(Boolean).map(Number),
  };
}

/**
 * « Ajouter aux courses » (RG-109, shopping-list design D6): the portions and the ingredients of a
 * recipe to put in the list, or those it holds. What is offered is taken once, when the copy has
 * been read: a sync does not move it under the finger.
 */
export function RecipeSheet({ itemId, shown }: { itemId: string; shown: Partial<Shown> }) {
  const theme = useTheme();
  const entry = useFicheEntry(itemId);
  const list = useShoppingList();
  const [opened, setOpened] = useState<Omit<ContentProps, 'shown'> | 'gone' | null>(null);

  if (opened === null && entry.settled && list.settled && list.value !== undefined) {
    const item = entry.value?.item;
    // As its user changed it (RG-164): what is ticked in the fiche is counted in the same ingredients.
    const choice = templateFor(item === undefined ? undefined : shownFiche(item).fiche);
    setOpened(
      item === undefined || choice.kind !== 'recipe'
        ? 'gone'
        : {
            itemId,
            title: item.title,
            fiche: choice.fiche,
            listed: listedRecipe(list.value.lines, itemId, choice.fiche.ingredients),
          },
    );
  }

  if (opened !== null && opened !== 'gone') {
    return <RecipeSheetContent {...opened} shown={shown} />;
  }
  return (
    <>
      <SheetBar />
      <ScrollView
        style={{ backgroundColor: theme.colors.background }}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ padding: theme.spacing.lg }}
      >
        {entry.unavailable || list.unavailable ? <CopyGate gate="unavailable" /> : null}
        {opened === 'gone' ? <ThemedText color="textMuted">{GONE}</ThemedText> : null}
      </ScrollView>
    </>
  );
}

/** « Annuler », then « Tous » or « Aucun » once there is something to check. */
function SheetBar({ toggleAll }: { toggleAll?: { label: string; onPress: () => void } }) {
  const close = useCloseSheet();
  return (
    <Stack.Screen
      options={{
        headerLeft: () => <HeaderButton label={sheetTexts.cancel} onPress={close} />,
        headerRight: toggleAll === undefined ? undefined : () => <HeaderButton {...toggleAll} />,
      }}
    />
  );
}

type ContentProps = {
  itemId: string;
  title: string;
  fiche: components['schemas']['FicheRecipe'];
  listed: ListedRecipe | null;
  shown: Partial<Shown>;
};

function RecipeSheetContent({ itemId, title, fiche, listed, shown }: ContentProps) {
  const theme = useTheme();
  const { bottom } = useSafeAreaInsets();
  const close = useCloseSheet();
  const make = useShoppingGestures();
  const saving = useRef(false);
  const [footerHeight, setFooterHeight] = useState(0);

  const servings = readServings(fiche.servings);
  const original = originalPortions(servings);
  const [chosen, setChosen] = useState(shown.chosen ?? original);

  const [offered] = useState(() => choicesOf(fiche.ingredients, listed?.lines ?? []));
  const choices = offered.map((choice) => ({
    ...choice,
    factor: factorOf(choice, { servings, chosen }, listed),
  }));
  const [checked, setChecked] = useState<ReadonlySet<number>>(
    () =>
      new Set(
        choices.flatMap(({ line, at }, index) =>
          (listed === null ? at !== null && !shown.ticked?.includes(at) : line !== null)
            ? [index]
            : [],
        ),
      ),
  );
  const all = checked.size === choices.length;

  const toggle = (index: number) => {
    const next = new Set(checked);
    if (!next.delete(index)) {
      next.add(index);
    }
    setChecked(next);
  };

  /** Closes the sheet once the list is changed; a second press meanwhile does nothing. */
  const change = async (...gestures: Parameters<typeof make>) => {
    if (saving.current) {
      return;
    }
    saving.current = true;
    if (await make(...gestures)) {
      announceSavedPortions(itemId, chosen);
      close();
    }
    saving.current = false;
  };
  const save = () =>
    change(
      ...saveGestures(
        { itemId, title, portions: servings === null ? null : chosen },
        choices.filter((_choice, index) => checked.has(index)),
      ),
    );
  const remove = () => change({ kind: 'remove', ids: (listed?.lines ?? []).map(({ id }) => id) });

  return (
    <>
      <SheetBar
        toggleAll={{
          label: all ? sheetTexts.none : sheetTexts.all,
          onPress: () => setChecked(new Set(all ? [] : choices.keys())),
        }}
      />
      <ScrollView
        testID="recipe-sheet"
        style={{ backgroundColor: theme.colors.background }}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{
          gap: theme.spacing.lg,
          padding: theme.spacing.lg,
          paddingBottom: theme.spacing.lg + footerHeight,
        }}
      >
        <PortionsControl
          portions={{ written: fiche.servings, servings, chosen }}
          onChange={setChosen}
        />
        <View
          style={[
            styles.rows,
            { borderRadius: theme.radius.card, backgroundColor: theme.colors.surface },
          ]}
        >
          {choices.map((choice, index) => (
            <CheckRow
              key={index}
              checked={checked.has(index)}
              name={capitalised(choice.name)}
              {...shownOfChoice(choice)}
              first={index === 0}
              onPress={() => toggle(index)}
            />
          ))}
        </View>
        {listed === null ? null : (
          <Pressable
            accessibilityRole="button"
            onPress={() => void remove()}
            style={({ pressed }) => [
              styles.remove,
              { minHeight: theme.sizes.target, opacity: pressed ? 0.6 : 1 },
            ]}
          >
            <ThemedText color="danger" style={styles.removeText}>
              {sheetTexts.remove}
            </ThemedText>
          </Pressable>
        )}
      </ScrollView>
      {/* Over the scroll view, after it: the native sheet looks for the scroll view first. */}
      <View
        onLayout={({ nativeEvent }) => setFooterHeight(nativeEvent.layout.height)}
        style={[
          styles.footer,
          {
            paddingHorizontal: theme.spacing.lg,
            paddingBottom: Math.max(bottom, theme.spacing.lg),
            borderTopColor: theme.colors.border,
            backgroundColor: theme.colors.background,
          },
        ]}
      >
        <Button
          label={saveText(checked.size, listed !== null)}
          disabled={checked.size === 0}
          onPress={() => void save()}
        />
      </View>
    </>
  );
}

/** What its row says: the amount, why the line is there, and whether it could not be recalculated. */
function shownOfChoice({ name, quantity, factor, at }: Choice & { factor: number }) {
  const share = quantity === null ? null : { text: quantity, factor };
  const written = share === null ? '' : totalText([share], { toBuy: false });
  // In metric first, as the list will show it (RG-166).
  const metric = share === null ? null : metricText({ ...share, name });
  return {
    amount: metric ?? written,
    detail: [
      ...(metric === null ? [] : [written]),
      ...(at === null ? [sheetTexts.left] : []),
      ...(share !== null && isKept(share) ? [portionsTexts.kept] : []),
    ].join(' · '),
  };
}

const styles = StyleSheet.create({
  rows: {
    overflow: 'hidden',
  },
  remove: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeText: {
    textAlign: 'center',
  },
  footer: {
    borderTopWidth: StyleSheet.hairlineWidth,
    bottom: 0,
    left: 0,
    position: 'absolute',
    right: 0,
  },
});
