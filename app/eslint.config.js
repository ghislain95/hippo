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
// The copy's file is opened by one module, the theme choice's key-value file by another (settings
// design D2): any other import of expo-sqlite would be a second door to a database.
const sqlite = {
  group: ['expo-sqlite', 'expo-sqlite/*'],
  message:
    'Only @/features/offline/db/expoCacheDb and @/features/settings/themeChoiceStore open SQLite (settings design D2).',
};
// The export's download and an image's upload are the only HTTP paths outside @/api/client
// (settings design D6, app-capture design D4); the images of the queue have their own module.
const fileSystem = {
  group: ['expo-file-system', 'expo-file-system/*'],
  message:
    'Only @/api/download, @/api/upload and @/features/offline/queue/captureFiles touch the file system (app-capture design D7).',
};
const prism = {
  group: ['prismjs', 'prismjs/*'],
  message:
    'prismjs is imported by @/features/fiche/code/prismLanguages only: the order of its imports matters (fiche-templates design D7).',
};
// The widget is reloaded from SyncProvider only (ios-widget design D8); the package's storage
// functions need an App Group, which Hippo never has (ADR-0013, ADR-0049).
const appleTargets = {
  group: ['@bacons/apple-targets', '@bacons/apple-targets/*'],
  message: 'Only @/features/offline/SyncProvider reloads the widget (ios-widget design D8).',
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
        {
          ...transitive,
          patterns: [...transitive.patterns, appleTargets, symbols, prism, sqlite, fileSystem],
        },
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
          patterns: [
            ...transitive.patterns,
            appleTargets,
            symbols,
            prism,
            sqlite,
            fileSystem,
            ...testOnly,
          ],
        },
      ],
    },
  },
  {
    files: ['src/ui/Icon.tsx'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: transitive.paths,
          patterns: [...transitive.patterns, appleTargets, prism, sqlite, fileSystem, ...testOnly],
        },
      ],
    },
  },
  {
    files: ['src/features/offline/db/expoCacheDb.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: transitive.paths,
          patterns: [...transitive.patterns, appleTargets, symbols, prism, fileSystem, ...testOnly],
        },
      ],
    },
  },
  {
    // The theme choice's store needs the key-value store only, never the database API. A
    // negated pattern cannot re-include a path under an excluded one: the root is a path.
    files: ['src/features/settings/themeChoiceStore.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [...transitive.paths, { name: 'expo-sqlite', message: sqlite.message }],
          patterns: [
            ...transitive.patterns,
            appleTargets,
            symbols,
            prism,
            fileSystem,
            { ...sqlite, group: ['expo-sqlite/*', '!expo-sqlite/kv-store'] },
            ...testOnly,
          ],
        },
      ],
    },
  },
  {
    files: [
      'src/api/download.ts',
      'src/api/upload.ts',
      'src/features/offline/queue/captureFiles.ts',
    ],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: transitive.paths,
          patterns: [...transitive.patterns, appleTargets, symbols, prism, sqlite, ...testOnly],
        },
      ],
    },
  },
  {
    files: ['src/features/fiche/code/prismLanguages.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: transitive.paths,
          patterns: [
            ...transitive.patterns,
            appleTargets,
            symbols,
            sqlite,
            fileSystem,
            ...testOnly,
          ],
        },
      ],
    },
  },
  {
    files: ['src/features/offline/SyncProvider.tsx'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: transitive.paths,
          patterns: [...transitive.patterns, symbols, prism, sqlite, fileSystem, ...testOnly],
        },
      ],
    },
  },
  {
    files: ['src/features/offline/SyncProvider.test.tsx'],
    rules: {
      'no-restricted-imports': [
        'error',
        { ...transitive, patterns: [...transitive.patterns, symbols, prism, sqlite, fileSystem] },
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
