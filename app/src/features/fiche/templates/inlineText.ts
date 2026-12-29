/** A run of a fiche text with one look. */
export type InlinePiece = { text: string; bold: boolean; code: boolean };

/** A fiche text as it is read, without its marks. */
export function plainText(text: string): string {
  return inlineText(text)
    .map((piece) => piece.text)
    .join('');
}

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

/** A range of the plain text of a fiche text, and what is shown in its place; added there when it is empty. */
export type TextEdit = { start: number; end: number; text: string };

/** Whether an edit adds to the text, which stays as it is written. */
export function isAddition({ start, end }: TextEdit): boolean {
  return start === end;
}

/** A piece as it is drawn: `edited` when its text is not the one of the fiche, `added` when it comes with it. */
export type DrawnPiece = InlinePiece & { edited: boolean; added?: true };

/**
 * The pieces with these edits of their joined text, in order: an amount is read whole whatever its
 * marks (« **200** g »). An edit takes the look of the piece it starts in, an addition none.
 */
export function withEdits(
  pieces: readonly InlinePiece[],
  edits: readonly TextEdit[],
): DrawnPiece[] {
  const drawn: DrawnPiece[] = [];
  let start = 0;
  for (const piece of pieces) {
    const end = start + piece.text.length;
    let at = start;
    const keepUntil = (to: number) => {
      if (to > at) {
        drawn.push({ ...piece, text: piece.text.slice(at - start, to - start), edited: false });
      }
    };
    for (const edit of edits) {
      if (isAddition(edit)) {
        // At the end of a piece rather than at the start of the next one.
        if (edit.start > start && edit.start <= end) {
          keepUntil(edit.start);
          at = edit.start;
          drawn.push({ text: edit.text, bold: false, code: false, edited: false, added: true });
        }
      } else if (edit.start < end && edit.end > at) {
        keepUntil(edit.start);
        if (edit.start >= start) {
          drawn.push({ ...piece, text: edit.text, edited: true });
        }
        at = Math.min(edit.end, end);
      }
    }
    keepUntil(end);
    start = end;
  }
  return drawn;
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
