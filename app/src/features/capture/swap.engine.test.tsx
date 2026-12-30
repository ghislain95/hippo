// What the Capture sheet and « À envoyer » show while they change, with the real engine
// (fluid-changes design D1, D3).
import { act, render, screen } from '@testing-library/react-native';
import { TextInput, View } from 'react-native';

import type { CaptureToSend } from '@/features/offline/captures';
import { drawnStyle, resetReducedMotion } from '@/testing/motion';
import type { FakeView } from '@/testing/press';
import { movements } from '@/ui/motion/movements';

import type { CaptureForm } from './captureForm';
import { FormSwap } from './FormSwap';
import { ToSendBlock } from './ToSendBlock';

jest.unmock('react-native-reanimated');

const mockCaptures = jest.fn<{ value: CaptureToSend[] | undefined }, []>();
jest.mock('@/features/offline/useCaptures', () => ({
  useCapturesToSend: () => mockCaptures(),
  useCaptureActions: () => ({ removeCapture: jest.fn() }),
}));

const HEIGHT = 200;
const hidden = { includeHiddenElements: true };

beforeEach(() => {
  jest.useFakeTimers();
  resetReducedMotion();
  jest
    .spyOn((View as unknown as { prototype: FakeView }).prototype, 'getBoundingClientRect')
    .mockReturnValue({ x: 0, y: 0, width: 300, height: HEIGHT } as never);
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const pass = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
/** Until it is over, and the image after, which React then draws. */
const over = async (ms: number) => {
  await pass(ms);
  await pass(50);
};
const heights = (name: string) =>
  screen
    .queryAllByTestId(name, hidden)
    .map((view) => (drawnStyle(view) as { height?: number | string }).height);

describe('another form takes the place of the one before', () => {
  const sheet = (kind: CaptureForm['kind']) => (
    <FormSwap kind={kind} gap={12}>
      <TextInput accessibilityLabel={kind} />
    </FormSwap>
  );
  const fields = () =>
    screen.getAllByLabelText(/./, hidden).map((field) => String(field.props.accessibilityLabel));

  test('the form of the opening is simply there', async () => {
    await render(sheet('link'));
    expect(heights('capture-form')).toEqual(['auto']);
  });

  test('it comes above the one that folds, which VoiceOver no longer reads', async () => {
    const { rerender } = await render(sheet('link'));
    await rerender(sheet('note'));
    await pass(80);

    expect(fields()).toEqual(['note', 'link']);
    expect(heights('capture-form')).toEqual([expect.any(Number), expect.any(Number)]);
    expect(screen.getByLabelText('note')).toBeOnTheScreen();
    expect(screen.queryByLabelText('link')).toBeNull();

    await over(movements.unfold.duration);
    expect(fields()).toEqual(['note']);
    expect(heights('capture-form')).toEqual(['auto']);
  });

  test('one shown again while it folds is drawn anew: its field takes the keyboard', async () => {
    const { rerender } = await render(sheet('link'));
    const before = screen.getByLabelText('link');
    await rerender(sheet('note'));
    await pass(80);
    await rerender(sheet('link'));

    expect(screen.getByLabelText('link')).not.toBe(before);
    expect(fields()).toEqual(['link', 'note', 'link']);
    await over(movements.unfold.duration);
    expect(fields()).toEqual(['link']);
  });
});

describe('« À envoyer »', () => {
  const link = (name: string): CaptureToSend =>
    ({
      clientId: name,
      kind: 'link',
      url: `https://${name}.example.com`,
      capturedMs: 0,
      isPrivate: false,
      state: { kind: 'waiting' },
    }) as CaptureToSend;
  test('what waits when the queue is first read is simply there', async () => {
    mockCaptures.mockReturnValue({ value: undefined });
    const { rerender } = await render(<ToSendBlock />);
    mockCaptures.mockReturnValue({ value: [link('a')] });
    await rerender(<ToSendBlock />);
    expect(heights('to-send-fold')).toEqual(['auto']);
  });

  test('a capture sent folds, unread and no longer counted at once; the last one takes the block', async () => {
    mockCaptures.mockReturnValue({ value: [link('a'), link('b')] });
    const { rerender } = await render(<ToSendBlock />);
    mockCaptures.mockReturnValue({ value: [link('b')] });
    await rerender(<ToSendBlock />);
    await pass(80);

    expect(screen.getByText('À envoyer · 1')).toBeOnTheScreen();
    expect(screen.queryByText('a.example.com')).toBeNull();
    expect(screen.getByText('a.example.com', hidden)).toBeTruthy();
    await over(movements.fold.duration);
    expect(screen.queryByText('a.example.com', hidden)).toBeNull();

    mockCaptures.mockReturnValue({ value: [] });
    await rerender(<ToSendBlock />);
    await pass(80);
    expect(screen.queryByText(/À envoyer/)).toBeNull();
    expect(heights('to-send-fold')).toEqual([expect.any(Number)]);
    await over(movements.fold.duration);
    expect(heights('to-send-fold')).toEqual([]);
  });
});
