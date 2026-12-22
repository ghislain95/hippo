// The press on the real engine of Reanimated: under its mock, `createAnimatedComponent` does nothing.
import { render, screen } from '@testing-library/react-native';
import { createRef } from 'react';
import type { ViewInstance } from 'react-native';

import { drawnStyle } from '@/testing/motion';
import { holdPress } from '@/testing/press';
import { Button } from '@/ui/Button';

import { Pressable } from './Pressable';

jest.unmock('react-native-reanimated');

beforeEach(() => jest.useFakeTimers());

afterEach(() => jest.useRealTimers());

test('a pressed control is drawn smaller, and its transition stays out of the view', async () => {
  await render(<Button label="Lire" onPress={() => undefined} />);
  await holdPress(screen.getByRole('button', { name: 'Lire' }));

  const style = drawnStyle(screen.getByRole('button', { name: 'Lire' }));
  expect(style.transform).toEqual([{ scale: 0.97 }]);
  expect(style).not.toHaveProperty('transitionProperty');
});

test('a row that moves up takes the ref of its new place', async () => {
  // As the lists do that give the focus of VoiceOver to the row after the one removed.
  const lines = [createRef<ViewInstance>(), createRef<ViewInstance>()];
  const list = (ids: string[]) => ids.map((id, index) => <Pressable key={id} ref={lines[index]} />);
  const view = await render(<>{list(['a', 'b'])}</>);
  const second = lines[1]?.current;
  expect(second).toBeTruthy();

  await view.rerender(<>{list(['b'])}</>);

  expect(lines[0]?.current).toBe(second);
  expect(lines[1]?.current).toBeNull();
});
