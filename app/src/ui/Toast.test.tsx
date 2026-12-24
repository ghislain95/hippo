// The message of an action (edition-gestures, edition-redesign design D10): one at a time, above the
// tab bar, 5 s or 10 s with VoiceOver, announced, with « Annuler » when it can be undone.
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useEffect } from 'react';
import { AccessibilityInfo } from 'react-native';

import { ToastProvider, useToast, type Toast } from './Toast';

/** Shows `toasts`, one after another, as actions would. */
function Show({ toasts }: { toasts: Toast[] }) {
  const show = useToast();
  useEffect(() => toasts.forEach(show), [show, toasts]);
  return null;
}

async function showToasts(...toasts: Toast[]): Promise<void> {
  await render(
    <ToastProvider>
      <Show toasts={toasts} />
    </ToastProvider>,
  );
  // It rises into place in 180 ms.
  await act(async () => jest.advanceTimersByTimeAsync(200));
}

const advance = (ms: number) => act(async () => jest.advanceTimersByTimeAsync(ms));

beforeEach(() => {
  jest.useFakeTimers();
  jest.mocked(AccessibilityInfo.isScreenReaderEnabled).mockResolvedValue(false);
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(false);
  jest.mocked(AccessibilityInfo.announceForAccessibility).mockClear();
});

afterEach(() => {
  jest.useRealTimers();
});

test('a message is shown and announced, then goes after 5 seconds', async () => {
  await showToasts({ text: 'Lue.', undo: () => undefined });

  expect(screen.getByText('Lue.')).toBeVisible();
  expect(screen.getByRole('button', { name: 'Annuler' })).toBeVisible();
  expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith('Lue.');
  await advance(4_700);
  expect(screen.getByText('Lue.')).toBeVisible();
  await advance(200);
  expect(screen.queryByText('Lue.')).toBeNull();
});

test('with VoiceOver it stays 10 seconds', async () => {
  jest.mocked(AccessibilityInfo.isScreenReaderEnabled).mockResolvedValue(true);
  await showToasts({ text: 'Écartée.', undo: () => undefined });

  await advance(9_700);
  expect(screen.getByText('Écartée.')).toBeVisible();
  await advance(200);
  expect(screen.queryByText('Écartée.')).toBeNull();
});

test('the newest replaces the former, whose « Annuler » is lost', async () => {
  const undone: string[] = [];
  await showToasts(
    { text: 'Lue.', undo: () => undone.push('Lue.') },
    { text: 'Suivie.', undo: () => undone.push('Suivie.') },
  );

  expect(screen.queryByText('Lue.')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Annuler' }));

  expect(undone).toEqual(['Suivie.']);
  expect(screen.queryByText('Suivie.')).toBeNull();
});

test('a touch closes the message that asks for it, and no other', async () => {
  await showToasts({ text: 'Lue.', undo: () => undefined });
  await fireEvent(screen.getByText('Lue.'), 'touchEnd');
  expect(screen.getByText('Lue.')).toBeVisible();

  await showToasts({ text: 'Refusée.', closesOnTouch: true });
  await fireEvent(screen.getByText('Refusée.'), 'touchEnd');
  expect(screen.queryByText('Refusée.')).toBeNull();
});

test('a reason has no « Annuler »', async () => {
  await showToasts({ text: 'Déjà dans ta bibliothèque.' });

  expect(screen.getByText('Déjà dans ta bibliothèque.')).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Annuler' })).toBeNull();
});

test('« Annuler » may wait: shown at once, it answers later', async () => {
  const undone: string[] = [];
  await showToasts({ text: 'Épinglé.', undo: () => undone.push('Épinglé.'), undoAfter: 400 });
  const undo = () => screen.getByRole('button', { name: 'Annuler' });
  expect(undo()).toBeVisible();
  // The message takes the touch, not what is behind it.
  expect(undo().props.pointerEvents).toBe('none');
  await fireEvent.press(undo());
  expect(undone).toEqual([]);
  expect(screen.getByText('Épinglé.')).toBeVisible();

  await advance(210);
  await fireEvent.press(undo());
  expect(undone).toEqual(['Épinglé.']);
  expect(screen.queryByText('Épinglé.')).toBeNull();
});

test('a message that waits holds nothing of the next one', async () => {
  const undone: string[] = [];
  await showToasts(
    { text: 'Épinglé.', undo: () => undone.push('Épinglé.'), undoAfter: 400 },
    { text: 'Lu.', undo: () => undone.push('Lu.') },
  );

  await fireEvent.press(screen.getByRole('button', { name: 'Annuler' }));
  expect(undone).toEqual(['Lu.']);
});
