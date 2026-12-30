// The motion libraries in jest, with the mocks they ship. Loaded by jest.config.js.
import 'react-native-gesture-handler/jestSetup';

// A movement mocked by Reanimated ends as it starts: what its end tells React is told then too, where the
// mock of worklets would queue it, and a test that reads right after would see it halfway.
jest.mock('react-native-worklets', () => ({
  ...jest.requireActual('react-native-worklets/src/mock'),
  scheduleOnRN: <Told extends unknown[]>(run: (...told: Told) => void, ...told: Told) =>
    run(...told),
}));
jest.mock('react-native-reanimated', () => jest.requireActual('react-native-reanimated/mock'));
