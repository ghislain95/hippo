// What the clock and the circles say across the app (app-shell, signs-and-gestures design D10). On the
// app's real routes and a real copy; every title is fictitious.
import { screen, within } from 'expo-router/testing-library';

import { aFiche, layOut, scrollTo } from '@/features/fiche/__fixtures__/ending';
import { openFiche } from '@/features/fiche/__fixtures__/fiche';
import { setFontScale } from '@/features/library/__fixtures__/entries';
import { anItem } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { at, copyWithBlock, itemCard, MONDAY } from '@/features/review/__fixtures__/review';
import { unanswered } from '@/features/today/__fixtures__/reading';
import { writeAnswers } from '@/testing/fakeWrites';
import { openReview } from '@/testing/openReview';
import {
  ficheMenu,
  goBack,
  inLibraryList,
  inTab,
  openList,
  press,
  pressTab,
  renderApp,
  settle,
  type Host,
} from '@/testing/renderApp';
import { aReview } from '@/testing/review';
import { releaseSwipe, startSwipe } from '@/testing/swipe';
import { symbolsOf } from '@/ui/__fixtures__/state';

const HALF = 'circle.lefthalf.filled';
const hidden = { includeHiddenElements: true };

const toResume = () =>
  aFiche(undefined, {
    title: 'Les marées',
    read_status: 'in_progress',
    read_progress: 0.45,
    read_progress_at: '2026-12-02T20:00:00Z',
  });
const resumeCard = () => inTab('today').getByRole('button', { name: /^Reprendre la lecture/ });
const shortcut = (name: string) =>
  inTab('library').getByRole('button', { name: new RegExp(`^${name}, `) });
const isClock = (name: string) => name.startsWith('clock');
/** The symbols beside this word, in the smallest view that has one. */
function symbolsBeside(root: Host, word: string): string[] {
  let view: Host | null = within(root).getByText(word, hidden);
  while (view !== null && symbolsOf(view).length === 0) {
    view = view.parent;
  }
  return view === null ? [] : symbolsOf(view);
}

beforeEach(() => setFontScale(1));

afterEach(async () => {
  await setFontScale();
  jest.restoreAllMocks();
  await tearDown();
});

describe('A clock says what waits, a half-filled circle what is being read', () => {
  test('What is being read has the half-filled circle', async () => {
    await renderApp({ content: { items: [toResume()] }, ...unanswered });

    expect(symbolsBeside(resumeCard(), 'Reprendre la lecture')).toEqual([HALF]);
    expect(symbolsOf(resumeCard()).filter(isClock)).toEqual([]);

    await pressTab('library');
    expect(symbolsOf(shortcut('En cours'))).toEqual([HALF]);
  });

  test('The clock stays on what waits', async () => {
    const analysed = anItem({ title: 'Helm', analyzed_at: at('02:00') });
    const waiting = anItem({ title: 'Tarte tatin', status: 'extracted' });
    await renderApp({
      now: MONDAY,
      content: copyWithBlock({ items: [analysed, waiting] }),
      writes: (writes) => writes.answer(writeAnswers.ok(aReview({ items: [analysed] }))),
    });

    await pressTab('library');
    await openList({ kind: 'all' });
    const row = inLibraryList().getByRole('button', { name: /^Tarte tatin, / });
    expect(symbolsBeside(row, 'En attente')).toEqual(['clock']);

    await pressTab('today');
    await openReview();
    expect(itemCard()).toBeOnTheScreen();
    const later = inTab('today').getByRole('button', { name: 'Plus tard' });
    expect(symbolsOf(later)).toEqual(['clock']);
  });

  test('Ne plus reprendre has no clock', async () => {
    await renderApp({ content: { items: [toResume()] }, ...unanswered });

    await press(resumeCard());
    // The menu is native: jest draws its icon as the `testID` of its line.
    expect(ficheMenu().getByRole('button', { name: 'Ne plus reprendre' }).props.testID).toBe(
      'symbol:xmark.circle',
    );
    await goBack();
    await settle();

    await startSwipe(resumeCard(), 'right', 0.4);
    const side = screen.getByTestId('swipe-background', hidden);
    expect(symbolsBeside(side, 'Ne plus reprendre')).toEqual(['xmark.circle']);
    await releaseSwipe();
  });

  test('Garder à lire has the book of À lire', async () => {
    await openFiche([aFiche()], unanswered);
    await scrollTo(await layOut());
    const keep = () =>
      within(screen.getByTestId('next-block')).getByRole('button', { name: 'Garder à lire' });
    expect(symbolsOf(keep())).toEqual(['book']);

    await press(keep());
    await settle();
    expect(symbolsOf(keep())).toEqual(['book.fill']);

    await press(keep());
    await settle();
    expect(symbolsOf(keep())).toEqual(['book']);

    // Back to the list it was opened from, then to the shelves.
    await goBack();
    await goBack();
    expect(symbolsOf(shortcut('À lire'))).toEqual(['book']);
  });
});
