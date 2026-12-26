import { useEffect, useState } from 'react';

import { movements } from '@/ui/motion/movements';

/**
 * When the night starts to rise after the last card was passed (ms): the card has landed, and its tile
 * has answered.
 */
export const RISES_MS = movements.leave.duration + movements.enter.duration;

/**
 * Where the night is (living-review design D8): `down`, not drawn; under the edge of the screen while
 * the last card `lands`; then it `rises`, over the first lines of the `page`, over the native `bar`, and
 * is `there`; with « Précédente » it `falls`.
 */
type Phase = 'down' | 'lands' | 'rises' | 'page' | 'bar' | 'there' | 'falls';

export type Nightfall = {
  drawn: boolean;
  /** At its place, or on its way to it. */
  up: boolean;
  /** At its place: it can be touched. */
  there: boolean;
  /** On its way down: a card came back. */
  falls: boolean;
  /** It is behind the first lines of the page, then behind the native bar. */
  overPage: boolean;
  overBar: boolean;
  /** A card brought it: it was not there when the cards were first shown. */
  reached: boolean;
};

type Moments = {
  /** When, as it rises, its edge is at the first lines of the page, then at the native bar (ms). */
  page: number;
  bar: number;
  /** It never moves: it is at its place at once, or not there at all. */
  still: boolean;
  /** VoiceOver runs: it touches only what it has reached, and goes to the night at once. */
  spoken: boolean;
};

const UP: readonly Phase[] = ['rises', 'page', 'bar', 'there'];

/**
 * The night at the end of a review, by the clock: whatever stops a movement, it ends at its place, or
 * is taken away. Each line of the top turns to its colours as its edge passes, and back at once. A finger
 * cannot touch it for `RISES_MS` at least after the last card: when it is taller than the window, its button may
 * be under the finger that has just passed the card, and a review once completed never goes back (RG-71).
 */
export function useNightfall(atEnd: boolean, { page, bar, still, spoken }: Moments): Nightfall {
  const [state, setState] = useState<{ atEnd: boolean; phase: Phase; reached: boolean }>({
    atEnd,
    phase: atEnd ? 'there' : 'down',
    reached: false,
  });
  // Set while drawing, as React advises: the page never shows without it at its end.
  if (state.atEnd !== atEnd) {
    const falls = UP.includes(state.phase) && !still;
    const comes = spoken ? 'there' : still ? 'bar' : 'lands';
    setState({
      atEnd,
      phase: atEnd ? comes : falls ? 'falls' : 'down',
      reached: state.reached || atEnd,
    });
  }

  const { phase } = state;
  const steps: Partial<Record<Phase, [next: Phase, after: number]>> = {
    lands: ['rises', RISES_MS],
    rises: ['page', page],
    page: ['bar', bar - page],
    bar: ['there', still ? RISES_MS : movements.tide.duration - bar],
    falls: ['down', movements.sheet.duration],
  };
  const [next, after] = steps[phase] ?? [null, 0];
  useEffect(() => {
    if (next === null) {
      return;
    }
    const step = setTimeout(() => setState((now) => ({ ...now, phase: next })), after);
    return () => clearTimeout(step);
  }, [next, after]);

  return {
    drawn: phase !== 'down',
    up: UP.includes(phase),
    there: phase === 'there',
    falls: phase === 'falls',
    overPage: UP.indexOf(phase) >= UP.indexOf('page'),
    overBar: UP.indexOf(phase) >= UP.indexOf('bar'),
    reached: state.reached,
  };
}
