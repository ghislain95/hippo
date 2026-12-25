// jest lays nothing out: a view answers where it is as React Native does for one that has no place yet,
// until a test says where its finger is (`press.ts`). Loaded by jest.config.js.
import { View } from 'react-native';

Object.assign((View as unknown as { prototype: object }).prototype, {
  getBoundingClientRect: () => ({ x: 0, y: 0, width: 0, height: 0 }),
});
