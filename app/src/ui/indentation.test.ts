import { act, renderHook } from '@testing-library/react-native';
import { Dimensions } from 'react-native';

import { useIndentation } from './indentation';
import tokens from './theme/tokens.json';

const { sm, lg, xl } = tokens.spacing;
const window = Dimensions.get('window');

afterEach(() => act(async () => Dimensions.set({ window })));

/** Where a row at `depth` starts, with the text at `fontScale`. */
async function startAt(depth: number, fontScale: number): Promise<number> {
  await act(async () => Dimensions.set({ window: { ...window, fontScale } }));
  const { result } = await renderHook(() => useIndentation(depth));
  return result.current;
}

describe.each([
  ['a standard text size', 1, xl],
  ['the largest standard text size', 1.353, xl],
  ['the first accessibility text size', 1.786, sm],
  ['the largest accessibility text size', 3.571, sm],
])('at %s', (_name, fontScale, step) => {
  test.each([
    [0, 0],
    [1, 1],
    [4, 4],
    [5, 4],
    [12, 4],
  ])('a row at depth %i is set in by %i steps', async (depth, steps) => {
    expect(await startAt(depth, fontScale)).toBe(lg + steps * step);
  });
});
