import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useWindowDimensions } from 'react-native';

import { createLive, type Live } from '@/features/fiche/live';
import { afterDrawn } from '@/ui/afterDrawn';
import { movements, PEEK_JUMP_MS } from '@/ui/motion/movements';
import { useReducedMotion } from '@/ui/useReducedMotion';

import { nearScreen, type Frame } from './place';

/**
 * `lifted`: over the page, its actions beside it. `writing`: it is a field. `returning`: it goes back to its
 * place, and all of the layer leaves. `kept`: it goes back too, but the bar stays, for the mascot to jump
 * behind it; `landed`: it is back, the mascot still jumps; `clearing`: the bar leaves. `leaving`: the fiche
 * has its place no more, and it fades where it is, with all of the layer.
 */
export type LiftPhase =
  'lifted' | 'writing' | 'returning' | 'kept' | 'landed' | 'clearing' | 'leaving';

export type Lifted = {
  /** The passage, by its key in the fiche. */
  key: string;
  /** Another one each time: the layer of the last one is forgotten. */
  run: number;
  /** Where it left from, and where it goes back to. */
  from: Frame;
  home: Frame;
  phase: LiftPhase;
  /** Its field was opened: what floats over the fiche gave its place to the bar of the layer. */
  wrote: boolean;
  /** The one it was opened from, which fades over it as the fiche shows it again. */
  before: Lifted | null;
  /** It comes and goes with its card; or it is there already, for one opened from another; or not at all. */
  veil: 'comes' | 'stays' | 'none';
};

export type Lift = {
  lifted: Lifted | null;
  /** The passage the layer draws in place of the fiche. Not a state: the passage alone is drawn again. */
  hidden: Live<string | null>;
  /** Lifts a passage from its place; nothing while another one is up. */
  raise: (key: string) => void;
  /**
   * Opens its field, whether it is lifted yet or not, or in the place of another that is lifted. What does not
   * exist yet leaves from the place it is given.
   */
  write: (key: string, place?: Frame) => void;
  /** Back to its place, measured again. */
  putBack: () => void;
  /** The same once its words are kept; `cheers`: the mascot jumps for it. */
  keep: (cheers: boolean) => void;
  /** It has no place to go back to: removed, or of a fiche that another one replaced. */
  leave: () => void;
  /** Its words were kept under another name: it goes back to that one. */
  follow: (key: string) => void;
  /** Its place changed under the layer. */
  placeAgain: () => void;
  /** Gone at once: nothing of it is where it was. */
  drop: () => void;
};

/** Until when the layer draws the passage. */
const UP: readonly LiftPhase[] = ['lifted', 'writing', 'returning', 'kept'];

/** What comes after a phase that ends by itself, and when (ms). */
const NEXT: Partial<Record<LiftPhase, { after: number; then: LiftPhase | null }>> = {
  returning: { after: movements.leave.duration, then: null },
  kept: { after: movements.enter.duration, then: 'landed' },
  landed: { after: PEEK_JUMP_MS - movements.enter.duration, then: 'clearing' },
  clearing: { after: movements.leave.duration, then: null },
  leaving: { after: movements.leave.duration, then: null },
};

/**
 * What a passage of a fiche lifted by a touch does (item-title design D6). It knows neither its text nor what
 * its actions are: `measure` answers where the passage of that key is now. The passage is hidden once the
 * layer is drawn over it, and shown again just before the layer leaves: neither is ever missing.
 */
export function useLift(measure: (key: string) => Frame | null): Lift {
  const reducedMotion = useReducedMotion();
  const { height: screen } = useWindowDimensions();
  const [lifted, setLifted] = useState<Lifted | null>(null);
  const [hidden] = useState(() => createLive<string | null>(null));
  /** What was last shown: two touches may come before the next drawing. */
  const now = useRef<Lifted | null>(null);
  const runs = useRef(0);

  const show = useCallback(
    (next: Lifted | null) => {
      if (next === null || !UP.includes(next.phase)) {
        hidden.set(null);
      }
      now.current = next;
      setLifted(next);
    },
    [hidden],
  );
  const key = lifted !== null && UP.includes(lifted.phase) ? lifted.key : null;
  useLayoutEffect(() => {
    if (key !== null) {
      hidden.set(key);
    }
  }, [hidden, key]);

  const placeOf = useCallback(
    (passage: string) => {
      const frame = measure(passage);
      return frame === null ? null : nearScreen(frame, screen);
    },
    [measure, screen],
  );
  const start = useCallback(
    (
      passage: string,
      phase: 'lifted' | 'writing',
      { place, over = null }: { place?: Frame; over?: Lifted | null } = {},
    ) => {
      const from = placeOf(passage) ?? (place === undefined ? null : nearScreen(place, screen));
      if (from !== null) {
        runs.current += 1;
        show({
          key: passage,
          run: runs.current,
          from,
          home: from,
          phase,
          wrote: phase === 'writing',
          before:
            over === null || reducedMotion
              ? null
              : { ...over, phase: 'leaving', before: null, veil: 'none' },
          veil: over === null ? 'comes' : 'stays',
        });
      }
    },
    [placeOf, reducedMotion, screen, show],
  );
  /** Whether a passage is up, or on its way back: the layer of one that landed gives way to another. */
  const isUp = () => now.current !== null && UP.includes(now.current.phase);

  const raise = useCallback(
    (passage: string) => {
      if (!isUp()) {
        start(passage, 'lifted');
      }
    },
    [start],
  );
  const write = useCallback(
    (passage: string, place?: Frame) => {
      const current = now.current;
      if (!isUp()) {
        start(passage, 'writing', { place });
      } else if (current?.phase === 'lifted') {
        if (current.key === passage) {
          show({ ...current, phase: 'writing', wrote: true });
        } else {
          start(passage, 'writing', { place, over: current });
        }
      }
    },
    [show, start],
  );
  const goBack = useCallback(
    (phase: 'returning' | 'kept' | 'leaving') => {
      const current = now.current;
      if (current?.phase === 'lifted' || current?.phase === 'writing') {
        show({ ...current, home: placeOf(current.key) ?? current.home, phase });
      }
    },
    [placeOf, show],
  );
  const leave = useCallback(() => goBack('leaving'), [goBack]);
  const putBack = useCallback(() => goBack('returning'), [goBack]);
  const keep = useCallback((cheers: boolean) => goBack(cheers ? 'kept' : 'returning'), [goBack]);
  const follow = useCallback(
    (passage: string) => {
      if (now.current !== null) {
        show({ ...now.current, key: passage });
      }
    },
    [show],
  );
  const placeAgain = useCallback(() => {
    const place = now.current === null ? null : placeOf(now.current.key);
    if (now.current !== null && place !== null) {
      show({ ...now.current, from: place, home: place });
    }
  }, [placeOf, show]);
  const drop = useCallback(() => show(null), [show]);

  const phase = lifted?.phase ?? null;
  useEffect(() => {
    const next = phase === null ? undefined : NEXT[phase];
    if (next === undefined) {
      return;
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    // With what moves (`PassageLayer`), which waits for the keyboard to be let go.
    const giveUp = afterDrawn(() => {
      timer = setTimeout(
        () =>
          show(
            next.then === null || now.current === null
              ? null
              : { ...now.current, phase: next.then },
          ),
        // It is at its place already: only the veil is left, that fades.
        reducedMotion ? movements.fade.duration : next.after,
      );
    });
    return () => {
      giveUp();
      clearTimeout(timer);
    };
  }, [phase, reducedMotion, show]);

  const before = lifted?.before ?? null;
  useEffect(() => {
    if (before === null) {
      return;
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    const giveUp = afterDrawn(() => {
      timer = setTimeout(
        () => show(now.current === null ? null : { ...now.current, before: null }),
        movements.leave.duration,
      );
    });
    return () => {
      giveUp();
      clearTimeout(timer);
    };
  }, [before, show]);

  return { lifted, hidden, raise, write, putBack, keep, leave, follow, placeAgain, drop };
}

/** The bar of the layer is there: what floats over the fiche is not. */
export const barIsAway = (lifted: Lifted | null): boolean =>
  lifted !== null && lifted.wrote && !isGoing(lifted.phase);

/** The bar of the layer leaves, and what is with it. */
export const isGoing = (phase: LiftPhase): boolean =>
  phase === 'returning' || phase === 'clearing' || phase === 'leaving';
