// The part of a screen that what was touched grows into (news-cards design D9), as the native view of
// expo-router takes it: `testing/fakeZoom`, which stands for it everywhere else, cannot tell.
import { render, screen, within } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { Text, View } from 'react-native';

import { ZoomTarget } from './ZoomTarget';

jest.mock('expo-router', () => {
  const { createElement } = jest.requireActual<typeof import('react')>('react');
  const { View: Native } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    Link: {
      AppleZoomTarget: (props: { children: ReactNode }) =>
        createElement(Native, { ...props, testID: 'target' }),
    },
  };
});

const head = (
  <View testID="head">
    <Text>Titre</Text>
  </View>
);

test('What grows is one native view, that keeps its children in it', async () => {
  await render(<ZoomTarget on>{head}</ZoomTarget>);

  const { children } = screen.getByTestId('target');
  expect(children).toHaveLength(1);
  expect(children[0]).toHaveProp('collapsable', false);
  expect(within(screen.getByTestId('target')).getByText('Titre')).toBeTruthy();
});

test('A card that is not the one opened gets nothing more', async () => {
  await render(<ZoomTarget on={false}>{head}</ZoomTarget>);

  expect(screen.queryByTestId('target')).toBeNull();
  expect(screen.root).toBe(screen.getByTestId('head'));
});
