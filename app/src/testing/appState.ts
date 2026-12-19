// The app as the user opens it: jest's automock of React Native leaves `AppState.currentState` a
// mock function, never a state. Every test starts `active`; a launch by iOS in the background
// replaces it (`jest.replaceProperty(AppState, 'currentState', 'background')`). Loaded by
// jest.config.js.
import { AppState } from 'react-native';

Object.defineProperty(AppState, 'currentState', {
  value: 'active',
  writable: true,
  configurable: true,
});
