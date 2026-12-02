// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: [
      'dist/*',
      'coverage/*',
      'build/*',
      'ios/*',
      'targets/.build/*',
      'src/api/schema.gen.ts',
    ],
  },
  {
    // Node's modules run in jest only: the ambient declarations of
    // src/features/offline/testing/node-sqlite.d.ts would otherwise type them in app code
    // (offline-cache design D1).
    files: ['src/**/*.{ts,tsx}'],
    ignores: [
      'src/features/offline/testing/**',
      '**/__fixtures__/**',
      'src/testing/**',
      '**/*.test.*',
    ],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['node:*'],
              message: "Node's modules are for tests only: they do not exist in the app.",
            },
            {
              group: ['**/testing/*', '**/__fixtures__/*', '@/testing/*'],
              message: 'Test helpers and fixtures are imported by tests only.',
            },
          ],
        },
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
