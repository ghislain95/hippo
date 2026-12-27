import { useCallback, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
  type ViewInstance,
} from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Crossing } from '@/ui/art/Crossing';
import { InkFlood } from '@/ui/motion/InkFlood';
import { transitionOf } from '@/ui/motion/movements';
import { Words } from '@/ui/motion/Words';
import { ON_PICTURE } from '@/ui/onPicture';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { Title } from '@/ui/Title';
import { useFocusWhen } from '@/ui/useFocusWhen';
import { useReducedMotion } from '@/ui/useReducedMotion';

import { CLOSES, hundredTexts } from './hundredWords';
import type { ShownMoment } from './useMoment';

/** Where what is written starts, as a part of the window: under the way of the mascot. */
const TEXT_AT = 0.58;

/** Once the ink is there, how long the first word of each text waits (ms). */
const [TITLE_WAITS, SENTENCE_WAITS] = [500, 800];

type Props = ShownMoment & {
  /** Touched anywhere, or closed by VoiceOver. */
  onTouch: () => void;
  /** What is written is taller than the screen: it has to be scrolled. */
  onTall: () => void;
};

/**
 * The moment of a hundredth item, over the whole screen and its native bar (RG-153, hundredth-item design
 * D6): mounted while it lasts. Transparent, it leaves the review to be seen until the ink covers it, and
 * the colour of the clock to the screen under it: that one says it (`ScreenStatusBar`), `ModalStatusBar`
 * would do nothing here. What it fades off is that screen turned to ink (`HeldInk`), never the review.
 */
export function HundredMoment(props: Props) {
  return (
    <Modal transparent animationType="none" onRequestClose={props.onTouch}>
      <Surface {...props} />
    </Modal>
  );
}

/** The ink, then what is on it, which all fades as one. */
function Surface({ hundred, phase, onTouch, onTall }: Props) {
  const { spacing } = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const large = useAccessibilityTextSize();
  const reducedMotion = useReducedMotion();
  // With reduced motion the ink does not bring itself: it comes in a fade, from a first drawing unseen.
  const [drawn, setDrawn] = useState(false);
  const onDrawn = useCallback((view: ViewInstance | null) => {
    if (view !== null) {
      setDrawn(true);
    }
  }, []);
  const shown = phase !== 'leaves' && (drawn || !reducedMotion);
  const covers = phase !== 'floods';
  const surface = useFocusWhen(covers);
  const { title, sentence } = hundredTexts(hundred);
  return (
    <Animated.View
      ref={onDrawn}
      testID="hundred-moment"
      accessibilityViewIsModal
      // A finger laid while the ink spreads does not count, even lifted after: it may be the second of a
      // double touch on « Terminer la revue ».
      pointerEvents={phase === 'there' ? 'auto' : 'none'}
      style={[
        styles.fill,
        { opacity: shown ? 1 : 0 },
        transitionOf(reducedMotion ? 'fade' : 'sheet', 'opacity'),
      ]}
    >
      <InkFlood there={covers} />
      {covers || reducedMotion ? (
        <>
          <Crossing />
          <ScrollView
            testID="hundred-scroll"
            alwaysBounceVertical={false}
            indicatorStyle="white"
            onContentSizeChange={(_width, written) => {
              // At least as tall as the window, to the point.
              if (written > height + 1) {
                onTall();
              }
            }}
            style={styles.fill}
          >
            <Pressable
              ref={surface}
              accessibilityRole="button"
              accessibilityLabel={`${title} ${sentence}`}
              accessibilityHint={CLOSES}
              onAccessibilityEscape={onTouch}
              onPress={onTouch}
              style={{
                gap: spacing.md,
                justifyContent: large ? 'center' : 'flex-start',
                minHeight: height,
                paddingBottom: insets.bottom + spacing.xl,
                paddingHorizontal: spacing.xl,
                paddingTop: large ? insets.top + spacing.xl : TEXT_AT * height,
              }}
            >
              <Words
                text={title}
                wait={TITLE_WAITS}
                write={(text) => (
                  <Title
                    size={large ? 'subheading' : 'display'}
                    lineBreakStrategyIOS="push-out"
                    style={styles.written}
                  >
                    {text}
                  </Title>
                )}
              />
              <View style={{ paddingHorizontal: large ? 0 : spacing.lg }}>
                <Words
                  text={sentence}
                  wait={SENTENCE_WAITS}
                  write={(text) => (
                    <ThemedText lineBreakStrategyIOS="push-out" style={styles.written}>
                      {text}
                    </ThemedText>
                  )}
                />
              </View>
            </Pressable>
          </ScrollView>
        </>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
  written: {
    color: ON_PICTURE,
    textAlign: 'center',
  },
});
