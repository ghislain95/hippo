import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Modal,
  StyleSheet,
  useWindowDimensions,
  View,
  type ImageLoadEvent,
  type ImageURISource,
} from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { Icon } from '@/ui/Icon';
import { GestureRoot } from '@/ui/motion/GestureRoot';
import { timingOf } from '@/ui/motion/movements';
import { Pressable } from '@/ui/motion/Pressable';
import { useTheme } from '@/ui/theme/useTheme';
import { useReducedMotion } from '@/ui/useReducedMotion';

import type { Frame } from './editing/place';
import { heldIn, laidOutAt, onTheWay, pulledTo, standOver, VIEWER, type Stand } from './imageStand';
import { imageTexts } from './texts';
import { useImageGestures } from './useImageGestures';

type Content = {
  source: ImageURISource;
  /** What VoiceOver says of the image: the item's title. */
  label: string;
  /** Its width for one point of height; null until it is known: it then holds in the whole window. */
  ratio: number | null;
  /** Where it is on the page as it opens, in the window: it grows from there. Null: it rises. */
  from: Frame | null;
  /** The same as it closes. */
  placeOf: () => Frame | null;
  /** Its image is there: until then, the one of the page is all there is to see. */
  onLoad: (event: ImageLoadEvent) => void;
  /** Once it is gone. */
  onClose: () => void;
};

type Props = Content & { visible: boolean };

/**
 * An image full screen, whole (G5, design D15): it grows from its place on the page, over a ground that
 * comes with it, and goes back there. Two fingers or a double tap make it larger; pulled down, its ground
 * clears, and it closes. With reduced motion, it only fades in and out.
 */
export function ImageViewer({ visible, ...content }: Props) {
  // iOS may keep the content of a `Modal` that is gone: each opening has its own.
  const [shown, setShown] = useState(visible);
  const [opening, setOpening] = useState(0);
  if (shown !== visible) {
    setShown(visible);
    setOpening(visible ? opening + 1 : opening);
  }
  return (
    <Modal
      testID="image-viewer"
      visible={visible}
      // The page is seen around it as it comes and goes, which it does itself.
      transparent
      animationType="none"
      onRequestClose={content.onClose}
    >
      <GestureRoot>
        <Viewer key={opening} {...content} />
      </GestureRoot>
    </Modal>
  );
}

/** The setting of now decides (`useReducedMotion`), not the one Reanimated read at the launch. */
const TIMINGS = {
  comes: { ...timingOf('sheet'), reduceMotion: ReduceMotion.Never },
  goes: { ...timingOf('leave'), reduceMotion: ReduceMotion.Never },
  fades: timingOf('fade'),
};

function Viewer({ source, label, ratio, from, placeOf, onLoad, onClose }: Content) {
  const { colors, radius, sizes, spacing } = useTheme();
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const { width, height, scale: density } = useWindowDimensions();
  const window = useMemo(() => ({ width, height }), [width, height]);
  const held = useMemo(() => (ratio === null ? window : heldIn(ratio, window)), [ratio, window]);
  const larger = laidOutAt(held, window, density);
  const laidOut = { width: held.width * larger, height: held.height * larger };
  /** From 0, on the page, to 1, full screen. */
  const opened = useSharedValue(0);
  const home = useSharedValue<Stand | null>(from && standOver(from, held, window));
  const [leaves, setLeaves] = useState(false);

  const isLeaving = useRef(false);
  const close = useCallback(() => {
    if (isLeaving.current) {
      return;
    }
    isLeaving.current = true;
    setLeaves(true);
    const place = placeOf();
    home.set(place && standOver(place, held, window));
    opened.set(
      withTiming(0, reducedMotion ? TIMINGS.fades : TIMINGS.goes, (finished) => {
        if (finished) {
          scheduleOnRN(onClose);
        }
      }),
    );
  }, [held, home, onClose, opened, placeOf, reducedMotion, window]);
  const { gesture, x, y, scale, pull } = useImageGestures({
    held,
    window,
    reducedMotion,
    onClose: close,
  });

  useEffect(() => {
    opened.set(withTiming(1, reducedMotion ? TIMINGS.fades : TIMINGS.comes));
    // It opens once: another setting meanwhile does not open it again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const image = useAnimatedStyle(() => {
    const pulled = pull.get();
    const there: Stand = {
      x: x.get() + pulled.x,
      y: y.get() + pulled.y,
      scale: scale.get() * pulledTo(pulled.y, window).scale,
    };
    const place = home.get();
    const part = opened.get();
    const at = reducedMotion || place === null ? there : onTheWay(place, there, part);
    const under = reducedMotion || place !== null ? 0 : VIEWER.rise * (1 - part);
    return {
      opacity: reducedMotion || place === null ? part : 1,
      transform: [{ translateX: at.x }, { translateY: at.y + under }, { scale: at.scale / larger }],
    };
  });
  const ground = useAnimatedStyle(() => ({
    opacity: opened.get() * pulledTo(pull.get().y, window).ground,
  }));

  return (
    <View
      testID="image-viewer-content"
      style={styles.viewer}
      pointerEvents={leaves ? 'none' : 'auto'}
      // The fiche is still there behind it.
      accessibilityViewIsModal
      onAccessibilityEscape={close}
    >
      <Animated.View
        testID="image-ground"
        style={[styles.ground, { backgroundColor: colors.background }, ground]}
      />
      <GestureDetector gesture={gesture}>
        {/* As large as the window, and never moved: where the fingers are is counted from it. */}
        <View collapsable={false} style={styles.window}>
          <Animated.Image
            testID="item-image-full"
            accessible
            accessibilityRole="image"
            accessibilityLabel={label}
            source={source}
            resizeMode="contain"
            onLoad={onLoad}
            style={[
              styles.image,
              laidOut,
              { left: (width - laidOut.width) / 2, top: (height - laidOut.height) / 2 },
              image,
            ]}
          />
        </View>
      </GestureDetector>
      <Animated.View
        testID="image-close"
        style={[styles.close, { top: insets.top + spacing.sm, right: spacing.lg }, ground]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={imageTexts.close}
          onPress={close}
          style={({ pressed }) => [
            styles.button,
            {
              minWidth: sizes.target,
              minHeight: sizes.target,
              borderRadius: radius.pill,
              backgroundColor: pressed ? colors.border : colors.surface,
            },
          ]}
        >
          <Icon name="xmark" size="body" color="text" />
        </Pressable>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  viewer: {
    flex: 1,
  },
  ground: {
    ...StyleSheet.absoluteFill,
  },
  window: {
    flex: 1,
  },
  image: {
    position: 'absolute',
  },
  close: {
    position: 'absolute',
  },
  button: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
