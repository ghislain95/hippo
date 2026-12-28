import { memo, useEffect, useState, type ComponentProps } from 'react';
import { Image, StyleSheet, View, type ImageRequireSource } from 'react-native';
import Animated from 'react-native-reanimated';

import { swayOf } from '@/ui/motion/movements';
import type { ScrollDistance } from '@/ui/motion/scroll';
import { AT_REST, leanOf } from '@/ui/motion/sway';
import { useTheme } from '@/ui/theme/useTheme';

import { DECORATION } from './decoration';
import { EYELID, mascotPoses, type Pose } from './mascotPoses';
import { useAmbient } from './useAmbient';

const eyelid: ImageRequireSource = require('../../../assets/art/mascot-eyelid.png');

/** Between two blinks, and how long the eye is closed (ms). */
const BLINK = { every: 5_400, closed: 130 };

type DrawingProps = {
  pose: Pose;
  /** In points; its width follows. Sharp up to the size of its images (`mascotCut.ts`). */
  height: number;
  /** What is behind it, when that is not the page: a night sky is dark in the light theme too. */
  ground?: 'light' | 'dark';
};

type Props = DrawingProps & {
  /**
   * The position of the screen it is scrolled with: out of sight, it rests. Under a native bar, created
   * with its height, `useScrollPosition(-headerHeight)`; not below a block that changes height
   * (`useAmbient`).
   */
  scroll?: ScrollDistance;
  /** What `useAmbient` answers for the whole scene it is in: it then follows nothing itself. */
  moves?: boolean;
  /**
   * With `moves` false, how often its eye alone blinks (ms), its body still (`MascotPeek`); null, never.
   */
  blinks?: number | null;
};

/**
 * The mascot of Hippo, in one of its poses. It moves slowly in its place and blinks, only while it is
 * seen (`useAmbient`); it says nothing that is not written beside it. On a screen of the app only: it
 * follows its focus.
 */
export function Mascot({ moves, blinks, scroll, ...drawing }: Props) {
  return moves === undefined ? (
    <OwnMascot scroll={scroll} {...drawing} />
  ) : (
    <DrawnMascot moves={moves} blinks={blinks} {...drawing} />
  );
}

/** Alone: it follows by itself whether it is seen. */
function OwnMascot({ scroll, ...drawing }: Omit<Props, 'moves' | 'blinks'>) {
  return <DrawnMascot {...useAmbient({ scroll })} {...drawing} />;
}

function DrawnMascot({
  pose,
  height,
  ground,
  moves,
  blinks = null,
  ref,
  onLayout,
}: DrawingProps & { moves: boolean } & Pick<Props, 'blinks'> &
  Pick<ComponentProps<typeof View>, 'ref' | 'onLayout'>) {
  const { scheme } = useTheme();
  const { box, eye, movement } = mascotPoses[pose];
  return (
    <View
      {...DECORATION}
      ref={ref}
      onLayout={onLayout}
      testID="mascot"
      style={{ width: (box.width * height) / box.height, height }}
    >
      <Animated.View testID="mascot-body" style={[styles.body, moves && movement]}>
        <Drawing pose={pose} height={height} ground={ground ?? scheme} moves={moves} />
        {eye === null ? null : (
          <Eyelid
            eye={eye}
            unit={height / box.height}
            moves={moves || blinks !== null}
            every={blinks ?? undefined}
          />
        )}
      </Animated.View>
    </View>
  );
}

/**
 * The drawing: whole, or, when the pose has a body, its head and the strips that undulate. Each is an
 * image of its own, which nothing clips: a view that clips and leans costs the iPhone a pass apart.
 * Drawn again only when one of its props changes, not each minute with its scene: Reanimated reads each
 * of its movements again each time.
 */
const Drawing = memo(function Drawing({
  pose,
  height,
  ground,
  moves,
}: Required<DrawingProps> & { moves: boolean }) {
  const { images, body } = mascotPoses[pose];
  if (body === null) {
    return <Image testID="mascot-drawing" source={images[ground]} style={styles.drawing} />;
  }
  return (
    // At the size of its images, then brought to its own at once: piece by piece, each would be laid out
    // on a pixel, a little beside the one next to it.
    <View
      testID="mascot-pieces"
      style={[styles.pieces, body.size, { transform: [{ scale: height / body.size.height }] }]}
    >
      <View testID="mascot-head" style={[styles.piece, body.head]}>
        <Image testID="mascot-drawing" source={images[ground]} style={styles.drawing} />
      </View>
      {body.strips.map((strip, index) => (
        <Animated.View
          key={index}
          testID="mascot-strip"
          style={[
            styles.piece,
            strip.box,
            { transform: leanOf(strip, AT_REST) },
            moves && swayOf(strip),
          ]}
        >
          <Image source={body.images[ground][index]} style={styles.drawing} />
        </Animated.View>
      ))}
    </View>
  );
});

type EyelidProps = {
  /** Its middle, in the unit of the drawing; `unit`, how many points for one. */
  eye: { x: number; y: number };
  unit: number;
  moves: boolean;
  /** Between two blinks (ms). */
  every?: number;
};

/** Over the eye, on the head: seen for the time of a blink. */
export function Eyelid({ eye, unit, moves, every = BLINK.every }: EyelidProps) {
  const closed = useBlink(moves, every);
  return (
    <Image
      testID="mascot-eyelid"
      source={eyelid}
      style={{
        position: 'absolute',
        left: (eye.x - EYELID / 2) * unit,
        top: (eye.y - EYELID / 2) * unit,
        width: EYELID * unit,
        height: EYELID * unit,
        // Always there: an image that has to load would miss its blink.
        opacity: closed ? 1 : 0,
      }}
    />
  );
}

/** Whether the eye is closed, now and then while it is `awake`. */
function useBlink(awake: boolean, every: number): boolean {
  const [closed, setClosed] = useState(false);

  useEffect(() => {
    if (!awake) {
      return;
    }
    let opening: ReturnType<typeof setTimeout>;
    const blinking = setInterval(() => {
      setClosed(true);
      opening = setTimeout(() => setClosed(false), BLINK.closed);
    }, every);
    return () => {
      clearInterval(blinking);
      clearTimeout(opening);
      setClosed(false);
    };
  }, [awake, every]);

  return closed;
}

const styles = StyleSheet.create({
  body: {
    flex: 1,
    // It breathes and sways from the middle of its body, not of its frame.
    transformOrigin: '50% 70%',
  },
  drawing: {
    width: '100%',
    height: '100%',
    // Its frame has its own proportions: nothing of it goes past, for iOS to cut.
    resizeMode: 'stretch',
  },
  pieces: {
    position: 'absolute',
    left: 0,
    top: 0,
    transformOrigin: 'top left',
  },
  piece: {
    position: 'absolute',
  },
});
