import { useCallback, useState, type ReactElement } from 'react';
import { StyleSheet, View, type ViewInstance } from 'react-native';
import Animated from 'react-native-reanimated';

import { useReducedMotion } from '@/ui/useReducedMotion';

import { entranceOf, WORD_STEP } from './movements';

type Props = {
  text: string;
  /** How long its first word waits (ms): what brings the text comes first. */
  wait: number;
  /** Writes a word, or the whole text with reduced motion: a `ThemedText` or a `Title`, in the middle. */
  write: (text: string) => ReactElement;
};

/** A space that iOS measures at the end of a word. */
const SPACE = '\u00a0';

/**
 * A text in the middle of its lines that enters word after word, once, when it is first drawn
 * (hundredth-item design D9): each as an `Entrance`, but in turn up to the last. For a few words that are
 * alone on a screen, in a control read by its own label: VoiceOver would meet them one by one. With reduced
 * motion it is one text, there at once.
 */
export function Words(props: Props) {
  const reducedMotion = useReducedMotion();
  return reducedMotion ? props.write(props.text) : <EnteringWords {...props} />;
}

/**
 * Drawn twice in the same turn, unseen at first: Reanimated is given a movement once React has drawn the
 * view, and lays its first image over the next drawing (`Title`, the same). Drawn once, the words would
 * be seen for an image, then wait for their turn. If nothing plays, they are there.
 */
function EnteringWords({ text, wait, write }: Props) {
  const [drawn, setDrawn] = useState(false);
  const onDrawn = useCallback((row: ViewInstance | null) => {
    if (row !== null) {
      setDrawn(true);
    }
  }, []);
  // Decided once: another animation given later would play again.
  const [enterings] = useState(() =>
    text.split(' ').map((_, order) => entranceOf('content', 0, false, wait + order * WORD_STEP)),
  );
  const words = text.split(' ');
  return (
    <View ref={onDrawn} testID="words" style={[styles.line, { opacity: drawn ? 1 : 0 }]}>
      {words.map((word, order) => (
        <Animated.View key={order} testID="word" style={[styles.word, enterings[order]]}>
          {write(order === words.length - 1 ? word : word + SPACE)}
        </Animated.View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  line: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  // At the largest text sizes, one wider than its line goes on under itself.
  word: {
    flexShrink: 1,
  },
});
