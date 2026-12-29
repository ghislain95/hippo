import { inlineText, withEdits } from './inlineText';

const plain = (text: string) => ({ text, bold: false, code: false });
const bold = (text: string) => ({ text, bold: true, code: false });
const code = (text: string) => ({ text, bold: false, code: true });

describe('inlineText, the formatting of a fiche text (design D10)', () => {
  test.each([
    ['plain text', 'Rien à signaler.', [plain('Rien à signaler.')]],
    ['bold', 'Il faut **Java 21**.', [plain('Il faut '), bold('Java 21'), plain('.')]],
    ['inline code', 'Dans `a.yml` ici', [plain('Dans '), code('a.yml'), plain(' ici')]],
    [
      'both, code inside bold',
      '**avec `x` dedans**',
      [bold('avec '), { text: 'x', bold: true, code: true }, bold(' dedans')],
    ],
    [
      'the example of the spec',
      'Il faut **Java 21** dans `application.properties`, pas `*` seul.',
      [
        plain('Il faut '),
        bold('Java 21'),
        plain(' dans '),
        code('application.properties'),
        plain(', pas '),
        code('*'),
        plain(' seul.'),
      ],
    ],
    ['an unpaired ** stays as written', 'a ** b', [plain('a ** b')]],
    ['a third ** stays as written', '**a** et **b', [bold('a'), plain(' et **b')]],
    ['a lone backquote stays as written', 'un ` seul', [plain('un ` seul')]],
    ['a * alone stays as written', '2 * 3 = 6', [plain('2 * 3 = 6')]],
    ['** inside code is code', '`a**b`', [code('a**b')]],
    ['an empty text', '', []],
  ])('%s', (_name, text, pieces) => {
    expect(inlineText(text)).toEqual(pieces);
  });
});

describe('withEdits, what is shown in another way than written (recipe-portions design D4)', () => {
  const edited = (text: string, isBold = false) => ({
    text,
    bold: isBold,
    code: false,
    edited: true,
  });
  const kept = (piece: ReturnType<typeof plain>) => ({ ...piece, edited: false });

  test.each([
    ['no edit', [plain('Cuire.')], [], [kept(plain('Cuire.'))]],
    [
      'inside a piece',
      [plain('Ajouter 200 g de farine')],
      [{ start: 8, end: 13, text: '400 g' }],
      [kept(plain('Ajouter ')), edited('400 g'), kept(plain(' de farine'))],
    ],
    [
      'a whole piece',
      [plain('Ajouter '), bold('200 g'), plain(' de farine')],
      [{ start: 8, end: 13, text: '400 g' }],
      [kept(plain('Ajouter ')), edited('400 g', true), kept(plain(' de farine'))],
    ],
    [
      'across pieces, with the look of the first',
      [plain('Ajouter '), bold('200'), plain(' g'), plain(' de farine')],
      [{ start: 8, end: 13, text: '400 g' }],
      [kept(plain('Ajouter ')), edited('400 g', true), kept(plain(' de farine'))],
    ],
    [
      'two edits, at both ends',
      [plain('2 œufs et 3')],
      [
        { start: 0, end: 1, text: '4' },
        { start: 10, end: 11, text: '6' },
      ],
      [edited('4'), kept(plain(' œufs et ')), edited('6')],
    ],
    [
      'an addition, without the look of what it follows',
      [plain('Fondre '), bold('4 oz'), plain(' de beurre')],
      [{ start: 11, end: 11, text: ' (≈ 115 g)' }],
      [
        kept(plain('Fondre ')),
        kept(bold('4 oz')),
        { ...kept(plain(' (≈ 115 g)')), added: true },
        kept(plain(' de beurre')),
      ],
    ],
    [
      'an addition right after an edit across pieces',
      [bold('4'), plain(' oz de beurre')],
      [
        { start: 0, end: 4, text: '8 oz' },
        { start: 4, end: 4, text: ' (≈ 225 g)' },
      ],
      [
        edited('8 oz', true),
        { ...kept(plain(' (≈ 225 g)')), added: true },
        kept(plain(' de beurre')),
      ],
    ],
    ['no text', [], [], []],
  ])('%s', (_name, pieces, edits, drawn) => {
    expect(withEdits(pieces, edits)).toEqual(drawn);
  });
});
