import { searchWords } from '@/features/offline/searchQuery';

/** A part of a title, marked or not; the parts joined give the title as it is. */
export type TitlePart = { text: string; marked: boolean };

type Segmenter = { segment: (text: string) => Iterable<{ segment: string }> };

/**
 * The runs of the index's tokenizer, unicode61 (library design D7): letters, numbers and the 25
 * marks it keeps in a word (measured on SQLite 3.50); any other mark ends the word. A variation
 * selector or a joiner of an emoji is in none.
 */
const TOKEN =
  /[\p{L}\p{N}\p{Co}][\p{L}\p{N}\p{Co}\u0300-\u0304\u0306-\u030c\u030f\u0311\u031b\u0323-\u0328\u032d\u032e\u0330\u0331]*/gu;
/** What completes the last character of a run: another mark, the keycap of « 1️⃣ ». */
const TRAILING_MARKS = /\p{M}*/uy;
const CODE_POINT_WITH_MARKS = /\P{M}\p{M}*|\p{M}+/gu;

/** Hermes may have none: the fallback is then used (library design, Risks). */
function defaultSegmenter(): Segmenter | null {
  const intl: { Segmenter?: new (locale: string) => Segmenter } = Intl;
  return intl.Segmenter === undefined ? null : new intl.Segmenter('fr');
}

const SEGMENTER = defaultSegmenter();

/** Case and accents ignored, as the index does; no ligature is folded. */
function fold(text: string): string {
  return text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
}

/**
 * The parts of a title a search marks: for each word of `q`, its tokens found from the start of
 * the title's tokens, as the index finds them. The title is cut between its own graphemes, never
 * at the indices of the folded text, which can be shorter or longer.
 */
export function highlight(
  title: string,
  q: string,
  segmenter: Segmenter | null = SEGMENTER,
): TitlePart[] {
  const tokens = [...title.matchAll(TOKEN)].map((match) => ({
    start: match.index,
    text: match[0],
    folded: fold(match[0]),
  }));
  const ranges: { start: number; end: number }[] = [];
  for (const word of searchWords(q)) {
    const phrase = [...word.matchAll(TOKEN)].map((match) => fold(match[0])).filter(Boolean);
    const last = phrase.length - 1;
    for (let i = 0; last >= 0 && i + last < tokens.length; i++) {
      const found = phrase.every((part, p) => {
        const folded = tokens[i + p]?.folded ?? '';
        return p === last ? folded.startsWith(part) : folded === part;
      });
      if (found) {
        phrase.forEach((part, p) => {
          const token = tokens[i + p];
          if (token !== undefined) {
            const length =
              p === last ? prefixLength(token.text, part, segmenter) : token.text.length;
            ranges.push({ start: token.start, end: graphemeEnd(title, token.start + length) });
          }
        });
      }
    }
  }
  return partsOf(title, ranges);
}

/** The length, in the token's own text, of its graphemes whose folded text covers `part`. */
function prefixLength(token: string, part: string, segmenter: Segmenter | null): number {
  let folded = '';
  let length = 0;
  for (const grapheme of graphemesOf(token, segmenter)) {
    if (folded.length >= part.length) {
      break;
    }
    folded += fold(grapheme);
    length += grapheme.length;
  }
  return length;
}

/** `end`, moved after the marks that complete the character before it. */
function graphemeEnd(title: string, end: number): number {
  TRAILING_MARKS.lastIndex = end;
  return end + (TRAILING_MARKS.exec(title)?.[0].length ?? 0);
}

function graphemesOf(text: string, segmenter: Segmenter | null): string[] {
  return segmenter === null
    ? (text.match(CODE_POINT_WITH_MARKS) ?? [])
    : [...segmenter.segment(text)].map((part) => part.segment);
}

function partsOf(title: string, ranges: { start: number; end: number }[]): TitlePart[] {
  const parts: TitlePart[] = [];
  let at = 0;
  for (const range of [...ranges].sort((a, b) => a.start - b.start || b.end - a.end)) {
    if (range.end <= at) {
      continue;
    }
    const start = Math.max(range.start, at);
    if (start > at) {
      parts.push({ text: title.slice(at, start), marked: false });
    }
    parts.push({ text: title.slice(start, range.end), marked: true });
    at = range.end;
  }
  if (at < title.length) {
    parts.push({ text: title.slice(at), marked: false });
  }
  return parts;
}
