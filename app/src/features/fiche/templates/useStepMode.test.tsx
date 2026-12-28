// The place of « Pas à pas » in its fiche (fiche-step-by-step design D4, fiche-passages D9). What the user
// sees of it is in `stepByStep.test.tsx`.
import { act, renderHook } from '@testing-library/react-native';

import type { StepPage } from './StepMode';
import { useStepMode } from './useStepMode';

/** Pages by their keys, the first one before the steps. */
const pagesOf = (keys: string): StepPage[] =>
  [...keys].map((key, reached) => ({ key, title: '', reached, draw: () => null }));

type Props = { text: string; keys?: string };
const modeOf = (initialProps: Props) =>
  renderHook(({ text, keys = 'abc' }: Props) => useStepMode(text, pagesOf(keys)), { initialProps });

test('a page left is forgotten with the text it comes from, even if that text comes back', async () => {
  const { result, rerender } = await modeOf({ text: 'Un. Deux.' });
  await act(async () => result.current.open());
  await act(async () => result.current.mode.onPage(2));
  await act(async () => result.current.mode.onClose(2));
  expect(result.current.mode).toMatchObject({ visible: false, at: 2 });

  await rerender({ text: 'Trois.' });
  expect(result.current.mode.at).toBe(0);
  await rerender({ text: 'Un. Deux.' });

  expect(result.current.mode.at).toBe(0);
});

test('the page closed is the one shown, even when an analysis came while it was open', async () => {
  const { result, rerender } = await modeOf({ text: 'Un. Deux.' });
  await act(async () => result.current.open());
  await act(async () => result.current.mode.onPage(2));

  await rerender({ text: 'Trois. Quatre.' });
  await act(async () => result.current.mode.onClose(2));

  expect(result.current.mode).toMatchObject({ visible: false, at: 2 });
});

test.each([
  ['one removed above it', ['acd'], 1],
  ['one added above it', ['axbcd'], 3],
  ['itself removed: the next one', ['abd'], 2],
  ['itself removed, then the next one added', ['abcxd', 'abxd'], 2],
  ['itself and all after it removed: the last one', ['ab'], 1],
  ['itself removed, then put back', ['abd', 'abcd'], 2],
])('the page left is kept by what it is, with %s', async (_name, changes, at) => {
  const { result, rerender } = await modeOf({ text: 'Un.', keys: 'abcd' });
  await act(async () => result.current.mode.onClose(2));

  for (const keys of changes) {
    await rerender({ text: 'Un.', keys });
  }

  expect(result.current.mode.at).toBe(at);
  expect(result.current.label).toBe(`Reprendre à l'étape ${at}`);
});

test('without a page, it reads « Pas à pas »', async () => {
  const { result, rerender } = await modeOf({ text: 'Un.' });
  await act(async () => result.current.mode.onClose(2));

  await rerender({ text: 'Un.', keys: '' });

  expect(result.current.label).toBe('Pas à pas');
});
