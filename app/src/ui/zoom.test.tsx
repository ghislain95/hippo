// What a card asks of its link (cards-that-open design D2), on real routes. The zoom itself is iOS's.
import { Link, Stack, useLocalSearchParams } from 'expo-router';
import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Platform, Pressable } from 'react-native';
import { act } from '@testing-library/react-native';

import { closesInto, GrowingLink, grownScreens, resetZoom } from '@/testing/fakeZoom';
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

let aim: (aims: boolean) => void;
function Line() {
  const [aims, setAims] = useState(true);
  useEffect(() => {
    aim = setAims;
  }, []);
  return (
    <GrowingLink href={{ pathname: '/list' }} aims={aims}>
      <Pressable accessibilityLabel="La ligne" />
    </GrowingLink>
  );
}

beforeEach(() => {
  resetReducedMotion();
  resetZoom();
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

test('a screen goes back into a line only while it aims at it', async () => {
  await renderRouter({ _layout: () => <Stack />, index: Line, list: Next });
  await fireEvent.press(screen.getByLabelText('La ligne'));
  expect(grownScreens()).toEqual(['/list']);
  expect(closesInto()).toBe('La ligne');

  // The screen shows something else by now.
  await act(async () => aim(false));
  expect(closesInto()).toBeNull();

  await act(async () => aim(true));
  expect(closesInto()).toBe('La ligne');
});
