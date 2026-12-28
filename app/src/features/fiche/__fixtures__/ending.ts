// A fiche of as many sections as wanted, laid out as an iPhone does and scrolled to its end. Imported by
// tests only.
import { act, fireEvent, screen } from 'expo-router/testing-library';
import { AppState } from 'react-native';

import { anAnalysedItem, genericExample } from '@/features/fiche/__fixtures__/fiche';
import type { Item } from '@/features/offline/__fixtures__/builders';
import { writeAnswers } from '@/testing/fakeWrites';
import {
  layOutFiche,
  layOutSections,
  scrollFiche,
  settle,
  type AppOptions,
} from '@/testing/renderApp';

export const TITLE = 'Conférence Go';
/** 800 points show between the native bar and the home indicator. */
export const IPHONE = { height: 800 + 116 + 34, headerHeight: 116, tabBarHeight: 34 };
export const FIVE = ['Contexte', 'Installation', 'Réglages', 'Pièges', 'Suite'];
/** Too few sections for a reading bar. */
export const ONE = FIVE.slice(0, 1);

/** An item to read, whose fiche has these sections. */
export const aFiche = (headings: readonly string[] = FIVE, overrides: Partial<Item> = {}) =>
  anAnalysedItem(
    {
      ...genericExample(),
      sections: headings.map((heading) => ({ heading, body: `Le texte de ${heading}.` })),
      key_points: [],
    },
    { title: TITLE, read_status: 'to_read', read_progress: 0, ...overrides },
  );
export const inProgress = {
  read_status: 'in_progress',
  read_progress: 0.4,
  read_progress_at: '2026-12-01T08:00:00Z',
} as const;
export const read = {
  read_status: 'read',
  read_progress: 1,
  read_at: '2026-11-25T08:00:00Z',
} as const;

/** Every write is accepted. */
export const accepted: Pick<AppOptions, 'writes'> = {
  writes: (writes) => {
    writes.fallback = () => writeAnswers.ok({});
  },
};

/** The template from 200 points down, its sections 600 points apart: where its end is. */
export async function layOut(headings: readonly string[] = FIVE): Promise<number> {
  const templateBottom = 200 + headings.length * 600;
  await layOutFiche({ templateTop: 200, templateBottom, titleBottom: 120, ...IPHONE });
  await layOutSections(
    Object.fromEntries(headings.map((_, index) => [`section:${index}`, index * 600])),
    { contentHeight: templateBottom + 1_000 },
  );
  await layOutInk();
  return templateBottom;
}

/** Where the button in ink is in its bar, 370 points wide: « J'ai lu » open, « Bien rangé » by the ring. */
export const INK = {
  "J'ai lu": { x: 273, width: 97 },
  'Bien rangé': { x: 159, width: 151 },
} as const;

/** iOS lays out the button in ink of what floats there, if it has one: « J'ai lu » is still round. */
export async function layOutInk(height = 52): Promise<void> {
  for (const [name, { x, width }] of Object.entries(INK)) {
    const [button] = screen.queryAllByRole('button', { name });
    const room = screen.queryByTestId('finish-ink-room', { includeHiddenElements: true });
    if (button === undefined || (name === "J'ai lu" && room === null)) {
      continue;
    }
    const round = name === "J'ai lu" ? { x: x + width - height, width: height } : { x, width };
    await fireEvent(button, 'layout', { nativeEvent: { layout: { y: 0, height, ...round } } });
    if (name === "J'ai lu") {
      await fireEvent(room!, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width, height } } });
    }
  }
}

/** Tells the height of what floats at the bottom, as iOS does. */
export const layOutBar = (testID: string, height: number) =>
  fireEvent(screen.getByTestId(testID), 'layout', {
    nativeEvent: { layout: { x: 16, y: 700, width: 370, height } },
  });

/** Scrolls this far from the top, as a finger does. */
export const scrollTo = (distance: number) => scrollFiche(distance - IPHONE.headerHeight, IPHONE);

/** The app goes to the background: the listeners still subscribed, as iOS would call them. */
export async function goToBackground(): Promise<void> {
  const listen = jest.mocked(AppState.addEventListener);
  const live = listen.mock.calls.filter(
    ([event], index) =>
      event === 'change' &&
      jest.mocked(listen.mock.results[index]?.value.remove).mock.calls.length === 0,
  );
  await act(async () => {
    for (const [, listener] of live) {
      listener('background');
    }
  });
  await settle();
}
