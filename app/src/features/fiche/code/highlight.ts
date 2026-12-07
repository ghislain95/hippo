import { grammarFor, tokenize, type Token } from './prismLanguages';

/** What a piece of code is, for its colour (design D7). */
export type Role = 'keyword' | 'string' | 'comment' | 'number' | 'type' | 'function';

/** A run of code drawn in one colour; `null` is the text's colour. */
export type Piece = { text: string; role: Role | null };

/** Prism's token types and aliases that have a colour (design D7); any other has none. */
const ROLES: Readonly<Record<string, Role>> = {
  keyword: 'keyword',
  atrule: 'keyword',
  important: 'keyword',
  rule: 'keyword',
  directive: 'keyword',
  selector: 'keyword',
  string: 'string',
  char: 'string',
  regex: 'string',
  'attr-value': 'string',
  url: 'string',
  'template-string': 'string',
  inserted: 'string',
  comment: 'comment',
  prolog: 'comment',
  doctype: 'comment',
  cdata: 'comment',
  number: 'number',
  boolean: 'number',
  constant: 'number',
  symbol: 'number',
  entity: 'number',
  deleted: 'number',
  'class-name': 'type',
  builtin: 'type',
  namespace: 'type',
  annotation: 'type',
  tag: 'type',
  decorator: 'type',
  function: 'function',
  property: 'function',
  'attr-name': 'function',
  key: 'function',
  variable: 'function',
  parameter: 'function',
};

const roleOfName = (name: string): Role | null =>
  Object.prototype.hasOwnProperty.call(ROLES, name) ? (ROLES[name] ?? null) : null;

/** A token's role: its type first, then its aliases in order. */
function roleOf(token: Token): Role | null {
  const aliases = token.alias === undefined ? [] : [token.alias].flat();
  for (const name of [token.type, ...aliases]) {
    const role = roleOfName(name);
    if (role !== null) {
      return role;
    }
  }
  return null;
}

type Stream = string | Token | (string | Token)[];

/** The token stream as runs of text, each with the role of its innermost token that has one. */
function flatten(stream: Stream, inherited: Role | null, out: Piece[]): void {
  if (typeof stream === 'string') {
    out.push({ text: stream, role: inherited });
  } else if (Array.isArray(stream)) {
    for (const part of stream) {
      flatten(part, inherited, out);
    }
  } else {
    flatten(stream.content, roleOf(stream) ?? inherited, out);
  }
}

/** The runs cut at each `\n` into lines, the empty runs dropped and the neighbours of one role joined. */
function intoLines(runs: Piece[]): Piece[][] {
  const lines: Piece[][] = [[]];
  for (const run of runs) {
    run.text.split('\n').forEach((text, index) => {
      if (index > 0) {
        lines.push([]);
      }
      const line = lines[lines.length - 1] ?? [];
      const last = line[line.length - 1];
      if (text === '') {
        return;
      }
      if (last !== undefined && last.role === run.role) {
        last.text += text;
      } else {
        line.push({ text, role: run.role });
      }
    });
  }
  return lines;
}

/**
 * A code block's code in lines of coloured pieces (design D7). Pure, and it never changes the
 * code: the pieces of each line concatenated, the lines joined by `\n`, are the code byte for
 * byte (RG-41). Without a grammar, or if Prism fails on the code, every piece is plain.
 */
export function highlight(code: string, language: string): Piece[][] {
  const grammar = grammarFor(language);
  const runs: Piece[] = [];
  if (grammar !== null) {
    try {
      flatten(tokenize(code, grammar), null, runs);
    } catch {
      runs.length = 0;
    }
  }
  const lines = intoLines(runs.length === 0 ? [{ text: code, role: null }] : runs);
  // Prism keeps every character; should a grammar ever drop one, the code is drawn plain.
  return drawnText(lines) === code ? lines : intoLines([{ text: code, role: null }]);
}

function drawnText(lines: Piece[][]): string {
  return lines.map((line) => line.map((piece) => piece.text).join('')).join('\n');
}
