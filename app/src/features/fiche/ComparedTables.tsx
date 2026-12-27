import { useRouter } from 'expo-router';
import {
  StyleSheet,
  useWindowDimensions,
  View,
  type StyleProp,
  type TextStyle,
} from 'react-native';

import { Inked, InkedColumn } from '@/ui/motion/Inked';
import { Pressable } from '@/ui/motion/Pressable';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import type { ComparedRow, ComparedTable } from './requests';
import { comparedRowLabel, comparisonTexts, isShown } from './texts';

/**
 * The width of the screen from which three columns fit, in points of the standard text size: below, a
 * word as long as « automatiquement » (106 points as a caption) is cut in two.
 */
const COLUMNS_FROM = 400;

/**
 * What this fiche and others say of the same points (RG-158, capture-note design D22), a table for
 * each other fiche: the point, « Ici », and the other one, whose title opens it. Too narrow for three
 * columns, a row is a small block, each side under its name. Nothing is cut.
 */
export function ComparedTables({ tables }: { tables: readonly ComparedTable[] }) {
  const theme = useTheme();
  const router = useRouter();
  const { width, fontScale } = useWindowDimensions();
  const stacked = width / fontScale < COLUMNS_FROM;
  return tables.map(({ id, title, rows }) => (
    <InkedColumn
      key={id}
      // Below each, the last included: « Retirer » is not one more row.
      style={{
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: theme.colors.border,
      }}
    >
      <Inked>
        <Header
          title={title}
          stacked={stacked}
          // Another item: `navigate` opens it above this fiche, once for two presses in a row.
          onOpen={() => router.navigate({ pathname: '/item/[id]', params: { id } })}
        />
      </Inked>
      {rows.map((row, at) => (
        <Inked key={`${at} ${row.aspect}`}>
          <Row row={row} title={title} stacked={stacked} />
        </Inked>
      ))}
    </InkedColumn>
  ));
}

type HeaderProps = { title: string; stacked: boolean; onOpen: () => void };

/** The names of the two sides, or the one of the other fiche alone: a stacked row says both. */
function Header({ title, stacked, onOpen }: HeaderProps) {
  const theme = useTheme();
  const space = { columnGap: theme.spacing.xs, paddingHorizontal: theme.spacing.lg };
  return (
    <View style={[styles.header, space]}>
      {stacked ? null : (
        <>
          <View style={styles.column} />
          <ThemedText size="caption" color="textMuted" weight="semibold" style={styles.column}>
            {comparisonTexts.here}
          </ThemedText>
        </>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={title}
        onPress={onOpen}
        drop={null}
        style={({ pressed }) => [
          styles.column,
          styles.title,
          {
            minHeight: theme.sizes.target,
            // Not in columns, each far wider than a target: Yoga takes a least width off before it
            // shares the rest, and the titles would leave their columns.
            minWidth: stacked ? theme.sizes.target : undefined,
            paddingVertical: theme.spacing.sm,
            opacity: pressed ? 0.6 : 1,
          },
        ]}
      >
        <ThemedText size={stacked ? 'callout' : 'caption'} color="accent" weight="semibold">
          {title}
        </ThemedText>
      </Pressable>
    </View>
  );
}

type RowProps = { row: ComparedRow; title: string; stacked: boolean };

/** One point, read at once by VoiceOver: what it is, then each side with its name. */
function Row({ row, title, stacked }: RowProps) {
  const theme = useTheme();
  const sides = [
    { name: comparisonTexts.here, text: row.here },
    { name: title, text: row.other },
  ];
  return (
    <View
      testID="compared-row"
      accessible
      accessibilityLabel={comparedRowLabel(row, title)}
      style={[
        stacked ? { gap: theme.spacing.xs } : [styles.columns, { columnGap: theme.spacing.xs }],
        {
          paddingHorizontal: theme.spacing.lg,
          paddingVertical: theme.spacing.sm,
          borderTopWidth: StyleSheet.hairlineWidth,
          borderTopColor: theme.colors.border,
        },
      ]}
    >
      <ThemedText
        size={stacked ? 'callout' : 'caption'}
        weight="semibold"
        style={stacked ? undefined : styles.column}
      >
        {row.aspect}
      </ThemedText>
      {sides.map(({ name, text }, side) =>
        stacked ? (
          <View key={side}>
            <ThemedText size="caption" color="textMuted">
              {name}
            </ThemedText>
            <SideText text={text} size="callout" />
          </View>
        ) : (
          <SideText key={side} text={text} size="caption" style={styles.column} />
        ),
      )}
    </View>
  );
}

type SideTextProps = { text: string; size: 'callout' | 'caption'; style?: StyleProp<TextStyle> };

/** What a fiche says of a point, or that it says nothing of it. */
function SideText({ text, size, style }: SideTextProps) {
  return isShown(text) ? (
    <ThemedText size={size} style={style}>
      {text}
    </ThemedText>
  ) : (
    <ThemedText size={size} color="textMuted" style={style}>
      {comparisonTexts.silent}
    </ThemedText>
  );
}

const styles = StyleSheet.create({
  header: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  columns: {
    flexDirection: 'row',
  },
  column: {
    flex: 1,
  },
  title: {
    justifyContent: 'center',
  },
});
