// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

// In node_modules through expo-router only, not dependencies of the app (library design D11): an
// import would break with a later version of expo-router.
const transitivePackages = [
  'expo-glass-effect',
  'react-native-reanimated',
  'react-native-gesture-handler',
  'react-native-worklets',
];
const transitive = {
  paths: transitivePackages.map((name) => ({
    name,
    message: 'Only there through expo-router: not a dependency of the app.',
  })),
  patterns: [
    {
      group: transitivePackages.map((name) => `${name}/*`),
      message: 'Only there through expo-router: not a dependency of the app.',
    },
  ],
};
const symbols = {
  group: ['expo-symbols', 'expo-symbols/*'],
  message: 'Icons are drawn by @/ui/Icon only (library design D11).',
};
const prism = {
  group: ['prismjs', 'prismjs/*'],
  message:
    'prismjs is imported by @/features/fiche/code/prismLanguages only: the order of its imports matters (fiche-templates design D7).',
};
const testOnly = [
  {
    group: ['node:*'],
    message: "Node's modules are for tests only: they do not exist in the app.",
  },
  {
    group: ['**/testing/*', '**/__fixtures__/*', '@/testing/*'],
    message: 'Test helpers and fixtures are imported by tests only.',
  },
];
const appFiles = {
  files: ['src/**/*.{ts,tsx}'],
  ignores: [
    'src/features/offline/testing/**',
    '**/__fixtures__/**',
    'src/testing/**',
    '**/*.test.*',
  ],
};

module.exports = defineConfig([
  expoConfig,
  {
    ignores: [
      '.expo/*',
      'dist/*',
      'coverage/*',
      'build/*',
      'ios/*',
      'targets/.build/*',
      'src/api/schema.gen.ts',
    ],
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        { ...transitive, patterns: [...transitive.patterns, symbols, prism] },
      ],
    },
  },
  {
    // Node's modules run in jest only: the ambient declarations of
    // src/features/offline/testing/node-sqlite.d.ts would otherwise type them in app code
    // (offline-cache design D1). A later block replaces the rule, so each list is complete.
    ...appFiles,
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: transitive.paths,
          patterns: [...transitive.patterns, symbols, prism, ...testOnly],
        },
      ],
    },
  },
  {
    files: ['src/ui/Icon.tsx'],
    rules: {
      'no-restricted-imports': [
        'error',
        { paths: transitive.paths, patterns: [...transitive.patterns, prism, ...testOnly] },
      ],
    },
  },
  {
    files: ['src/features/fiche/code/prismLanguages.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        { paths: transitive.paths, patterns: [...transitive.patterns, symbols, ...testOnly] },
      ],
    },
  },
  {
    // The config plugins and their tests are CommonJS run by Node (plugins/, design D1): jest's
    // globals are declared here because the TypeScript block of eslint-config-expo, which
    // relaxes no-undef, does not apply to .js files.
    files: ['plugins/**/*.test.js'],
    languageOptions: {
      globals: { describe: 'readonly', test: 'readonly', expect: 'readonly' },
    },
  },
]);
