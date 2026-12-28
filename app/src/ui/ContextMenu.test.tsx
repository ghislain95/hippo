// The link of a native menu, which jest does not draw: what it is made of (category-card design D10).
import { Link } from 'expo-router';
import { Children, isValidElement, type ReactElement } from 'react';
import { View } from 'react-native';

import { ContextMenu, type MenuAction } from './ContextMenu';

const EDIT: MenuAction = { key: 'edit', title: 'Modifier…', icon: 'pencil', onPress: jest.fn() };
const row = <View />;
type Drawn = ReactElement<{ children: ReactElement[]; menu?: ReactElement }>;
const drawn = (props: Omit<Parameters<typeof ContextMenu>[0], 'children'>) =>
  ContextMenu({ children: row, ...props }) as Drawn;

test('a row whose gestures are still to come is in the same link as once they are there', () => {
  // Another one would mount the row again, and what lands on it would lose it.
  const [before, after] = [drawn({ actions: [] }), drawn({ actions: [EDIT] })];
  expect(before.type).toBe(after.type);
  const partsOf = (link: Drawn) =>
    Children.toArray(link.props.children).map((part) => isValidElement(part) && part.type);
  expect(partsOf(before)).toEqual([Link.Trigger, Link.Menu]);
  expect(partsOf(after)).toEqual(partsOf(before));

  const opens = { href: { pathname: '/category' as const } } as never;
  const [closed, open] = [drawn({ actions: [], opens }), drawn({ actions: [EDIT], opens })];
  expect(closed.type).toBe(open.type);
  expect(closed.props.menu?.type).toBe(Link.Menu);
});

test('a row that never has any has no link', () => {
  expect(drawn({ actions: undefined })).toBe(row);
});
