import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

/** Whether iOS is set to reduce motion, followed while the app runs. */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    let current = true;
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', (next) => {
      // What iOS tells now wins over the answer still awaited.
      current = false;
      setReduced(next);
    });
    AccessibilityInfo.isReduceMotionEnabled().then(
      (enabled) => {
        if (current) {
          setReduced(enabled);
        }
      },
      () => undefined,
    );
    return () => {
      current = false;
      subscription.remove();
    };
  }, []);

  return reduced;
}
