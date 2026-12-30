import { useCallback, useEffect, useRef, useState } from 'react';
import type { ImageStyle } from 'react-native';
import type { CSSTransitionProperties } from 'react-native-reanimated';

import { movements, transitionOf } from '@/ui/motion/movements';
import { useReducedMotion } from '@/ui/useReducedMotion';

/** Those that were shown since the app started, by the id of their asset: the system still has them. */
const seen = new Set<string>();

/** An image that takes less than this comes from the cache of the system (ms): nobody saw it missing. */
const AT_ONCE_MS = 100;

const fading = transitionOf('turn', 'opacity');

/**
 * An image of the server fades in over what stands in its place once it is there, and only when it was
 * waited for: one shown before, or that the system had kept, is simply there. For one image: with another
 * `id`, the caller mounts another.
 */
export function useImageArrival(id: string): {
  onLoad: () => void;
  style: (Pick<ImageStyle, 'opacity'> & CSSTransitionProperties) | null;
} {
  const reducedMotion = useReducedMotion();
  const [state, setState] = useState<'waits' | 'comes' | 'there'>(() =>
    seen.has(id) ? 'there' : 'waits',
  );
  const asked = useRef(0);
  useEffect(() => {
    asked.current = Date.now();
  }, []);
  // Its fade is of its arrival alone: whoever hides it later has it back at once.
  useEffect(() => {
    if (state !== 'comes') {
      return;
    }
    const timer = setTimeout(() => setState('there'), movements.turn.duration);
    return () => clearTimeout(timer);
  }, [state]);
  const onLoad = useCallback(() => {
    seen.add(id);
    const waited = Date.now() - asked.current > AT_ONCE_MS;
    setState((now) => (now === 'waits' ? (waited ? 'comes' : 'there') : now));
  }, [id]);
  return {
    onLoad,
    style:
      state === 'there'
        ? null
        : { opacity: state === 'waits' ? 0 : 1, ...(reducedMotion ? null : fading) },
  };
}
