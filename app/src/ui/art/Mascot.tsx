import { useEffect, useState, type ComponentProps } from 'react';
import { Image, StyleSheet, View, type ImageRequireSource } from 'react-native';
import Animated from 'react-native-reanimated';

import type { ScrollDistance } from '@/ui/motion/scroll';
import { useTheme } from '@/ui/theme/useTheme';

import { DECORATION } from './decoration';
import { EYELID, mascotPoses, type Pose } from './mascotPoses';
import { useAmbient } from './useAmbient';

const eyelid: ImageRequireSource = require('../../../assets/art/mascot-eyelid.png');

/** Between two blinks, and how long the eye is closed (ms). */
const BLINK = { every: 5_400, closed: 130 };

type DrawingProps = {
  pose: Pose;
  /** In points; its width follows. Sharp up to the size of `app/art/build.mjs`. */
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
};

/**
 * The mascot of Hippo, in one of its poses. It moves slowly in its place and blinks, only while it is
 * seen (`useAmbient`); it says nothing that is not written beside it. On a screen of the app only: it
 * follows its focus.
 */
export function Mascot({ moves, scroll, ...drawing }: Props) {
  return moves === undefined ? (
    <OwnMascot scroll={scroll} {...drawing} />
  ) : (
    <DrawnMascot moves={moves} {...drawing} />
  );
}

/** Alone: it follows by itself whether it is seen. */
function OwnMascot({ scroll, ...drawing }: Omit<Props, 'moves'>) {
  return <DrawnMascot {...useAmbient({ scroll })} {...drawing} />;
}

function DrawnMascot({
  pose,
  height,
  ground,
  moves,
  ref,
  onLayout,
}: DrawingProps & { moves: boolean } & Pick<ComponentProps<typeof View>, 'ref' | 'onLayout'>) {
  const { scheme } = useTheme();
  const { images, box, eye, movement } = mascotPoses[pose];
  const closed = useBlink(moves && eye !== null);
  /** Points for a unit of the drawing. */
  const unit = height / box.height;
  return (
    <View
      {...DECORATION}
      ref={ref}
      onLayout={onLayout}
      testID="mascot"
      style={{ width: box.width * unit, height }}
    >
      <Animated.View testID="mascot-body" style={[styles.body, moves && movement]}>
        <Image testID="mascot-drawing" source={images[ground ?? scheme]} style={styles.drawing} />
        {eye === null ? null : (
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
        )}
      </Animated.View>
    </View>
  );
}

/** Whether the eye is closed, now and then while it is `awake`. */
function useBlink(awake: boolean): boolean {
  const [closed, setClosed] = useState(false);

  useEffect(() => {
    if (!awake) {
      return;
    }
    let opening: ReturnType<typeof setTimeout>;
    const blinking = setInterval(() => {
      setClosed(true);
      opening = setTimeout(() => setClosed(false), BLINK.closed);
    }, BLINK.every);
    return () => {
      clearInterval(blinking);
      clearTimeout(opening);
      setClosed(false);
    };
  }, [awake]);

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
  },
});
