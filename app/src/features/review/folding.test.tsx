// What leaves the list of the review, with the real engine of Reanimated (fluid-changes design D1, D2, D4).
import { act, render, screen } from '@testing-library/react-native';
import { Text, View } from 'react-native';

import type { ReviewEntry } from '@/features/offline/queries';
import type { FakeView } from '@/testing/press';
import { drawnStyle, resetReducedMotion } from '@/testing/motion';
import { movements } from '@/ui/motion/movements';

import { ProposalCard } from './ProposalCard';
import { ReviewList } from './ReviewList';

jest.unmock('react-native-reanimated');
// A row has its own tests; here, only its room counts.
jest.mock('./ReviewItemRow', () => ({
  ReviewItemRow: ({ entry }: { entry: ReviewEntry }) => <MockText>{entry.summary.title}</MockText>,
}));
jest.mock('./useProposalItems', () => ({ useProposalItems: () => [] }));
const MockText = Text;

const hidden = { includeHiddenElements: true };

beforeEach(() => {
  jest.useFakeTimers();
  resetReducedMotion();
  jest
    .spyOn((View as unknown as { prototype: FakeView }).prototype, 'getBoundingClientRect')
    .mockReturnValue({ x: 0, y: 0, width: 300, height: 90 } as never);
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const pass = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
const nothing = () => undefined;

describe('The list of the review', () => {
  const list = (titles: string[], pending = false) => (
    <ReviewList
      subtitle={null}
      nothing={null}
      proposals={[]}
      renderProposal={() => <View />}
      // Only what the list reads of an entry.
      entries={titles.map((title) => ({ summary: { id: title, title } }) as ReviewEntry)}
      pending={pending}
      finished={false}
      onShowCards={nothing}
      onFinish={nothing}
    />
  );
  const drawn = () => screen.queryAllByText(/^Note/, hidden).map(({ props }) => props.children);
  const heights = () =>
    screen
      .getAllByTestId('review-fold', hidden)
      .map((row) => (drawnStyle(row) as { height?: number | string }).height);

  test('an item that leaves the review folds in its place, unread at once', async () => {
    const { rerender } = await render(list(['Note 1', 'Note 2', 'Note 3']));
    await rerender(list(['Note 1', 'Note 3']));

    expect(screen.queryByText('Note 2')).toBeNull();
    await pass(80);
    expect(drawn()).toEqual(['Note 1', 'Note 2', 'Note 3']);
    expect(heights()).toEqual(['auto', expect.any(Number), 'auto']);
    await pass(movements.fold.duration + 50);
    expect(drawn()).toEqual(['Note 1', 'Note 3']);
  });
});

describe('A proposal just accepted', () => {
  const proposal = (accepted: boolean, place?: string) => (
    <ProposalCard
      proposal={{
        ref: { kind: 'category', id: 7, name: 'Kubernetes' },
        count: 3,
        line: '3 éléments',
        reason: null,
      }}
      treatment={accepted ? { kind: 'accepted' } : undefined}
      disabled={false}
      onAccept={nothing}
      onRename={nothing}
      onMerge={nothing}
      place={place}
    />
  );
  const gestures = () => screen.queryByTestId('proposal-gestures', hidden);

  test('in the list, its buttons are deaf at once, then fold', async () => {
    const { rerender } = await render(proposal(false));
    await rerender(proposal(true));

    expect(screen.getByText('✓ Acceptée')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Accepter Kubernetes' })).toBeNull();
    expect(gestures()).not.toBeNull();
    await pass(movements.fold.duration + 100);
    expect(gestures()).toBeNull();
  });

  test('on a card, which the deck measures, they are gone at once', async () => {
    const { rerender } = await render(proposal(false, '1 sur 3'));
    await rerender(proposal(true, '1 sur 3'));

    expect(gestures()).toBeNull();
  });
});
