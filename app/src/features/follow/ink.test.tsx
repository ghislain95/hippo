// The threads of « Nouvelles suivies » are inked as the page opens (follow-screens, news-screens design
// D1), on the real engine of Reanimated and the app's real routes; every title is fictitious.
import { drawnStyle, resetReducedMotion } from '@/testing/motion';
import '@/ui/art/StoryThread';

// After what is above, which has the real engine by then: `renderApp` loads a library that puts the
// mock back for what is loaded after it.
import { act } from 'expo-router/testing-library';
import { router } from 'expo-router';
import { showEdition, top } from '@/features/edition/__fixtures__/edition';
import { aFollow, aFollowStep } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { goBack, press, settle } from '@/testing/renderApp';

jest.unmock('react-native-reanimated');

beforeEach(resetReducedMotion);

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

const hidden = { includeHiddenElements: true };
/** How far each thread is drawn, from 0 to 1. */
const drawn = () =>
  top()
    .getAllByTestId('story-thread-frame', hidden)
    .map((frame) => {
      const [step] = drawnStyle(frame).transform as unknown as [{ translateX: string }];
      return 1 + parseFloat(step.translateX) / 100;
    });

describe('Each story shows its mornings on a thread of ink', () => {
  test('The ink is drawn once', async () => {
    const thread = [aFollowStep('2026-12-17'), aFollowStep('2026-12-16')];
    await showEdition([], {
      now: '2026-12-17T07:00:00+01:00',
      follows: [aFollow({ title: 'Lorme', thread }), aFollow({ title: 'Corval', thread })],
    });

    await act(async () => router.navigate('/follows'));
    expect(drawn()).toEqual([0, 0]);
    await settle(1_000);
    expect(drawn()).toEqual([1, 1]);

    await press(top().getAllByTestId('follow-row')[0]!);
    await settle();
    await goBack();
    expect(drawn()).toEqual([1, 1]);
  });
});
