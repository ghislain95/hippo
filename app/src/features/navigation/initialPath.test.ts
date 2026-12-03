import { initialPath } from './initialPath';

test.each([
  ['/item/01JB8Z6Q4M', '/(tabs)/(today)/item/01JB8Z6Q4M'],
  ['hippo://item/01JB8Z6Q4M', '/(tabs)/(today)/item/01JB8Z6Q4M'],
  ['hippo:///item/01JB8Z6Q4M?x=1', '/(tabs)/(today)/item/01JB8Z6Q4M?x=1'],
  ['hippo://', 'hippo://'],
  ['/', '/'],
  ['/library', '/library'],
  [
    'hippo://expo-development-client/?url=http%3A%2F%2F127.0.0.1',
    'hippo://expo-development-client/?url=http%3A%2F%2F127.0.0.1',
  ],
])('the link %s opens %s', (path, expected) => {
  expect(initialPath(path)).toBe(expected);
});
