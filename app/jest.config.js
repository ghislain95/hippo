// Dates are shown by local calendar day (library design D8): every test runs in Paris time, inherited
// by jest's workers.
process.env.TZ = 'Europe/Paris';

/** @type {import('jest').Config} */
module.exports = {
  preset: 'jest-expo',
  globalSetup: '<rootDir>/jest.globalSetup.js',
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
