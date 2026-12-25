// What a card asks of its link (cards-that-open design D2), on real routes. The zoom itself is iOS's.
import { Link, useLocalSearchParams } from 'expo-router';
import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { AccessibilityInfo } from 'react-native';

import { resetReducedMotion } from '@/testing/motion';

import { useZoom } from './zoom';

const happened: unknown[] = [];

function Card() {
  const { href, onPress } = useZoom({
    href: { pathname: '/list', params: { from: 'review' } },
    ready: () => happened.push('ready'),
  });
  return (
    <Link href={href} onPress={onPress}>
      Ouvrir
    </Link>
  );
}

function Next() {
  happened.push({ ...useLocalSearchParams() });
  return null;
}

beforeEach(() => {
  resetReducedMotion();
  happened.length = 0;
});

test.each([
  ['a screen that grows is told so', false, { from: 'review', opened: 'zoom' }],
  ['with reduced motion, it opens by a push', true, { from: 'review' }],
])('%s, once what comes before is done', async (_what, reduced, told) => {
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(reduced);
  await renderRouter({ index: Card, list: Next });

  await fireEvent.press(screen.getByText('Ouvrir'));

  expect(screen).toHavePathname('/list');
  expect(happened.slice(0, 2)).toEqual(['ready', told]);
});
