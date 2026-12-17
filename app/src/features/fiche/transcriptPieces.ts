/**
 * The longest text drawn at once. iOS draws one of 20,000 characters blank at the largest text size:
 * its layer is too tall (reel-voice design D16).
 */
export const MAX_PIECE = 4_000;

/**
 * Where a long transcript may be cut, the best first: after a line, after a sentence and the quotes
 * that close it, after a word. Never at a no-break space, which holds « : » or « ? » to its word.
 */
const BREAKS = [/\n+/g, /[.!?…](?:\s?[»”")])* +(?![ »”)])/g, / +/g];

/**
 * A transcript in pieces of at most `MAX_PIECE` characters, which joined give it back exactly. One
 * without any break is cut at the bound, never inside a character.
 */
export function transcriptPieces(transcript: string): string[] {
  const pieces: string[] = [];
  let rest = transcript;
  while (rest.length > MAX_PIECE) {
    const end = endOfPiece(rest);
    pieces.push(rest.slice(0, end));
    rest = rest.slice(end);
  }
  return [...pieces, rest];
}

/** Not in the first half: a short piece would only add a break. */
function endOfPiece(text: string): number {
  // One character more than the bound: a break may depend on what follows it.
  const window = text.slice(0, MAX_PIECE + 1);
  for (const pattern of BREAKS) {
    const end = [...window.matchAll(pattern)]
      .map((match) => match.index + match[0].length)
      .filter((at) => at > MAX_PIECE / 2 && at <= MAX_PIECE)
      .at(-1);
    if (end !== undefined) {
      return end;
    }
  }
  return /[\uD800-\uDBFF]/.test(text.charAt(MAX_PIECE - 1)) ? MAX_PIECE - 1 : MAX_PIECE;
}
