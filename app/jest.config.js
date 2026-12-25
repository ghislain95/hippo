// Dates are shown by local calendar day (library design D8): every test runs in Paris time, inherited
// by jest's workers. `TZ` itself is overwritten, so that a machine set elsewhere changes nothing;
// JEST_TZ runs a suite written for any time zone in another one (docs/dev/testing.md).
process.env.TZ = process.env.JEST_TZ ?? 'Europe/Paris';

/** @type {import('jest').Config} */
module.exports = {
  preset: 'jest-expo',
  globalSetup: '<rootDir>/jest.globalSetup.js',
  // Lets a test run the real engine of Reanimated (motion-foundation design D8).
  resolver: 'react-native-reanimated/jest/resolver',
  // Here and not in `renderApp`: a test file may load the native header before it.
  setupFiles: [
    '<rootDir>/src/testing/nativeHeader.ts',
    '<rootDir>/src/testing/appState.ts',
    '<rootDir>/src/testing/deviceMocks.ts',
    '<rootDir>/src/testing/motionMocks.ts',
    '<rootDir>/src/testing/viewPlaces.ts',
  ],
  // The routes of the app are loaded before the first test (`renderApp`), out of this time. What is
  // left is a slow runner, with coverage and parallel workers, that passed jest's 5 s default
  // (item-fiche, PR #61). A test out of time leaves its app mounted, and every later one of its file
  // fails on overlapping act() calls. A hung test still fails, after 20 s.
  testTimeout: 20_000,
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
  },
  collectCoverageFrom: [
    'src/**/*.{ts,tsx}',
    '!src/**/*.gen.ts',
    '!src/**/*.typecheck.ts',
    '!src/app/**',
  ],
};
