// What a card asks of its link (cards-that-open design D2), on real routes. The zoom itself is iOS's.
import { Link, useLocalSearchParams } from 'expo-router';
import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { AccessibilityInfo, Platform } from 'react-native';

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

afterEach(() => jest.restoreAllMocks());

test.each([
  ['a screen that grows is told so', '18.0', false, { from: 'review', opened: 'zoom' }],
  ['with reduced motion, it opens by a push', '27.2', true, { from: 'review' }],
  // expo-router asks for the zoom whatever the version, and takes the gesture from the edge away.
  ['before iOS 18, which has no zoom, it opens by a push', '17.7.2', false, { from: 'review' }],
])('%s, once what comes before is done', async (_what, version, reduced, told) => {
  jest.spyOn(Platform, 'Version', 'get').mockReturnValue(version);
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(reduced);
  await renderRouter({ index: Card, list: Next });

  await fireEvent.press(screen.getByText('Ouvrir'));

  expect(screen).toHavePathname('/list');
  expect(happened.slice(0, 2)).toEqual(['ready', told]);
});
