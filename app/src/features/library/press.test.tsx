// What gives way under the finger among the cards and rows of the app, and what does not
// (motion-foundation design D3).
import { render, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

// Before the cards and rows: it replaces their native menu, which jest does not draw.
import { styleOf } from '@/testing/renderApp';

import { OptionRow } from '@/features/classification/OptionRow';
import { ItemImage } from '@/features/fiche/ItemImage';
import { anItem } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { CheckRow } from '@/features/shopping/CheckRow';
import { ResumeCard } from '@/features/today/ResumeCard';
import { holdPress } from '@/testing/press';
import { ChoiceRow } from '@/ui/ChoiceRow';

import { showEntries } from './__fixtures__/entries';
import { ItemRow } from './ItemRow';

beforeEach(() => jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(false));

afterEach(async () => {
  jest.useRealTimers();
  await tearDown();
});

type Host = ReturnType<typeof screen.getByRole>;

const transformOf = (element: Host) => styleOf(element).transform;

describe('What is pressed gives way under the finger', () => {
  test('A card and a row that open something give way', async () => {
    await showEntries({ items: [anItem({ title: 'Le pain au levain' })] }, (entry) => (
      <>
        <ResumeCard entry={entry} reducedMotion={false} />
        <ItemRow entry={entry} q="" />
      </>
    ));

    // From here only: the copy they come from is read on real timers.
    jest.useFakeTimers();
    // A card that swipes gives way with what holds it, and its shadow.
    const resume = screen.getByRole('button', { name: /^Reprendre la lecture/ });
    for (const [control, gives] of [
      [resume, 'swipe-row'],
      [screen.getByTestId('item-row'), 'item-row'],
    ] as const) {
      expect(transformOf(screen.getByTestId(gives))).toEqual([{ scale: 1 }]);
      await holdPress(control);
      expect(transformOf(screen.getByTestId(gives))).toEqual([{ scale: 0.97 }]);
    }
  });

  test('a card that swipes keeps its size with reduced motion', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    await showEntries({ items: [anItem({ title: 'Le pain au levain' })] }, (entry) => (
      <ResumeCard entry={entry} reducedMotion />
    ));

    jest.useFakeTimers();
    const resume = screen.getByRole('button', { name: /^Reprendre la lecture/ });
    await holdPress(resume);
    for (const host of [screen.getByTestId('swipe-row'), resume]) {
      expect(transformOf(host)).toBeUndefined();
    }
  });

  test('What is ticked does not move', async () => {
    jest.useFakeTimers();
    await render(
      <>
        <CheckRow checked={false} name="Farine" amount="500 g" first onPress={() => undefined} />
        <ChoiceRow label="Cuisine" selected={false} onPress={() => undefined} />
        <OptionRow label="Recette" onPress={() => undefined} />
      </>,
    );

    for (const row of [
      screen.getByTestId('check-row'),
      screen.getByRole('button', { name: 'Cuisine' }),
      screen.getByRole('button', { name: 'Recette' }),
    ]) {
      await holdPress(row);
      expect(transformOf(row)).toBeUndefined();
    }
  });
});

test('with reduced motion, the image of an item answers the finger by its opacity', async () => {
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
  const asset = {
    id: 'A1',
    mime_type: 'image/png',
    width: 800,
    height: 600,
    size_bytes: 5_000,
  } as const;
  await showEntries({ items: [anItem()] }, () => <ItemImage asset={asset} label="Photo" />);
  jest.useFakeTimers();
  const image = screen.getByRole('button', { name: "Agrandir l'image" });
  expect(styleOf(image).opacity).toBe(1);

  await holdPress(image);

  expect(styleOf(image).opacity).toBe(0.6);
  expect(transformOf(image)).toBeUndefined();
});
