// The colouring of a code block (fiche-templates design D7): it never changes the code, and it
// gives each family of languages its roles.
import generic from '../../../../../docs/prompt/schemas/examples/generic.json';
import note from '../../../../../docs/prompt/schemas/examples/note.json';
import place from '../../../../../docs/prompt/schemas/examples/place.json';
import recipe from '../../../../../docs/prompt/schemas/examples/recipe.json';
import resource from '../../../../../docs/prompt/schemas/examples/resource.json';
import techArticle from '../../../../../docs/prompt/schemas/examples/tech_article.json';
import tip from '../../../../../docs/prompt/schemas/examples/tip.json';
import tutorial from '../../../../../docs/prompt/schemas/examples/tutorial.json';

import { highlight, type Piece, type Role } from './highlight';
import { grammarFor, KNOWN_LANGUAGES } from './prismLanguages';

/** Every example of docs/prompt/schemas/examples, one per type (ADR-0011). */
const EXAMPLES: Record<string, unknown> = {
  generic,
  note,
  place,
  recipe,
  resource,
  tech_article: techArticle,
  tip,
  tutorial,
};

type CodeBlock = { language: string; code: string };

/** Every code block of a fiche: an object with a `language` and a `code`, at any depth. */
function codeBlocksOf(value: unknown): CodeBlock[] {
  if (Array.isArray(value)) {
    return value.flatMap(codeBlocksOf);
  }
  if (value === null || typeof value !== 'object') {
    return [];
  }
  const record = value as Record<string, unknown>;
  const own =
    typeof record.language === 'string' && typeof record.code === 'string'
      ? [{ language: record.language, code: record.code }]
      : [];
  return [...own, ...Object.values(record).flatMap(codeBlocksOf)];
}

const exampleBlocks: [string, CodeBlock][] = Object.entries(EXAMPLES).flatMap(([name, example]) =>
  codeBlocksOf(example).map((block): [string, CodeBlock] => [name, block]),
);

/** What the pieces draw: the pieces concatenated, lines joined by `\n`. */
function drawn(lines: Piece[][]): string {
  return lines.map((line) => line.map((piece) => piece.text).join('')).join('\n');
}

/** The roles of the characters of the first `fragment` of `code`, without repetition. */
function rolesOf(code: string, language: string, fragment: string): (Role | null)[] {
  const start = code.indexOf(fragment);
  if (start < 0) {
    throw new Error(`No ${fragment} in the code`);
  }
  const perChar: (Role | null)[] = [];
  highlight(code, language).forEach((line, index) => {
    if (index > 0) {
      perChar.push(null);
    }
    for (const piece of line) {
      perChar.push(...Array.from({ length: piece.text.length }, () => piece.role));
    }
  });
  return [...new Set(perChar.slice(start, start + fragment.length))];
}

/** A pseudo-random generator with a seed: the same strings at each run. */
function generator(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
    return state / 2_147_483_648;
  };
}

const ALPHABET = [
  ...'abcXYZ019_$@#!?%&|^~<>=+-*/\\.,;:()[]{}\'"`',
  ' ',
  '\t',
  '\n',
  '\r\n',
  '\r',
  'é',
  'ß',
  '漢字',
  '🦛',
  '​',
  'func ',
  'class ',
  'return ',
  '// ',
  '/* ',
  '*/',
  '# ',
  '-- ',
  '<div>',
  '"""',
  '${',
  '0x1F',
  '3.14',
];

function generated(count: number, seed: number): string[] {
  const next = generator(seed);
  return Array.from({ length: count }, () => {
    const length = Math.floor(next() * 80);
    return Array.from({ length }, () => ALPHABET[Math.floor(next() * ALPHABET.length)] ?? '').join(
      '',
    );
  });
}

describe('highlight never changes the code (design D7, RG-41)', () => {
  test('there are code blocks in the examples', () => {
    expect(exampleBlocks.length).toBeGreaterThan(0);
  });

  test.each(exampleBlocks)('the code block of %s is drawn byte for byte', (_name, block) => {
    const lines = highlight(block.code, block.language);

    expect(drawn(lines)).toBe(block.code);
    // And coloured: the code was tokenized, not drawn plain for want of keeping it.
    expect(lines.flat().some((piece) => piece.role !== null)).toBe(true);
  });

  test.each([
    ['an empty code', ''],
    ['a single line break', '\n'],
    ['a trailing line break', 'func main() {}\n'],
    ['tabs', '\tfunc main() {\n\t\treturn\n\t}'],
    ['CRLF line ends', 'func main() {\r\n\treturn "x"\r\n}\r\n'],
    ['unicode', '// café 🦛 漢字\nfunc é() { return "ß" }'],
    ['blank lines', '\n\n\nfunc\n\n'],
  ])('%s, in every language', (_name, code) => {
    for (const language of [...KNOWN_LANGUAGES, 'text', 'brainfuck']) {
      expect(drawn(highlight(code, language))).toBe(code);
    }
  });

  test('generated strings, in every language', () => {
    const codes = generated(40, 2026);
    for (const language of [...KNOWN_LANGUAGES, 'text', 'brainfuck']) {
      for (const code of codes) {
        expect(drawn(highlight(code, language))).toBe(code);
      }
    }
  });

  test('one list of pieces per line', () => {
    expect(highlight('a\nb\n', 'text')).toEqual([
      [{ text: 'a', role: null }],
      [{ text: 'b', role: null }],
      [],
    ]);
    expect(highlight('', 'go')).toEqual([[]]);
  });

  test('no empty piece is drawn', () => {
    for (const language of KNOWN_LANGUAGES) {
      for (const line of highlight('// a\n\nfunc x() { return "y" }\n', language)) {
        for (const piece of line) {
          expect(piece.text).not.toBe('');
        }
      }
    }
  });
});

describe('highlight gives each family of languages its roles (design D7)', () => {
  const samples: Record<string, string> = {
    go: '// ok\nfunc main() { return "x" }',
    java: 'public class Main {\n  @Override\n  void run() { int n = 42; String s = "hi"; foo(); }\n}',
    yaml: 'server:\n  port: 8080 # a comment\n  name: "hippo"\n  on: true',
    bash: '# a comment\necho "hi" && ls -la\nif [ -f x ]; then exit 1; fi',
    sql: "SELECT id, COUNT(*) FROM items WHERE name = 'x' AND n > 3; -- a comment",
    json: '{"a": 1, "b": "s", "c": true}',
    typescript: 'interface Foo { a: number }\nconst x = make("s", 3); // a comment',
    properties: '# a comment\nspring.threads.virtual.enabled=true',
  };

  test.each<[string, string, Role | null]>([
    ['go', '// ok', 'comment'],
    ['go', 'func', 'keyword'],
    ['go', 'main', 'function'],
    ['go', '"x"', 'string'],
    ['go', '{', null],
    ['java', 'public', 'keyword'],
    ['java', 'Main', 'type'],
    ['java', '@Override', 'type'],
    ['java', 'run', 'function'],
    ['java', '42', 'number'],
    ['java', '"hi"', 'string'],
    ['yaml', 'server', 'function'],
    ['yaml', '8080', 'number'],
    ['yaml', '# a comment', 'comment'],
    ['yaml', '"hippo"', 'string'],
    ['yaml', 'true', 'number'],
    ['bash', '# a comment', 'comment'],
    ['bash', 'echo', 'type'],
    ['bash', '"hi"', 'string'],
    ['bash', '-la', 'function'],
    ['bash', 'if', 'keyword'],
    ['sql', 'SELECT', 'keyword'],
    ['sql', 'COUNT', 'function'],
    ['sql', "'x'", 'string'],
    ['sql', '3', 'number'],
    ['sql', '-- a comment', 'comment'],
    ['json', '"a"', 'function'],
    ['json', '1', 'number'],
    ['json', '"s"', 'string'],
    ['json', 'true', 'number'],
    ['typescript', 'interface', 'keyword'],
    ['typescript', 'Foo', 'type'],
    ['typescript', 'number', 'type'],
    ['typescript', 'make', 'function'],
    ['typescript', '// a comment', 'comment'],
    ['properties', '# a comment', 'comment'],
    ['properties', 'spring.threads.virtual.enabled', 'function'],
    ['properties', 'true', 'string'],
  ])('%s: %p is a %p', (language, fragment, role) => {
    expect(rolesOf(samples[language] ?? '', language, fragment)).toEqual([role]);
  });
});

describe('grammarFor reads the language as the fiche writes it (design D7)', () => {
  test.each([
    ['golang', 'go'],
    ['Go', 'go'],
    ['  go  ', 'go'],
    ['sh', 'bash'],
    ['shell', 'bash'],
    ['zsh', 'bash'],
    ['console', 'bash'],
    ['yml', 'yaml'],
    ['ts', 'typescript'],
    ['js', 'javascript'],
    ['py', 'python'],
    ['kt', 'kotlin'],
    ['rb', 'ruby'],
    ['rs', 'rust'],
    ['cs', 'csharp'],
    ['C#', 'csharp'],
    ['c++', 'cpp'],
    ['Dockerfile', 'docker'],
    ['jsonc', 'json'],
    ['json5', 'json'],
    ['tf', 'hcl'],
    ['terraform', 'hcl'],
    ['html', 'markup'],
    ['xml', 'markup'],
    ['svg', 'markup'],
  ])('%p is read as %p', (alias, language) => {
    const grammar = grammarFor(alias);
    expect(grammar).not.toBeNull();
    expect(grammar).toBe(grammarFor(language));
  });

  test.each(KNOWN_LANGUAGES)('%s has a grammar', (language) => {
    expect(grammarFor(language)).not.toBeNull();
  });

  test.each([
    'text',
    'plaintext',
    'txt',
    'plain',
    '',
    '   ',
    'brainfuck',
    'extend',
    'DFS',
    'clike',
  ])('%p has no grammar', (language) => {
    expect(grammarFor(language)).toBeNull();
  });

  test.each(['text', 'brainfuck', ''])('a block in %p is plain', (language) => {
    expect(highlight('func main() { return "x" } // ok\n\tdone', language)).toEqual([
      [{ text: 'func main() { return "x" } // ok', role: null }],
      [{ text: '\tdone', role: null }],
    ]);
  });
});
