import { useContext, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { equivalentLabel, metricText, scaleQuantity } from '@/features/recipe/quantity';
import { holdsMetric, holdsNumber } from '@/features/recipe/reading';
import { CheckCircle } from '@/ui/CheckCircle';
import { menuAccessibility } from '@/ui/menuAccessibility';
import { Fold } from '@/ui/motion/Fold';
import { Inked, InkedColumn } from '@/ui/motion/Inked';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { Turned } from '@/ui/motion/Turned';
import { ThemedText } from '@/ui/ThemedText';
import type { TextSize } from '@/ui/theme/theme';
import { useTheme } from '@/ui/theme/useTheme';

import { useTitleOf } from '../Anchor';
import { ByYou } from '../ByYou';
import { plainRows, type PassageRow, type PassageValues } from '../editing/passageRows';
import { spokenKeyOf } from '../editing/passagesContext';
import { isShown, portionsTexts, recalculatedLabel } from '../texts';
import { ingredientRuns, type Ingredient } from './ingredientRuns';
import { KeptContext, PassageEntry, usePassage } from './PassageEntry';
import { PassageNote } from './PassageNote';
import { leftToIos, useIsAway, useTarget } from './PassageText';
import { useRows } from './rows';
import { SectionTitle } from './SectionTitle';

type Props = {
  ingredients: readonly Ingredient[];
  /** Their field, in a fiche whose passages can be changed. */
  at?: string;
  /** What their quantities are multiplied by; 1 as written. */
  factor: number;
  /** As `PassageText`. */
  writtenFor?: string | null;
  /** The indexes of the ticked ingredients. */
  ticked: ReadonlySet<number>;
  onToggle: (index: number) => void;
};

/** The quantity of an ingredient as it is shown, empty without one, and whether it is recalculated. */
export function amountOf(
  { quantity }: Ingredient,
  factor: number,
): { text: string; scaled: boolean } {
  return scaleQuantity(isShown(quantity) ? quantity : '', factor);
}

/**
 * The metric equivalent of its quantity, « ≈ 240 g » (RG-166); null without one, or when the source
 * gives its own beside it.
 */
function metricOf({ name, quantity, note }: Ingredient, factor: number): string | null {
  return isShown(quantity) && !holdsMetric(`${name} ${note ?? ''}`)
    ? metricText({ text: quantity, name, factor })
    : null;
}

type WithMetricProps = {
  ingredient: Ingredient;
  factor: number;
  size?: TextSize;
  struck?: boolean;
  /** Its words; what is under them comes last. */
  children: ReactNode;
};

/**
 * The words of an ingredient, its metric equivalent at their right on the first line, so that they make
 * a column; under them with an accessibility text size, as in the shopping list (`CheckRow`).
 */
export function WithMetric({
  ingredient,
  factor,
  size,
  struck = false,
  children,
}: WithMetricProps) {
  const theme = useTheme();
  const large = useAccessibilityTextSize();
  const metric = metricOf(ingredient, factor);
  if (metric === null) {
    return children;
  }
  return (
    <View
      // Drawn anew when the text size crosses the line: kept, the words keep the width they had.
      key={large ? 'under' : 'beside'}
      style={large ? { gap: theme.spacing.xxs } : [styles.withMetric, { gap: theme.spacing.md }]}
    >
      <View style={large ? null : styles.text}>{children}</View>
      <ThemedText
        size={size}
        color="textMuted"
        accessibilityLabel={equivalentLabel(metric)}
        style={[styles.metric, struck ? styles.struck : null]}
      >
        {metric}
      </ThemedText>
    </View>
  );
}

/** What is drawn at the place of each: an ingredient, or the line of a removed one. */
type Line = { ingredient: Ingredient; row: PassageRow };

const NO_ITEM: readonly string[] = [];

function useLines(at: string | undefined, ingredients: readonly Ingredient[]): readonly Line[] {
  const rows = useRows(at, NO_ITEM);
  return at === undefined || rows.length === 0
    ? plainRows(ingredients.map(({ name }) => name)).map((row, index) => ({
        ingredient: ingredients[index]!,
        row,
      }))
    : rows.flatMap((row) => (row.ingredient === null ? [] : [{ ingredient: row.ingredient, row }]));
}

/**
 * The ingredients of a recipe to tick (H2, H3, design D4): grouped as in the export, each run in
 * its box under its heading. A tick is shown, never written: it is not a change of the fiche (RG-164).
 * Once multiplied, a quantity is recalculated or says that it is not (RG-108). In the fiche the circle
 * ticks and the words lift; in « Pas à pas » a touch anywhere on the row ticks.
 */
export function Ingredients({
  ingredients,
  at,
  factor,
  writtenFor = null,
  ticked,
  onToggle,
}: Props) {
  const theme = useTheme();
  const lines = useLines(at, ingredients);
  return (
    <InkedColumn style={{ gap: theme.spacing.md }}>
      {ingredientRuns(lines.map(({ ingredient }) => ingredient)).map((run, runIndex) => (
        <InkedColumn key={runIndex} style={{ gap: theme.spacing.sm }}>
          {run.heading === null ? null : <SectionTitle title={run.heading} minor />}
          <InkedColumn
            style={[
              styles.box,
              {
                paddingHorizontal: theme.spacing.lg,
                borderRadius: theme.radius.card,
                borderColor: theme.colors.border,
                backgroundColor: theme.colors.surface,
              },
            ]}
          >
            {run.items.map(({ index, ingredient }, rowIndex) => {
              const { row } = lines[index]!;
              const { entry } = row;
              return (
                <Inked key={row.key}>
                  <PassageEntry
                    row={row}
                    aside={theme.spacing.lg}
                    style={{
                      borderTopWidth: rowIndex === 0 ? 0 : StyleSheet.hairlineWidth,
                      borderColor: theme.colors.border,
                    }}
                  >
                    <IngredientRow
                      row={row}
                      ingredient={ingredient}
                      factor={factor}
                      writtenFor={writtenFor}
                      checked={entry !== null && ticked.has(entry)}
                      onPress={() => (entry === null ? undefined : onToggle(entry))}
                    />
                  </PassageEntry>
                </Inked>
              );
            })}
          </InkedColumn>
        </InkedColumn>
      ))}
    </InkedColumn>
  );
}

type WordsProps = {
  ingredient: Ingredient;
  factor: number;
  checked: boolean;
  /** A long press selects and copies it: where a touch does something else than tick. */
  selectable?: boolean;
};

/** What the portions make an ingredient say, under it. */
function captionsOf({ quantity, note }: Ingredient, factor: number): string[] {
  const { text: amount, scaled } = scaleQuantity(isShown(quantity) ? quantity : '', factor);
  const captions: string[] = [];
  if (factor !== 1 && !scaled) {
    captions.push(amount === '' ? portionsTexts.missing : portionsTexts.kept);
  }
  if (factor !== 1 && isShown(note) && holdsNumber(note)) {
    captions.push(portionsTexts.note);
  }
  return captions;
}

/** An ingredient as VoiceOver reads it in the layer: all that `IngredientWords` draws. */
function spokenIngredient(ingredient: Ingredient, factor: number): string {
  const { name, note } = ingredient;
  const { text: amount, scaled } = amountOf(ingredient, factor);
  const metric = metricOf(ingredient, factor);
  const read = [
    scaled ? recalculatedLabel(amount) : amount,
    name,
    isShown(note) ? `(${note})` : '',
  ];
  return [
    read.filter((part) => part !== '').join(' '),
    ...(metric === null ? [] : [equivalentLabel(metric)]),
    ...captionsOf(ingredient, factor),
  ].join(', ');
}

/**
 * An ingredient as it is read, with what its portions make it say. A tick and a quantity that is
 * recalculated are seen to change it.
 */
function IngredientWords(words: WordsProps) {
  const theme = useTheme();
  const { ingredient, factor, checked } = words;
  const captions = captionsOf(ingredient, factor);
  const amounts = [amountOf(ingredient, factor).text, metricOf(ingredient, factor)];
  return (
    <View>
      <Turned face={JSON.stringify([checked, ...amounts])}>
        <Words {...words} />
      </Turned>
      <Fold open={captions.length > 0}>
        <View style={{ gap: theme.spacing.xxs, paddingTop: theme.spacing.xxs }}>
          {captions.map((caption) => (
            <ThemedText key={caption} size="caption" color="textMuted">
              {caption}
            </ThemedText>
          ))}
        </View>
      </Fold>
    </View>
  );
}

function Words({ ingredient, factor, checked, selectable }: WordsProps) {
  const { name, note } = ingredient;
  const { text: amount, scaled } = amountOf(ingredient, factor);
  const struck = checked ? styles.struck : null;
  return (
    <WithMetric ingredient={ingredient} factor={factor} struck={checked}>
      <ThemedText selectable={selectable} color={checked ? 'textMuted' : 'text'} style={struck}>
        {amount === '' ? null : (
          <ThemedText
            weight="semibold"
            color={checked ? 'textMuted' : scaled ? 'accent' : 'text'}
            style={struck}
          >
            {amount}
          </ThemedText>
        )}
        {amount === '' ? null : ' '}
        {name}
        {isShown(note) ? ' ' : null}
        {isShown(note) ? (
          <ThemedText color="textMuted" style={struck}>
            ({note})
          </ThemedText>
        ) : null}
      </ThemedText>
    </WithMetric>
  );
}

type RowProps = WordsProps & { row: PassageRow; writtenFor: string | null; onPress: () => void };

function IngredientRow({ row, writtenFor, onPress, ...drawn }: RowProps) {
  const theme = useTheme();
  const passage = usePassage(row);
  if (passage !== null) {
    return <TouchedRow {...passage} {...drawn} writtenFor={writtenFor} onPress={onPress} />;
  }
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: drawn.checked }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        {
          gap: theme.spacing.md,
          minHeight: theme.sizes.target,
          paddingVertical: theme.spacing.md,
          opacity: pressed ? 0.6 : 1,
        },
      ]}
    >
      <CheckCircle checked={drawn.checked} />
      <View style={styles.text}>
        <IngredientWords {...drawn} />
      </View>
    </Pressable>
  );
}

type TouchedRowProps = Omit<RowProps, 'row'> & NonNullable<ReturnType<typeof usePassage>>;

/**
 * The circle ticks, with what is around it up to the edge of the box; the words lift (design D9). One
 * checkbox for VoiceOver, whose actions are those of the passage.
 */
function TouchedRow({ passages, row, writtenFor, onPress, ...drawn }: TouchedRowProps) {
  const theme = useTheme();
  const { id } = row;
  const away = useIsAway(passages, id);
  const kept = useContext(KeptContext);
  const ofRow = ({ text, quantity }: PassageValues): Ingredient => ({
    ...drawn.ingredient,
    name: text,
    quantity,
  });
  useTarget(passages, row, {
    drawAdded: ({ text, quantity }) => (
      <IngredientWords
        factor={drawn.factor}
        checked={false}
        ingredient={{ name: text, quantity, group: null, note: null }}
      />
    ),
    read: (values) => spokenIngredient(ofRow(values), drawn.factor),
    draw: (values) => <IngredientWords {...drawn} ingredient={ofRow(values)} />,
    size: 'body',
    about: null,
    writtenFor,
    hippoFor: isShown(row.hippo?.quantity) ? writtenFor : null,
  });
  const raise = () => passages.raise(id);
  /** Something of the user is under it: there at once, where the layer lands, and folded once it is taken away. */
  const isOwn = row.changed !== null || row.mine !== null || row.annotation !== null;
  return (
    <>
      <Pressable
        ref={useTitleOf(spokenKeyOf(id))}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: drawn.checked }}
        {...menuAccessibility(passages.actionsOf(row))}
        onPress={onPress}
        hitSlop={{ left: theme.spacing.lg }}
        style={({ pressed }) => [
          styles.row,
          {
            gap: theme.spacing.md,
            minHeight: theme.sizes.target,
            opacity: pressed ? 0.6 : 1,
          },
        ]}
      >
        <CheckCircle checked={drawn.checked} />
        <Pressable
          testID="ingredient-words"
          accessible={false}
          onPress={raise}
          onLongPress={leftToIos}
          style={[
            styles.text,
            styles.words,
            { minHeight: theme.sizes.target, paddingVertical: theme.spacing.md },
          ]}
        >
          <View ref={useTitleOf(id)} style={{ opacity: away ? 0 : 1 }}>
            <IngredientWords {...drawn} selectable />
          </View>
        </Pressable>
      </Pressable>
      <Fold open={isOwn} still={isOwn}>
        {/* Under the words, whose own room at their bottom is above it. */}
        <View
          style={{
            marginTop: -theme.spacing.sm,
            marginLeft: theme.sizes.swatch + theme.spacing.md,
          }}
        >
          {row.changed === null && row.mine === null ? null : (
            <ByYou
              key={kept}
              added={row.mine !== null}
              away={away}
              arrives={kept > 0}
              onPress={raise}
            />
          )}
          <PassageNote passages={passages} row={row.annotation} />
        </View>
      </Fold>
    </>
  );
}

const styles = StyleSheet.create({
  box: {
    borderWidth: StyleSheet.hairlineWidth,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  text: {
    flex: 1,
  },
  words: {
    justifyContent: 'center',
  },
  withMetric: {
    flexDirection: 'row',
  },
  metric: {
    fontVariant: ['tabular-nums'],
  },
  struck: {
    textDecorationLine: 'line-through',
  },
});
