// The only importer of prismjs (fiche-templates design D7). `prismjs` sets `global.Prism`, which
// each component reads when it is evaluated, and a component extends the grammars it depends on:
// the imports below run in the order written (Babel turns them into requires in that order, in
// Metro as in jest), core first, then each component after its dependencies (prismjs's
// components.json). Do not sort them.
import Prism, { type Grammar, type Token } from 'prismjs';
import 'prismjs/components/prism-c';
import 'prismjs/components/prism-cpp';
import 'prismjs/components/prism-csharp';
import 'prismjs/components/prism-java';
import 'prismjs/components/prism-kotlin';
import 'prismjs/components/prism-go';
import 'prismjs/components/prism-rust';
import 'prismjs/components/prism-swift';
import 'prismjs/components/prism-python';
import 'prismjs/components/prism-ruby';
import 'prismjs/components/prism-markup-templating';
import 'prismjs/components/prism-php';
import 'prismjs/components/prism-bash';
import 'prismjs/components/prism-powershell';
import 'prismjs/components/prism-sql';
import 'prismjs/components/prism-yaml';
import 'prismjs/components/prism-json';
import 'prismjs/components/prism-toml';
import 'prismjs/components/prism-ini';
import 'prismjs/components/prism-properties';
import 'prismjs/components/prism-docker';
import 'prismjs/components/prism-nginx';
import 'prismjs/components/prism-makefile';
import 'prismjs/components/prism-diff';
import 'prismjs/components/prism-typescript';
import 'prismjs/components/prism-jsx';
import 'prismjs/components/prism-tsx';
import 'prismjs/components/prism-graphql';
import 'prismjs/components/prism-hcl';

export type { Grammar, Token };

/**
 * The languages the app colours, by Prism's name. `Prism.languages` also holds its helpers
 * (`extend`, `insertBefore`, `DFS`), grammars only extended by others (`clike`,
 * `markup-templating`) and empty ones (`text`, `plain`…): none of them is a language here.
 */
export const KNOWN_LANGUAGES = [
  'markup',
  'css',
  'javascript',
  'c',
  'cpp',
  'csharp',
  'java',
  'kotlin',
  'go',
  'rust',
  'swift',
  'python',
  'ruby',
  'php',
  'bash',
  'powershell',
  'sql',
  'yaml',
  'json',
  'toml',
  'ini',
  'properties',
  'docker',
  'nginx',
  'makefile',
  'diff',
  'typescript',
  'jsx',
  'tsx',
  'graphql',
  'hcl',
] as const;

/** The other names a fiche may give a language, lowercased (design D7). */
const ALIASES: Readonly<Record<string, (typeof KNOWN_LANGUAGES)[number]>> = {
  golang: 'go',
  sh: 'bash',
  shell: 'bash',
  zsh: 'bash',
  console: 'bash',
  yml: 'yaml',
  ts: 'typescript',
  js: 'javascript',
  py: 'python',
  kt: 'kotlin',
  rb: 'ruby',
  rs: 'rust',
  cs: 'csharp',
  'c#': 'csharp',
  'c++': 'cpp',
  dockerfile: 'docker',
  jsonc: 'json',
  json5: 'json',
  tf: 'hcl',
  terraform: 'hcl',
  html: 'markup',
  xml: 'markup',
  svg: 'markup',
};

const KNOWN = new Set<string>(KNOWN_LANGUAGES);

/**
 * The grammar of a code block's language, as the fiche writes it (any case, spaces around), or
 * null: `text`, empty or a language the app does not know is drawn plain.
 */
export function grammarFor(language: string): Grammar | null {
  const name = language.trim().toLowerCase();
  const known = ALIASES[name] ?? (KNOWN.has(name) ? name : null);
  return known === null ? null : (Prism.languages[known] ?? null);
}

/** Prism's tokenizer, for `highlight` only. */
export const tokenize = (code: string, grammar: Grammar) => Prism.tokenize(code, grammar);
