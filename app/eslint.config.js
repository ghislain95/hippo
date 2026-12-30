// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

// One component knows the glass of iOS and what stands for it without (glass-bars design D2).
const glass = {
  group: ['expo-glass-effect', 'expo-glass-effect/*'],
  message: 'Only @/ui/glass/Glass draws the glass of iOS (glass-bars design D2).',
};
// Reduced motion has one source (motion-foundation design D6): Reanimated's hook never changes after
// the launch, and its component overrides the setting of iOS.
const reducedMotion = {
  name: 'react-native-reanimated',
  importNames: ['useReducedMotion', 'ReducedMotionConfig'],
  message: 'Read @/ui/useReducedMotion, which follows iOS (motion-foundation design D6).',
};
// The launch screen has one door, the package and the one of expo-router (capture-and-states design D1).
const launchScreen =
  'Only @/features/launch/launchScreen keeps the launch screen or lets it leave.';
const launchDoors = [
  { name: 'expo-splash-screen', message: launchScreen },
  { name: 'expo-router', importNames: ['SplashScreen'], message: launchScreen },
];
// With react-native-screens, iOS asks the screen on top of the root stack for the colour of the clock:
// a `StatusBar`, that of Expo or of React Native, only counts inside a `Modal`.
const statusBar =
  'Use ScreenStatusBar of @/features/navigation in a tab, ModalStatusBar of @/ui/statusBar in a Modal: elsewhere, iOS never reads this one.';
// Every wait has one sign (bare-screens design D1).
const wait = 'A wait is a <WaitWave> of @/ui/art/WaitWave.';
/** What no file may import, whatever its block. */
const everywhere = {
  paths: [reducedMotion, { name: 'expo-status-bar', message: statusBar }, ...launchDoors],
  patterns: [
    glass,
    // Its inner files are another door to the same hook.
    {
      group: ['react-native-reanimated/*'],
      message: 'Import react-native-reanimated itself (motion-foundation design D6).',
    },
  ],
};
// The motion libraries draw and follow a finger: no route, nothing of the server's client nor of the
// copy does (motion-foundation design D7).
const motion = {
  group: [
    'react-native-reanimated',
    'react-native-gesture-handler',
    'react-native-worklets',
  ].flatMap((name) => [name, `${name}/*`]),
  message:
    'Movement and gestures live in @/ui and the features that draw, never in a route, @/api nor @/features/offline (motion-foundation design D7).',
};
const symbols = {
  group: ['expo-symbols', 'expo-symbols/*'],
  message: 'Icons are drawn by @/ui/Icon only (library design D11).',
};
// The copy's file is opened by one module, the iPhone's settings key-value file by another (settings
// design D2, morning-notification design D8): any other import of expo-sqlite would be a second
// door to a database.
const sqlite = {
  group: ['expo-sqlite', 'expo-sqlite/*'],
  message:
    'Only @/features/offline/db/expoCacheDb and @/features/settings/deviceSettings open SQLite (settings design D2).',
};
// The export's download and an image's upload are the only HTTP paths outside @/api/client
// (settings design D6, app-capture design D4); the images of the queue have their own module.
const fileSystem = {
  group: ['expo-file-system', 'expo-file-system/*'],
  message:
    'Only @/api/download, @/api/upload and @/features/offline/queue/captureFiles touch the file system (app-capture design D7).',
};
// iOS notifications and background tasks each have one door (morning-notification design D4).
const notifications = {
  group: ['expo-notifications', 'expo-notifications/*'],
  message:
    'Only @/features/notification/notifier talks to iOS notifications (morning-notification design D4).',
};
const backgroundTasks = {
  group: [
    'expo-background-task',
    'expo-background-task/*',
    'expo-task-manager',
    'expo-task-manager/*',
  ],
  message:
    'Only @/features/notification/backgroundTask asks iOS for background tasks (morning-notification design D4).',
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
    files: ['src/**/*.{ts,tsx}', 'index.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          ...everywhere,
          patterns: [
            ...everywhere.patterns,
            appleTargets,
            symbols,
            prism,
            sqlite,
            fileSystem,
            notifications,
            backgroundTasks,
          ],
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
          paths: everywhere.paths,
          patterns: [
            ...everywhere.patterns,
            appleTargets,
            symbols,
            prism,
            sqlite,
            fileSystem,
            notifications,
            backgroundTasks,
            ...testOnly,
          ],
        },
      ],
    },
  },
  {
    // The routes, the client of the server and the copy: no movement there. A later block replaces
    // the rule, so those of their own files below hold `motion` too.
    files: ['src/app/**/*.{ts,tsx}', 'src/api/**/*.{ts,tsx}', 'src/features/offline/**/*.{ts,tsx}'],
    ignores: appFiles.ignores,
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: everywhere.paths,
          patterns: [
            ...everywhere.patterns,
            motion,
            appleTargets,
            symbols,
            prism,
            sqlite,
            fileSystem,
            notifications,
            backgroundTasks,
            ...testOnly,
          ],
        },
      ],
    },
  },
  {
    // The only reader of what Reanimated knows of reduced motion, and its test.
    files: ['src/ui/useReducedMotion.ts', 'src/ui/useReducedMotion.test.tsx'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: everywhere.paths.filter((path) => path !== reducedMotion),
          patterns: [
            ...everywhere.patterns,
            appleTargets,
            symbols,
            prism,
            sqlite,
            fileSystem,
            notifications,
            backgroundTasks,
            ...testOnly,
          ],
        },
      ],
    },
  },
  {
    files: ['src/features/launch/launchScreen.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: everywhere.paths.filter((path) => !launchDoors.includes(path)),
          patterns: [
            ...everywhere.patterns,
            appleTargets,
            symbols,
            prism,
            sqlite,
            fileSystem,
            notifications,
            backgroundTasks,
            ...testOnly,
          ],
        },
      ],
    },
  },
  {
    // The only importer of the glass, and its test.
    files: ['src/ui/glass/Glass.tsx', 'src/ui/glass/Glass.test.tsx'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: everywhere.paths,
          patterns: [
            ...everywhere.patterns.filter((pattern) => pattern !== glass),
            appleTargets,
            symbols,
            prism,
            sqlite,
            fileSystem,
            notifications,
            backgroundTasks,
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
          paths: everywhere.paths,
          patterns: [
            ...everywhere.patterns,
            appleTargets,
            prism,
            sqlite,
            fileSystem,
            notifications,
            backgroundTasks,
            ...testOnly,
          ],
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
          paths: everywhere.paths,
          patterns: [
            ...everywhere.patterns,
            motion,
            appleTargets,
            symbols,
            prism,
            fileSystem,
            notifications,
            backgroundTasks,
            ...testOnly,
          ],
        },
      ],
    },
  },
  {
    // The iPhone's settings need the key-value store only, never the database API. A negated
    // pattern cannot re-include a path under an excluded one: the root is a path.
    files: ['src/features/settings/deviceSettings.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [...everywhere.paths, { name: 'expo-sqlite', message: sqlite.message }],
          patterns: [
            ...everywhere.patterns,
            appleTargets,
            symbols,
            prism,
            fileSystem,
            notifications,
            backgroundTasks,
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
          paths: everywhere.paths,
          patterns: [
            ...everywhere.patterns,
            motion,
            appleTargets,
            symbols,
            prism,
            sqlite,
            notifications,
            backgroundTasks,
            ...testOnly,
          ],
        },
      ],
    },
  },
  {
    files: ['src/features/notification/notifier.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: everywhere.paths,
          patterns: [
            ...everywhere.patterns,
            appleTargets,
            symbols,
            prism,
            sqlite,
            fileSystem,
            backgroundTasks,
            ...testOnly,
          ],
        },
      ],
    },
  },
  {
    files: ['src/features/notification/backgroundTask.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: everywhere.paths,
          patterns: [
            ...everywhere.patterns,
            appleTargets,
            symbols,
            prism,
            sqlite,
            fileSystem,
            notifications,
            ...testOnly,
          ],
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
          paths: everywhere.paths,
          patterns: [
            ...everywhere.patterns,
            appleTargets,
            symbols,
            sqlite,
            fileSystem,
            notifications,
            backgroundTasks,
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
          paths: everywhere.paths,
          patterns: [
            ...everywhere.patterns,
            motion,
            symbols,
            prism,
            sqlite,
            fileSystem,
            notifications,
            backgroundTasks,
            ...testOnly,
          ],
        },
      ],
    },
  },
  {
    files: ['src/features/offline/SyncProvider.test.tsx'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          ...everywhere,
          patterns: [
            ...everywhere.patterns,
            symbols,
            prism,
            sqlite,
            fileSystem,
            notifications,
            backgroundTasks,
          ],
        },
      ],
    },
  },
  {
    // The same rule under another name, so that it adds to the lists above. A test may import all of
    // React Native, to change what it answers.
    files: appFiles.files,
    ignores: [...appFiles.ignores, 'src/ui/statusBar.tsx'],
    rules: {
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          paths: [
            { name: 'react-native', importNames: ['StatusBar'], message: statusBar },
            { name: 'react-native', importNames: ['ActivityIndicator'], message: wait },
          ],
        },
      ],
    },
  },
  {
    // A title has its font (art-direction design D5). The word on a card that is swiped is none.
    files: ['src/**/*.tsx'],
    ignores: ['src/ui/motion/CardDeck.tsx'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector:
            'JSXOpeningElement[name.name="ThemedText"]:has(JSXAttribute[name.name="size"] > Literal[value=/^(sub)?heading$/]):has(JSXAttribute[name.name="weight"] > Literal[value="bold"])',
          message: 'A title is a <Title> of @/ui/Title.',
        },
      ],
    },
  },
  {
    // The config plugins, the drawings and their tests are run by Node (plugins/, design D1; art/,
    // art-direction design D2): jest's globals are declared here because the TypeScript block of
    // eslint-config-expo, which relaxes no-undef, does not apply to .js files.
    files: ['plugins/**/*.test.js', 'art/**/*.test.js'],
    languageOptions: {
      globals: {
        describe: 'readonly',
        test: 'readonly',
        expect: 'readonly',
        afterEach: 'readonly',
        jest: 'readonly',
      },
    },
  },
]);
