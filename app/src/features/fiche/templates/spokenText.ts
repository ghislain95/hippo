import { recalculatedLabel } from '../texts';
import { inlineText, plainText, withEdits, type TextEdit } from './inlineText';

/** A fiche text as VoiceOver reads it: without its marks, what is recalculated said to be. */
export function spokenText(text: string, editsOf?: (plain: string) => readonly TextEdit[]): string {
  const edits = editsOf?.(plainText(text)) ?? [];
  return withEdits(inlineText(text), edits)
    .map((piece) => (piece.edited ? recalculatedLabel(piece.text) : piece.text))
    .join('');
}
