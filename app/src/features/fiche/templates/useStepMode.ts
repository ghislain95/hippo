import { useState } from 'react';

import { resumeStepText, stepModeTexts } from '../texts';
import type { StepPage } from './StepMode';
import { followed as followedPlace, placeAt, rankOf, type StepPlace } from './stepPlace';

/**
 * « Pas à pas » as its fiche holds it (RG-150, fiche-step-by-step design D4): open or not, and the page
 * it was left at, in memory only, as the ticks are. `followed` is what Hippo wrote its pages from: another
 * one, brought by an analysis, forgets the page, which « Fermer » gives again when the mode is open. What
 * the user changes does not (fiche-passages design D9): the page is kept by what it is, and once removed,
 * the next one takes its place.
 */
export function useStepMode(followed: string, pages: readonly StepPage[]) {
  const [visible, setVisible] = useState(false);
  // No page until it is turned or closed, nor after « Terminé »: a tutorial may start on its first
  // step, which is not reached before the mode is opened.
  const unopened: { followed: string; place: StepPlace | null } = { followed, place: null };
  const [left, setLeft] = useState(unopened);
  const place = left.followed === followed ? left.place : null;
  const now = place === null ? null : followedPlace(place, pages);
  if (left.followed !== followed) {
    // Set while drawing, as React advises: gone even if the same text comes back.
    setLeft(unopened);
  } else if (now !== place) {
    setLeft({ followed, place: now });
  }
  const at = now === null ? 0 : rankOf(now, pages);
  const reached = now === null ? 0 : (pages[at]?.reached ?? 0);
  return {
    open: () => setVisible(true),
    /** What the buttons of the fiche read: « Reprendre à l'étape N » once a step was reached. */
    label: reached === 0 ? stepModeTexts.open : resumeStepText(reached),
    /** For `StepMode`, with its pages. */
    mode: {
      visible,
      at,
      onPage: (next: number) => setLeft({ followed, place: placeAt(pages, next) }),
      onClose: (shown: number) => {
        setLeft({ followed, place: placeAt(pages, shown) });
        setVisible(false);
      },
      onDone: () => {
        setLeft(unopened);
        setVisible(false);
      },
    },
  };
}
