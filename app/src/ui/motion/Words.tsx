import { useCallback, useRef, useState, type ReactElement } from 'react';
import { StyleSheet, View, type LayoutChangeEvent, type ViewInstance } from 'react-native';
import Animated from 'react-native-reanimated';

import { useReducedMotion } from '@/ui/useReducedMotion';

import { balancedWidth } from './balancedWidth';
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
 * alone on a screen, in a control read by its own label: VoiceOver would meet them one by one. Its lines
 * are about as long (`balancedWidth`), so that a last word is seldom alone on its own. With reduced motion
 * it is one text, there at once, and `write` asks iOS not to leave that word alone (`lineBreakStrategyIOS`).
 */
export function Words(props: Props) {
  const reducedMotion = useReducedMotion();
  return reducedMotion ? props.write(props.text) : <EnteringWords {...props} />;
}

/**
 * Drawn twice in the same turn, unseen at first: Reanimated is given a movement once React has drawn the
 * view, and lays its first image over the next drawing (`Title`, the same). Drawn once, the words would
 * be seen for an image, then wait for their turn. If nothing plays, they are there.
 *
 * Its lines are balanced once iOS has measured the words, while they still wait for their turn. The room
 * they leave is a padding: the row stays as wide as it was measured.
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
  const measured = useRef<{ room: number; widths: number[] }>({ room: 0, widths: [] });
  const [aside, setAside] = useState(0);
  const balance = () => {
    const { room, widths } = measured.current;
    // Told one by one, in any order.
    if (room > 0 && words.every((_, order) => widths[order] !== undefined)) {
      setAside((room - (balancedWidth(widths, room) ?? room)) / 2);
    }
  };
  return (
    <View
      ref={onDrawn}
      testID="words"
      onLayout={({ nativeEvent }) => {
        measured.current.room = nativeEvent.layout.width;
        balance();
      }}
      style={[styles.line, { opacity: drawn ? 1 : 0, paddingHorizontal: aside }]}
    >
      {words.map((word, order) => (
        <Animated.View
          key={order}
          testID="word"
          onLayout={({ nativeEvent }: LayoutChangeEvent) => {
            measured.current.widths[order] = nativeEvent.layout.width;
            balance();
          }}
          style={[styles.word, enterings[order]]}
        >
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
