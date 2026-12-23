import { useState } from 'react';

import { resumeStepText, stepModeTexts } from '../texts';
import type { StepPage } from './StepMode';

/**
 * « Pas à pas » as its fiche holds it (RG-150, fiche-step-by-step design D4): open or not, and the page
 * it was left at, in memory only, as the ticks are. `followed` is the text its pages come from: another
 * one, brought by an analysis, forgets the page, which « Fermer » gives again when the mode is open.
 */
export function useStepMode(followed: string) {
  const [visible, setVisible] = useState(false);
  // No page until it is turned or closed, nor after « Terminé »: a tutorial may start on its first
  // step, which is not reached before the mode is opened.
  const unopened: { followed: string; page: number | null } = { followed, page: null };
  const [left, setLeft] = useState(unopened);
  if (left.followed !== followed) {
    // Set while drawing, as React advises: gone even if the same text comes back.
    setLeft(unopened);
  }
  const page = left.followed === followed ? left.page : null;
  const at = page ?? 0;
  return {
    open: () => setVisible(true),
    /** What the buttons of the fiche read: « Reprendre à l'étape N » once a step was reached. */
    labelOf: (pages: readonly StepPage[]): string => {
      const reached = page === null ? 0 : (pages[page]?.reached ?? 0);
      return reached === 0 ? stepModeTexts.open : resumeStepText(reached);
    },
    /** For `StepMode`, with its pages. */
    mode: {
      visible,
      at,
      onPage: (next: number) => setLeft({ followed, page: next }),
      onClose: (shown: number) => {
        setLeft({ followed, page: shown });
        setVisible(false);
      },
      onDone: () => {
        setLeft(unopened);
        setVisible(false);
      },
    },
  };
}
