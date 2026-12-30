import { useState, type ReactNode } from 'react';

import { Fold } from '@/ui/motion/Fold';

import type { CaptureForm } from './captureForm';

type Props = {
  /** The form shown. */
  kind: CaptureForm['kind'];
  /** The `gap` of its parent. */
  gap: number;
  children: ReactNode;
};

type Turns = {
  kind: CaptureForm['kind'];
  /** How many forms took the place of another. */
  turn: number;
  /** The turns of those that still fold, the last one first. */
  leaving: number[];
};

/**
 * The form of the sheet: another one unfolds at the top as the one before folds under it, so that its
 * field, which takes the keyboard as it is drawn, is at its place from its first image: the sheet is
 * scrolled to where it is measured (`useRevealFocused`). One shown again while it folds is a new one, or
 * its field would not take the keyboard.
 */
export function FormSwap({ kind, gap, children }: Props) {
  const [turns, setTurns] = useState<Turns>({ kind, turn: 0, leaving: [] });
  if (turns.kind !== kind) {
    setTurns({ kind, turn: turns.turn + 1, leaving: [turns.turn, ...turns.leaving] });
  }
  const gone = (turn: number) =>
    setTurns((before) => ({ ...before, leaving: before.leaving.filter((one) => one !== turn) }));
  return [turns.turn, ...turns.leaving].map((turn) => {
    const isShown = turn === turns.turn;
    return (
      <Fold
        key={turn}
        testID="capture-form"
        open={isShown}
        appears={turn > 0}
        gap={gap}
        onSettled={(open) => {
          if (!open) {
            gone(turn);
          }
        }}
      >
        {isShown ? children : null}
      </Fold>
    );
  });
}
