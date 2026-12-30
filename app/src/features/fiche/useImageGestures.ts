import { useMemo } from 'react';
import {
  usePanGesture,
  usePinchGesture,
  useSimultaneousGestures,
  useTapGesture,
} from 'react-native-gesture-handler';
import { useSharedValue, withDecay, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { timingOf } from '@/ui/motion/movements';

import {
  atRest,
  closesAt,
  doubleOf,
  mostOf,
  movedBy,
  reachOf,
  VIEWER,
  WHOLE,
  zoomedAbout,
  type Size,
  type Stand,
} from './imageStand';

const settling = timingOf('enter');

type Options = {
  /** The image when it holds in the window. */
  held: Size;
  window: Size;
  reducedMotion: boolean;
  /** It was pulled down far or fast enough. */
  onClose: () => void;
};

type Finger = { x: number; y: number };
type Pan = {
  changeX: number;
  changeY: number;
  velocityX: number;
  velocityY: number;
  numberOfPointers: number;
};

/**
 * What the fingers do to an image full screen, followed on the UI thread: two of them, or a double tap, make
 * it larger about where they are; one moves it once it is, and pulls it down to close it when it is whole.
 */
export function useImageGestures({ held, window, reducedMotion, onClose }: Options) {
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const scale = useSharedValue(1);
  /** How far a finger pulled it from its place, whole. */
  const pull = useSharedValue<Finger>({ x: 0, y: 0 });

  const configs = useMemo(() => {
    const most = mostOf(held, window);
    const double = doubleOf(held, window);
    const now = (): Stand => {
      'worklet';
      return { x: x.get(), y: y.get(), scale: scale.get() };
    };
    const goTo = (stand: Stand) => {
      'worklet';
      const goes = (value: number) => (reducedMotion ? value : withTiming(value, settling));
      x.set(goes(stand.x));
      y.set(goes(stand.y));
      scale.set(goes(stand.scale));
    };
    const letBack = () => {
      'worklet';
      pull.set(reducedMotion ? { x: 0, y: 0 } : withTiming({ x: 0, y: 0 }, settling));
    };
    /** From the middle of the window, where it is counted from. */
    const fromMiddle = (at: Finger): Finger => {
      'worklet';
      return { x: at.x - window.width / 2, y: at.y - window.height / 2 };
    };
    return {
      pan: {
        testID: 'image-pan',
        onActivate: () => {
          'worklet';
          // Setting them stops the way they were on.
          x.set(x.get());
          y.set(y.get());
          pull.set(pull.get());
        },
        onUpdate: (event: Pan) => {
          'worklet';
          if (scale.get() > 1) {
            const reach = reachOf(scale.get(), held, window);
            x.set(movedBy(x.get(), event.changeX, reach.x));
            y.set(movedBy(y.get(), event.changeY, reach.y));
          } else if (event.numberOfPointers < 2) {
            const from = pull.get();
            const down = from.y + event.changeY;
            pull.set({
              x: from.x + event.changeX,
              y: down > 0 ? down : from.y + VIEWER.resistance * event.changeY,
            });
          }
        },
        onDeactivate: (event: Pan & { canceled: boolean }) => {
          'worklet';
          if (scale.get() <= 1) {
            if (!event.canceled && closesAt(pull.get().y, event.velocityY)) {
              scheduleOnRN(onClose);
            } else {
              letBack();
              // Taken while it was still on its way to its whole size, it was stopped beside its place. At
              // its place it is left alone: a double tap that slipped a little may have just enlarged it.
              if (x.get() !== 0 || y.get() !== 0) {
                goTo(WHOLE);
              }
            }
            return;
          }
          letBack();
          const stand = now();
          const rest = atRest(stand, most, held, window);
          const reach = reachOf(stand.scale, held, window);
          const isInside = rest.x === stand.x && rest.y === stand.y && rest.scale === stand.scale;
          if (!isInside || event.canceled || reducedMotion) {
            goTo(rest);
            return;
          }
          x.set(withDecay({ velocity: event.velocityX, clamp: [-reach.x, reach.x] }));
          y.set(withDecay({ velocity: event.velocityY, clamp: [-reach.y, reach.y] }));
        },
      },
      pinch: {
        testID: 'image-pinch',
        onActivate: () => {
          'worklet';
          scale.set(scale.get());
          letBack();
        },
        onUpdate: (event: { scaleChange: number; focalX: number; focalY: number }) => {
          'worklet';
          const asked = scale.get() * event.scaleChange;
          const next = zoomedAbout(
            now(),
            fromMiddle({ x: event.focalX, y: event.focalY }),
            Math.min(Math.max(asked, VIEWER.least), most),
          );
          x.set(next.x);
          y.set(next.y);
          scale.set(next.scale);
        },
        onDeactivate: () => {
          'worklet';
          goTo(atRest(now(), most, held, window));
        },
      },
      tap: {
        testID: 'image-double-tap',
        numberOfTaps: 2,
        maxDelay: 250,
        // Without it iOS counts any finger that goes down and up: two quick pulls, or a short pinch.
        maxDistance: 30,
        onActivate: (event: Finger) => {
          'worklet';
          goTo(
            scale.get() > 1
              ? WHOLE
              : atRest(zoomedAbout(now(), fromMiddle(event), double), most, held, window),
          );
        },
      },
    };
  }, [held, onClose, pull, reducedMotion, scale, window, x, y]);

  const gesture = useSimultaneousGestures(
    usePanGesture(configs.pan),
    usePinchGesture(configs.pinch),
    useTapGesture(configs.tap),
  );
  return { gesture, x, y, scale, pull };
}
