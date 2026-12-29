// What a scroll draws again (RG-41, RG-75, fiche-redesign design D7): the reading bar, the
// percentage of the header, the title of the native bar; never a part of the fiche. And the whole
// of a very long fiche, drawn at its opening.
import { fireEvent, screen } from 'expo-router/testing-library';

import { anAnalysedItem, genericExample, openFiche } from '@/features/fiche/__fixtures__/fiche';
import { setFontScale } from '@/features/library/__fixtures__/entries';
import type { Item } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { writeAnswers } from '@/testing/fakeWrites';
import {
  ficheProgress,
  layOutFiche,
  moveKeyboard,
  press,
  pressAlertButton,
  screenText,
  scrollFiche,
  settle,
  topTitle,
  within,
} from '@/testing/renderApp';

/** Each drawing of a part of the fiche: a section of its template, its annotations, its header. */
const mockDrawn = jest.fn<void, [string]>();
/** The same of a passage. */
const mockTexts = jest.fn<void, [string]>();

jest.mock('./templates/FicheSection', () => {
  const actual = jest.requireActual<typeof import('./templates/FicheSection')>(
    './templates/FicheSection',
  );
  return {
    FicheSection: (props: Parameters<typeof actual.FicheSection>[0]) => {
      mockDrawn(props.section.heading);
      return <actual.FicheSection {...props} />;
    },
  };
});

jest.mock('./templates/FicheText', () => {
  const actual =
    jest.requireActual<typeof import('./templates/FicheText')>('./templates/FicheText');
  return {
    FicheText: (props: Parameters<typeof actual.FicheText>[0]) => {
      mockTexts(props.text);
      return <actual.FicheText {...props} />;
    },
  };
});

jest.mock('./Annotations', () => {
  const actual = jest.requireActual<typeof import('./Annotations')>('./Annotations');
  return {
    Annotations: (props: Parameters<typeof actual.Annotations>[0]) => {
      mockDrawn('annotations');
      return <actual.Annotations {...props} />;
    },
  };
});

afterEach(async () => {
  mockDrawn.mockClear();
  mockTexts.mockClear();
  await setFontScale();
  await tearDown();
});

const sections = (count: number, length = 40) =>
  Array.from({ length: count }, (_, index) => ({
    heading: `Partie ${index + 1}`,
    body: `Texte ${index + 1} `.padEnd(length, 'mot '),
  }));

const reading = (fiche: unknown, overrides: Partial<Item> = {}) =>
  anAnalysedItem(fiche, {
    title: 'Conférence Go',
    read_status: 'in_progress',
    read_progress: 0.01,
    read_progress_at: '2026-12-01T08:00:00Z',
    ...overrides,
  });

const accepted = {
  writes: (writes: { fallback: unknown }) => {
    writes.fallback = () => writeAnswers.ok({});
  },
};

describe('A scroll does not redraw the fiche', () => {
  test.each([
    ['in progress', {}, []],
    // Its place is kept on the way: the item changes, its fiche does not.
    [
      'to read, from its top',
      { read_status: 'to_read', read_progress: 0, read_progress_at: null } as const,
      ['annotations'],
    ],
  ])('Scrolling redraws no section: %s', async (_status, overrides, drawn) => {
    // Where the reading bar has the title of the section.
    await setFontScale(1);
    const item = reading({ ...genericExample(), sections: sections(15) }, overrides);
    // What is recorded stays in the queue: the server of the tests does not hold it.
    await openFiche([item], {
      writes: (writes) => {
        writes.networkOff = true;
      },
    });
    await layOutFiche({ templateBottom: 3_000, titleBottom: 120 });
    await settle();
    expect(mockDrawn).toHaveBeenCalledWith('Partie 15');
    mockDrawn.mockClear();

    // Of 800 points, the reading bar covers its 52, 16 from the bottom of the screen.
    const visible = 800 - 52 - 16;
    const step = (index: number) =>
      scrollFiche((index / 60) * (3_000 - visible), { drag: index === 1 });
    // The first steps take the offer « Reprendre » away and pass the title: neither draws a part.
    for (let index = 1; index <= 54; index += 1) {
      await step(index);
    }
    expect(ficheProgress()).toBe(90);
    expect(topTitle('library')).toBe('Conférence Go');
    expect(within(screen.getByTestId('fiche-header')).getByLabelText(/lu à 90 %/)).toBeVisible();
    expect(screen.getByRole('button', { name: /^Sommaire, .* lu à 90 %$/ })).toBeVisible();
    expect(mockDrawn.mock.calls.flat()).toEqual(drawn);

    // Read at 95 %: « Lu ✓ » comes, the sections stay as they are drawn.
    for (let index = 55; index <= 60; index += 1) {
      await step(index);
    }
    expect(ficheProgress()).toBe(100);
    expect(screen.getByLabelText('Lu')).toBeVisible();
    expect(mockDrawn).not.toHaveBeenCalledWith(expect.stringMatching(/^Partie/));
  });

  test('Changing the title redraws no part of the fiche while one writes', async () => {
    await setFontScale(1);
    await openFiche([reading({ ...genericExample(), sections: sections(15) })], {
      writes: (writes) => {
        writes.networkOff = true;
      },
    });
    await settle();
    expect(mockDrawn).toHaveBeenCalledWith('Partie 15');
    mockDrawn.mockClear();

    await press(within(screen.getByTestId('fiche-header')).getByText('Conférence Go'));
    await press(screen.getByRole('button', { name: 'Modifier' }));
    await fireEvent.changeText(screen.getByLabelText('Titre'), 'Une conférence');
    await moveKeyboard(336);
    await press(screen.getByRole('button', { name: 'Annuler' }));
    await pressAlertButton('Abandonner');
    await settle();
    await settle();

    expect(screen.queryByTestId('passage-layer')).toBeNull();
    expect(mockDrawn).not.toHaveBeenCalled();
  });

  test('A long fiche stays still: lifting a passage draws nothing else again', async () => {
    await setFontScale(1);
    const points = Array.from({ length: 80 }, (_, index) => `Point ${index + 1}.`);
    await openFiche(
      [reading({ ...genericExample(), key_points: points, sections: sections(20) })],
      {
        writes: (writes) => {
          writes.networkOff = true;
        },
      },
    );
    await settle();
    const template = within(screen.getByTestId('fiche-template'));
    expect(mockTexts).toHaveBeenCalledWith('Point 80.');
    mockTexts.mockClear();
    mockDrawn.mockClear();

    await press(template.getByText('Point 40.'));
    await press(screen.getByRole('button', { name: 'Modifier' }));
    await fireEvent.changeText(screen.getByLabelText('Passage'), 'Autrement.');
    await moveKeyboard(336);
    await press(screen.getByRole('button', { name: 'Annuler' }));
    await pressAlertButton('Abandonner');
    for (let phase = 0; phase < 4; phase += 1) {
      await settle(400);
    }

    expect(screen.queryByTestId('passage-layer')).toBeNull();
    expect(new Set(mockTexts.mock.calls.flat())).toEqual(new Set(['Point 40.']));
    expect(mockDrawn).not.toHaveBeenCalled();

    // Nor does an empty card opened from it.
    await press(template.getByText('Point 40.'));
    await press(screen.getByRole('button', { name: 'Annoter' }));
    await settle(400);
    await fireEvent.changeText(screen.getByLabelText('Annotation'), 'Trop.');
    await press(screen.getByRole('button', { name: 'Annuler' }));
    await pressAlertButton('Abandonner');
    for (let phase = 0; phase < 4; phase += 1) {
      await settle(400);
    }
    expect(screen.queryByTestId('passage-layer')).toBeNull();
    expect(new Set(mockTexts.mock.calls.flat())).toEqual(new Set(['Point 40.']));
    expect(mockDrawn).not.toHaveBeenCalled();
  });

  test('A fiche of 40,000 characters is whole', async () => {
    const thirty = sections(30, 1_334);
    await openFiche([reading({ ...genericExample(), sections: thirty })], accepted);

    const shown = screenText(screen.getByTestId('fiche-template'));
    expect(thirty.reduce((sum, { body }) => sum + body.length, 0)).toBeGreaterThan(40_000);
    for (const { heading, body } of thirty) {
      expect(shown).toContain(heading);
      expect(shown).toContain(body);
    }

    await press(screen.getByRole('button', { name: /^Sommaire, 31 sections, / }));
    const listed = screenText(screen.getByTestId('contents-scroll')).split('\n');
    for (const { heading } of thirty) {
      expect(listed).toContain(heading);
    }
  });
});
