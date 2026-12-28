import { useCallback, useEffect, useEffectEvent, useState } from 'react';

import { movements } from '@/ui/motion/movements';
import { useAppActive } from '@/ui/useAppActive';
import { useReducedMotion } from '@/ui/useReducedMotion';
import { useScreenReader } from '@/ui/useScreenReader';

import { RISES_MS } from '../end/useNightfall';

/**
 * Where the moment of a hundredth item is: its ink `floods` the screen and takes no touch, what it says
 * is `there`, then it all `leaves`.
 */
export type MomentPhase = 'floods' | 'there' | 'leaves';

export type ShownMoment = { hundred: number; phase: MomentPhase };

/** How long what is written on the ink stays (ms). */
export const THERE_MS = 3_900;

const NEXT = { floods: 'there', there: 'leaves', leaves: 'over' } as const;

/**
 * The moment of a hundredth item, by the clock (hundredth-item design D7): whatever stops a movement, it
 * comes and goes. `onOver` is told once it is over, in the drawing without it: iOS takes it away before
 * the review goes back (D6). The ink then stays on the review until it is closed, or `uncover` is called.
 *
 * Its time runs only while the app is in front, and that of its phase starts again when it comes back:
 * iOS lets the timers of a suspended app all fire as it wakes, and the moment would go unseen. With
 * VoiceOver it is there at once and has no time: only a touch closes it. Nor has a text one must scroll
 * to read (`stay`).
 */
export function useMoment(onOver: (uncover: () => void) => void): {
  /** What is shown; null before the moment and after it. */
  moment: ShownMoment | null;
  /** Ink hides all of the review: from when it has spread until the review is closed. */
  covered: boolean;
  /** Ink is under the clock: as `covered`, and from the start with reduced motion, where it does not spread. */
  clockOnInk: boolean;
  start: (hundred: number) => void;
  /**
   * The screen was touched, or VoiceOver asked to go back: it leaves. Not while the ink floods: a second
   * tap on « Terminer la revue » would close it unseen.
   */
  touch: () => void;
  /** What is written is taller than the screen: it stays until it is touched. */
  stay: () => void;
} {
  const [state, setState] = useState<{
    hundred: number;
    phase: MomentPhase | 'over';
    stays: boolean;
  } | null>(null);
  const active = useAppActive();
  const reducedMotion = useReducedMotion();
  const spoken = useScreenReader();
  // Set while drawing, as React advises: VoiceOver turned off since does not bring the ink back.
  if (spoken && state?.phase === 'floods') {
    setState({ ...state, phase: 'there' });
  }

  const phase = state?.phase ?? 'over';
  const lasts = {
    // As long as the night takes no touch when it does not move.
    floods: reducedMotion ? RISES_MS : movements.flood.duration,
    there: spoken || state?.stays ? null : THERE_MS,
    leaves: movements[reducedMotion ? 'fade' : 'sheet'].duration,
    over: null,
  }[phase];
  useEffect(() => {
    if (phase === 'over' || lasts === null || !active) {
      return;
    }
    const timer = setTimeout(
      () => setState((now) => (now === null ? null : { ...now, phase: NEXT[phase] })),
      lasts,
    );
    return () => clearTimeout(timer);
  }, [phase, lasts, active]);

  const over = state?.phase === 'over';
  const tell = useEffectEvent(onOver);
  useEffect(() => {
    if (over) {
      tell(() => setState(null));
    }
  }, [over]);

  const start = useCallback(
    (hundred: number) => setState({ hundred, phase: 'floods', stays: false }),
    [],
  );
  const touch = useCallback(
    () => setState((now) => (now?.phase === 'there' ? { ...now, phase: 'leaves' } : now)),
    [],
  );
  const stay = useCallback(
    () => setState((now) => (now === null ? null : { ...now, stays: true })),
    [],
  );
  const covered = state !== null && state.phase !== 'floods';
  return {
    covered,
    clockOnInk: covered || (state !== null && reducedMotion),
    moment:
      state === null || state.phase === 'over'
        ? null
        : { hundred: state.hundred, phase: state.phase },
    start,
    touch,
    stay,
  };
}
