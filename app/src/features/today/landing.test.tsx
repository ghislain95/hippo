// What moves by itself on Aujourd'hui once a fiche is back in its card (cards-that-open design D5): what did
// before, the scene (living-today), and nothing else. The card that settles: `ui/motion/Landing.test.tsx`.
import '@/ui/motion/Landing';
// Right after: it puts the mock of Reanimated back for what is loaded after it.
import { ALL, aroundEachTest, moving, showAt, today } from './scene/__fixtures__/scene';

import { anAnalysedItem, genericExample } from '@/features/fiche/__fixtures__/fiche';
import { endOpening, endReturn, press, settle, startReturn } from '@/testing/renderApp';
import { resetTransition, runBack } from '@/testing/transition';

jest.unmock('react-native-reanimated');
jest.mock('@/ui/motion/useTransitionValues', () => ({
  useTransitionValues: () =>
    jest.requireActual<typeof import('@/testing/transition')>('@/testing/transition').transition,
}));

aroundEachTest();
beforeEach(resetTransition);

test('Nothing more moves by itself', async () => {
  const item = anAnalysedItem(genericExample(), {
    title: 'Les marées',
    read_status: 'in_progress',
    read_progress: 0.2,
    read_progress_at: '2026-12-06T20:00:00Z',
  });
  await showAt('09:00', { content: { items: [item] } });
  const resumeCard = () => today().getByRole('button', { name: /^Reprendre la lecture, / });
  const label = String(resumeCard().props.accessibilityLabel);
  expect(moving()).toEqual(ALL);

  await press(resumeCard());
  await settle();
  await endOpening();
  expect(moving()).toEqual([]);
  await startReturn();
  await runBack();
  // The scene, under a fiche that is not closed yet for the app, still rests.
  expect(moving()).toEqual(['landing-card', 'landing-ring']);
  await endReturn();
  expect(moving()).toEqual([...ALL, 'landing-card', 'landing-ring']);

  await settle(1_000);
  expect(resumeCard().props.accessibilityLabel).toBe(label);
  for (let second = 0; second < 5; second += 1) {
    expect(moving()).toEqual(ALL);
    await settle(1_000);
  }
});
