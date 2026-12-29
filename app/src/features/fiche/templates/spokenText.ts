import { equivalentLabel } from '@/features/recipe/quantity';

import { recalculatedLabel } from '../texts';
import { inlineText, plainText, withEdits, type DrawnPiece, type TextEdit } from './inlineText';

/** Pieces as VoiceOver reads them: what is recalculated is said to be, « ≈ » is « environ ». */
export function spokenPieces(pieces: readonly DrawnPiece[]): string {
  return pieces
    .map(({ text, edited, added }) =>
      edited ? recalculatedLabel(text) : added === true ? equivalentLabel(text) : text,
    )
    .join('');
}

/** A fiche text as VoiceOver reads it, without its marks. */
export function spokenText(text: string, editsOf?: (plain: string) => readonly TextEdit[]): string {
  return spokenPieces(withEdits(inlineText(text), editsOf?.(plainText(text)) ?? []));
}
