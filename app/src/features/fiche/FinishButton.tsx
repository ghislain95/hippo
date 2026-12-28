import { useRef, useState } from 'react';
import { StyleSheet, View, type LayoutRectangle } from 'react-native';
import Animated from 'react-native-reanimated';

import { Glass } from '@/ui/glass/Glass';
import { useBarControlSize } from '@/ui/glass/measures';
import { Icon } from '@/ui/Icon';
import { transitionOf } from '@/ui/motion/movements';
import { Pressable } from '@/ui/motion/Pressable';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { useReducedMotion } from '@/ui/useReducedMotion';

import type { InkPlace } from './FichePeek';
import { useLive, type Live } from './live';
import { endTexts } from './texts';

type Props = {
  /** Whether the end of the fiche shows: it is open there. */
  atEnd: Live<boolean>;
  /** Whether the mascot is behind it: it stays open to hide it. */
  behind: Live<boolean>;
  /** Told at each layout: where it is once open, open or not. */
  onInk: (place: InkPlace) => void;
  onPress: () => void;
};

/** How far within the ink its glass is, once covered: its bright edge would show around it. */
const WITHIN = 2;

/**
 * « J'ai lu », always at the right of the bar of a fiche (fiche-end design D2, RG-162): round, in glass,
 * with a check; in ink with its words while the end shows, and round again above it. One button in
 * both, that VoiceOver reads the same. It takes its new room at once, one layout, and the ink opens from
 * the right in it, by its place and its opacity alone; at once with reduced motion. Drawn again by the
 * scroll only when it opens and when it closes.
 */
export function FinishButton({ atEnd, behind, onInk, onPress }: Props) {
  const { colors, onAction, spacing } = useTheme();
  const reducedMotion = useReducedMotion();
  const size = useBarControlSize();
  const ends = useLive(atEnd);
  const hides = useLive(behind);
  const open = ends || hides;
  const glass = open ? WITHIN : 0;
  /** How wide the ink is with its words; it is laid out before it is needed, and takes no room. */
  const [wide, setWide] = useState(size);
  const place = useRef<LayoutRectangle | null>(null);
  const tell = (inkWidth: number) => {
    if (place.current !== null) {
      // Its right side is the same in both shapes.
      const { x, width, height } = place.current;
      onInk({ middle: x + width - Math.max(inkWidth, size) / 2, height });
    }
  };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={endTexts.read}
      onPress={onPress}
      onLayout={({ nativeEvent }) => {
        place.current = nativeEvent.layout;
        tell(wide);
      }}
      drop={null}
      style={[styles.button, { minHeight: size, width: open ? Math.max(wide, size) : size }]}
    >
      {({ pressed }) => {
        // The size of a control tells the press; without motion, what is drawn on it is paler.
        const shade = { opacity: pressed && reducedMotion ? 0.6 : 1 };
        return (
          <>
            <Glass
              radius={size / 2 - glass}
              style={[
                styles.round,
                { right: glass, top: glass, width: size - 2 * glass, height: size - 2 * glass },
              ]}
            >
              <View style={[styles.check, shade]}>
                <Icon name="checkmark" size="subheading" color="text" weight="semibold" />
              </View>
            </Glass>
            <View
              testID="finish-ink-room"
              onLayout={({ nativeEvent }) => {
                setWide(nativeEvent.layout.width);
                tell(nativeEvent.layout.width);
              }}
              style={[styles.room, { borderRadius: size / 2 }]}
            >
              <Animated.View
                testID="finish-ink"
                style={[
                  styles.ink,
                  {
                    borderRadius: size / 2,
                    backgroundColor: colors.action,
                    opacity: open ? 1 : 0,
                    transform: [{ translateX: open ? 0 : Math.max(wide - size, 0) }],
                  },
                  reducedMotion ? null : opening,
                ]}
              >
                <View
                  style={[styles.words, { gap: spacing.sm, paddingHorizontal: spacing.lg }, shade]}
                >
                  <Icon name="checkmark" size="callout" weight="semibold" tintColor={onAction} />
                  <ThemedText
                    size="callout"
                    weight="semibold"
                    numberOfLines={1}
                    style={{ color: onAction }}
                  >
                    {endTexts.read}
                  </ThemedText>
                </View>
              </Animated.View>
            </View>
          </>
        );
      }}
    </Pressable>
  );
}

const opening = transitionOf('enter', ['transform', 'opacity']);

const styles = StyleSheet.create({
  button: {
    // In a row, what is laid over it is as wide as its words need; in a column, it would be cut to it.
    flexDirection: 'row',
    // At the right, alone too.
    marginLeft: 'auto',
  },
  round: {
    position: 'absolute',
  },
  check: {
    alignItems: 'center',
    flexGrow: 1,
    justifyContent: 'center',
  },
  room: {
    bottom: 0,
    overflow: 'hidden',
    position: 'absolute',
    right: 0,
    top: 0,
  },
  ink: {
    flexGrow: 1,
  },
  words: {
    alignItems: 'center',
    flexDirection: 'row',
    flexGrow: 1,
    justifyContent: 'center',
  },
});
