// The place of « Pas à pas » in its fiche (fiche-step-by-step design D4). What the user sees of it is in
// `stepByStep.test.tsx`.
import { act, renderHook } from '@testing-library/react-native';

import { useStepMode } from './useStepMode';

test('a page left is forgotten with the text it comes from, even if that text comes back', async () => {
  const { result, rerender } = await renderHook(({ text }: { text: string }) => useStepMode(text), {
    initialProps: { text: 'Un. Deux.' },
  });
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
  const { result, rerender } = await renderHook(({ text }: { text: string }) => useStepMode(text), {
    initialProps: { text: 'Un. Deux.' },
  });
  await act(async () => result.current.open());
  await act(async () => result.current.mode.onPage(2));

  await rerender({ text: 'Trois. Quatre.' });
  await act(async () => result.current.mode.onClose(2));

  expect(result.current.mode).toMatchObject({ visible: false, at: 2 });
});
