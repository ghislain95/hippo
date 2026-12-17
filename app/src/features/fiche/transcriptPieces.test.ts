// A transcript drawn in several texts: one of 20,000 characters is drawn blank at the largest text
// size (reel-voice design D16). Invented texts only.
import { MAX_PIECE, transcriptPieces } from './transcriptPieces';

const sentence = 'On encolle le pied de la chaise, puis on serre. ';
const long = sentence.repeat(Math.ceil(20_000 / sentence.length)).slice(0, 20_000);

/** The pieces, once checked: nothing is lost nor added, and none is too long. */
function piecesOf(text: string): string[] {
  const pieces = transcriptPieces(text);
  expect(pieces.join('')).toBe(text);
  expect(Math.max(...pieces.map((piece) => piece.length))).toBeLessThanOrEqual(MAX_PIECE);
  return pieces;
}

test('a short transcript stays in one piece', () => {
  expect(piecesOf(sentence)).toEqual([sentence]);
  expect(piecesOf('a'.repeat(MAX_PIECE))).toHaveLength(1);
});

test('a long one is cut at the end of sentences', () => {
  const pieces = piecesOf(long);

  expect(pieces.length).toBeLessThanOrEqual(6);
  for (const piece of pieces.slice(0, -1)) {
    expect(piece.endsWith('serre. ')).toBe(true);
  }
});

test('the end of a line is taken before the end of a sentence', () => {
  const line = `${sentence.repeat(60)}fin de ligne\n`;
  const [first] = piecesOf(line + long);

  expect(first).toBe(line);
});

test('a closing quote stays with its sentence', () => {
  const quoted = `« ${'mot '.repeat(985)}fin. » Puis`;
  const [first, second] = piecesOf(`${quoted} ${'mot '.repeat(900)}`);

  expect(first?.endsWith('fin. » ')).toBe(true);
  expect(second?.startsWith('Puis')).toBe(true);
});

test('a text without sentences is cut at a space', () => {
  const pieces = piecesOf('mot '.repeat(5_000));

  for (const piece of pieces) {
    expect(piece.endsWith('mot ')).toBe(true);
  }
});

test('a text without any break is cut at the bound, never inside a character', () => {
  expect(piecesOf('a'.repeat(20_000))).toHaveLength(5);
  const emoji = piecesOf(`a${'🪑'.repeat(5_000)}`);

  for (const piece of emoji) {
    expect(piece).not.toMatch(/^[\uDC00-\uDFFF]|[\uD800-\uDBFF]$/);
  }
});
