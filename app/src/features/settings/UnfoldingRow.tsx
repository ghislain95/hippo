import { Children, Fragment, isValidElement, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { FoldArrow } from '@/ui/FoldArrow';
import { Fold } from '@/ui/motion/Fold';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { useReducedMotion } from '@/ui/useReducedMotion';

import { RowWords, useRowStyle } from './SettingsRow';

type Props = {
  icon: ReactNode;
  title: string;
  /** What it already says folded, at its end. */
  value?: ReactNode;
  /** The same for VoiceOver, after its title. */
  valueLabel?: string;
  /** The rows it unfolds. */
  children: ReactNode;
};

/**
 * A row of Réglages that unfolds others in its group (bare-screens design D5), folded each time Réglages
 * opens. What it unfolds is under its title, past the plates.
 */
export function UnfoldingRow({ icon, title, value, valueLabel, children }: Props) {
  const theme = useTheme();
  const row = useRowStyle();
  const reducedMotion = useReducedMotion();
  const [expanded, setExpanded] = useState(false);
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={valueLabel === undefined ? title : `${title} : ${valueLabel}`}
        accessibilityState={{ expanded }}
        onPress={() => setExpanded(!expanded)}
        style={({ pressed }) => [
          row,
          { backgroundColor: pressed ? theme.colors.border : undefined },
        ]}
      >
        {icon}
        <RowWords>
          <ThemedText>{title}</ThemedText>
          {value}
        </RowWords>
        <FoldArrow expanded={expanded} reducedMotion={reducedMotion} />
      </Pressable>
      <Fold open={expanded}>
        <UnfoldedRows>{children}</UnfoldedRows>
      </Fold>
    </View>
  );
}

/** Where the words of a row start, past its plate. */
function useWordsAt(): number {
  const { sizes, spacing } = useTheme();
  return spacing.lg + sizes.chip + spacing.md;
}

/** Rows under the one they come from: a hairline above each, from where the words start. */
export function UnfoldedRows({ children }: { children: ReactNode }) {
  const theme = useTheme();
  const wordsAt = useWordsAt();
  return Children.toArray(children).map((child, index) => (
    // Its own key, or the one of its place (`Children.toArray`).
    <Fragment key={isValidElement(child) ? child.key : index}>
      <View
        style={[
          styles.line,
          {
            backgroundColor: theme.colors.border,
            marginLeft: wordsAt,
          },
        ]}
      />
      {child}
    </Fragment>
  ));
}

/** A muted note among those rows, where their words start. */
export function UnfoldedNote({ children, testID }: { children: string; testID?: string }) {
  const theme = useTheme();
  const wordsAt = useWordsAt();
  return (
    <ThemedText
      testID={testID}
      size="caption"
      color="textMuted"
      style={{
        paddingLeft: wordsAt,
        paddingRight: theme.spacing.lg,
        paddingVertical: theme.spacing.md,
      }}
    >
      {children}
    </ThemedText>
  );
}

const styles = StyleSheet.create({
  line: {
    height: StyleSheet.hairlineWidth,
  },
});
