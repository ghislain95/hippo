import { Fragment } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { Odometer, type Rolls, type Write } from './Odometer';

type Props = Rolls & {
  /** What is written, its number in it: « Tech · 12 éléments ». */
  text: string;
  /** That number: the last one of the text that is written so. */
  number: number;
  write: Write;
  /** Of the row of words: `justifyContent: 'center'` for a text in the middle. */
  style?: StyleProp<ViewStyle>;
  /** In a control that is read by its own label: nothing of it is read apart. */
  silent?: boolean;
};

/** A space that iOS measures at the end of a word. */
const SPACE = '\u00a0';

/**
 * A text whose number rolls (`Odometer`), and which goes to the next line between two words as any
 * other. One text for VoiceOver, with its true number from the first image.
 */
export function OdometerText({ text, number, write, wait, held, style, silent = false }: Props) {
  const at = text.lastIndexOf(String(number));
  const before = wordsOf(text.slice(0, at));
  const after = wordsOf(text.slice(at + String(number).length));
  return (
    <View
      {...(!silent && { accessible: true, accessibilityRole: 'text', accessibilityLabel: text })}
      testID="odometer-text"
      style={[styles.line, style]}
    >
      {before.map((word, index) => (
        <Fragment key={index}>{write(word + SPACE)}</Fragment>
      ))}
      <View style={styles.number}>
        <Odometer value={number} wait={wait} held={held} write={write} />
        {after.length === 0 ? null : write(SPACE)}
      </View>
      {after.map((word, index) => (
        <Fragment key={index}>{write(index === after.length - 1 ? word : word + SPACE)}</Fragment>
      ))}
    </View>
  );
}

function wordsOf(text: string): string[] {
  return text.split(' ').filter((word) => word !== '');
}

const styles = StyleSheet.create({
  line: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  number: {
    flexDirection: 'row',
  },
});
