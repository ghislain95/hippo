// jest lays nothing out: a view answers where it is as React Native does for one that has no place yet,
// until a test says where its finger is (`press.ts`). Loaded by jest.config.js.
import { ScrollView, Text, View } from 'react-native';

for (const drawn of [View, Text, ScrollView]) {
  Object.assign((drawn as unknown as { prototype: object }).prototype, {
    getBoundingClientRect: () => ({ x: 0, y: 0, width: 0, height: 0 }),
  });
}
