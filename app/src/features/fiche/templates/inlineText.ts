/** A run of a fiche text with one look. */
export type InlinePiece = { text: string; bold: boolean; code: boolean };

type Token = { kind: 'text'; text: string } | { kind: 'code'; text: string } | { kind: 'mark' };

/**
 * The pieces of a fiche text (design D10): `**bold**` and `` `code` `` lose their marks, the only
 * formatting of the schema (`_common.schema.json`, `text`); code may sit inside bold. An unpaired
 * `**`, a lone backquote or a lone `*` stays as written: nothing of the text is hidden (RG-41).
 */
export function inlineText(text: string): InlinePiece[] {
  const tokens = tokensOf(text);
  const marks = tokens.filter((token) => token.kind === 'mark').length;
  // An odd mark left at the end has no partner: it is text.
  let unpaired = marks % 2 === 1 ? marks : 0;
  let seen = 0;
  let bold = false;
  const pieces: InlinePiece[] = [];
  const push = (piece: InlinePiece) => {
    const last = pieces[pieces.length - 1];
    if (last !== undefined && last.bold === piece.bold && last.code === piece.code) {
      last.text += piece.text;
    } else if (piece.text !== '') {
      pieces.push(piece);
    }
  };
  for (const token of tokens) {
    if (token.kind === 'mark') {
      seen += 1;
      if (seen === unpaired) {
        unpaired = 0;
        push({ text: '**', bold, code: false });
      } else {
        bold = !bold;
      }
    } else {
      push({ text: token.text, bold, code: token.kind === 'code' });
    }
  }
  return pieces;
}

function tokensOf(text: string): Token[] {
  const tokens: Token[] = [];
  let plain = '';
  const flush = () => {
    if (plain !== '') {
      tokens.push({ kind: 'text', text: plain });
      plain = '';
    }
  };
  let i = 0;
  while (i < text.length) {
    if (text[i] === '`') {
      const end = text.indexOf('`', i + 1);
      if (end > i + 1) {
        flush();
        tokens.push({ kind: 'code', text: text.slice(i + 1, end) });
        i = end + 1;
        continue;
      }
    } else if (text.startsWith('**', i)) {
      flush();
      tokens.push({ kind: 'mark' });
      i += 2;
      continue;
    }
    plain += text[i];
    i += 1;
  }
  flush();
  return tokens;
}
