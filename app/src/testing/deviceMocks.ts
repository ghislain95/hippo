// What the iPhone keeps and does on its own, a fake in every test: the settings file
// (expo-sqlite/kv-store: the theme choice, kept across a relaunch on demand, and the morning
// notification's choice, kept across a relaunch), iOS notifications and background tasks
// (morning-notification design D12), and the launch screen it keeps over the app
// (capture-and-states design D1). Here and not in `renderApp`, so that a test file importing a
// module of the app before it never loads the native ones. Loaded by jest.config.js.
jest.mock('@/features/settings/deviceSettings', () => ({
  createThemeChoiceStore: () =>
    jest.requireActual<typeof import('./themeChoiceMemory')>('./themeChoiceMemory')
      .themeChoiceMemory.store,
  createMorningChoiceStore: () =>
    jest.requireActual<typeof import('./morningChoiceMemory')>('./morningChoiceMemory')
      .stableMorningStore,
}));
jest.mock(
  'expo-notifications',
  () =>
    jest.requireActual<typeof import('./fakeNotifications')>('./fakeNotifications')
      .fakeNotificationsModule,
);
jest.mock(
  'expo-background-task',
  () =>
    jest.requireActual<typeof import('./fakeNotifications')>('./fakeNotifications')
      .fakeBackgroundTaskModule,
);
jest.mock(
  'expo-task-manager',
  () =>
    jest.requireActual<typeof import('./fakeNotifications')>('./fakeNotifications')
      .fakeTaskManagerModule,
);
jest.mock(
  'expo-splash-screen',
  () =>
    jest.requireActual<typeof import('./fakeLaunchScreen')>('./fakeLaunchScreen')
      .fakeLaunchScreenModule,
);
