import { AccessibilityInfo } from 'react-native';

/** A setting of iOS as it is now, for `useSyncExternalStore`. */
export type FollowedSetting = {
  subscribe: (listener: () => void) => () => void;
  /** What iOS last told; null until it does. Kept for the next control that asks. */
  told: () => boolean | null;
};

/**
 * Follows an accessibility setting of iOS while the app runs: `ask` reads it, `event` tells each change.
 * iOS is asked once for every control that listens, and no longer listened to without any.
 */
export function followSetting(
  event: 'reduceMotionChanged' | 'reduceTransparencyChanged' | 'screenReaderChanged',
  ask: () => Promise<boolean>,
): FollowedSetting {
  let told: boolean | null = null;
  const listeners = new Set<() => void>();
  let stop: () => void = () => undefined;

  function start(): () => void {
    let awaited = true;
    const tell = (enabled: boolean) => {
      // What iOS tells now wins over the answer still awaited.
      awaited = false;
      told = enabled;
      listeners.forEach((listener) => listener());
    };
    const subscription = AccessibilityInfo.addEventListener(event, tell);
    ask().then(
      (enabled) => {
        if (awaited) {
          tell(enabled);
        }
      },
      () => undefined,
    );
    return () => {
      awaited = false;
      subscription.remove();
    };
  }

  return {
    subscribe: (listener) => {
      listeners.add(listener);
      if (listeners.size === 1) {
        stop = start();
      }
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) {
          stop();
        }
      };
    },
    told: () => told,
  };
}
