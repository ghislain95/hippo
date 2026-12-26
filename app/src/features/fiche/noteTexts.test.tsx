// What the capture note adds to a fiche and what it made it leave out (RG-155, capture-note design
// D9), on the app's real routes. Fictitious names only: the repository is public.
import { fireEvent, screen, within } from 'expo-router/testing-library';

import {
  anAnalysedItem,
  EXAMPLES,
  genericExample,
  openFiche,
  resourceExample,
} from '@/features/fiche/__fixtures__/fiche';
import { setFontScale } from '@/features/library/__fixtures__/entries';
import { beforeNoteTexts, type Item } from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { writeAnswers } from '@/testing/fakeWrites';
import {
  allTexts,
  chooseFromMenu,
  ficheProgress,
  layOutFiche,
  press,
  screenText,
  scrollFiche,
  settle,
  styleOf,
  textOf,
  type AppOptions,
} from '@/testing/renderApp';
import { notedGround } from '@/ui/colour';
import { themeFor } from '@/ui/theme/theme';

import type { ReelSources } from './sources';
import { plainSpaces } from './texts';

const ADDED = 'Fictor déjà testé, trop lent sur ton portable.';
/** The block: the heading above the annotations is « Noté par toi », without a colon. */
const BLOCK = /Noté par toi\s:/;
const LEFT_OUT = /Laissé de côté/;

const read = { read_status: 'read', read_progress: 1, read_at: '2026-11-25T08:00:00Z' } as const;
/** A link already read: opening it records nothing. */
const aLink = (overrides: Partial<Item> = {}, fiche: unknown = resourceExample()) =>
  anAnalysedItem(fiche, { title: 'Trier ses mails', ...read, ...overrides });
const anImage = (overrides: Partial<Item> = {}) =>
  aLink({ kind: 'image', url: null, site_name: null, extraction_mode: 'none', ...overrides });

const heard: ReelSources = {
  caption: true,
  voice: 'read',
  in_fiche: true,
  transcript: 'Quatre outils, puis un bootcamp fictif.',
  screen: null,
  screen_in_fiche: false,
  screen_text: null,
  screen_shown: null,
};
const aReel = (sources: ReelSources, overrides: Partial<Item> = {}) =>
  aLink({
    url: 'https://www.instagram.com/reel/FICTIF00001/',
    reel_sources: sources,
    ...overrides,
  });

const offline: Pick<AppOptions, 'server' | 'writes'> = {
  server: (server) => {
    server.fallback = () => answers.noAnswer();
  },
  writes: (writes) => {
    writes.networkOff = true;
  },
};
const accepted: Pick<AppOptions, 'writes'> = {
  writes: (writes) => {
    writes.fallback = () => writeAnswers.ok({});
  },
};

const fiche = () => within(screen.getByTestId('fiche-scroll'));
const template = () => screen.getByTestId('fiche-template');
/** Every text of the fiche, in its order, one a line. */
const lines = () => plainSpaces(screenText(screen.getByTestId('fiche-scroll'))).split('\n');

/** Each text is on the fiche, whole, in this order. */
function expectInOrder(texts: string[]) {
  const places = texts.map((text) => lines().indexOf(text));
  expect(places).not.toContain(-1);
  expect(places).toEqual([...places].sort((a, b) => a - b));
}

afterEach(async () => {
  await setFontScale();
  await tearDown();
});

describe('What the note adds is said at the top of the fiche', () => {
  test('What the note adds is between the origin and the content', async () => {
    await openFiche([aLink({ note_added: ADDED })], offline);
    // A write that waits shows that the fiche knows there is no network.
    await chooseFromMenu('Épingler');
    await settle();
    expect(fiche().getByText('Hors ligne · 1 modification en attente')).toBeVisible();

    expect(fiche().getByText(`Noté par toi : ${ADDED}`)).toBeVisible();
    const [first] = allTexts(template()).map(textOf);
    expectInOrder(["Écrit par l'IA d'après la page", `Noté par toi : ${ADDED}`, first!]);
    expect(within(template()).queryByText(BLOCK)).toBeNull();
  });

  test('VoiceOver reads the addition as one text', async () => {
    await openFiche([aLink({ note_added: ADDED })]);

    const read = fiche().getAllByLabelText(BLOCK);
    expect(read.map((element) => element.props.accessibilityLabel)).toEqual([
      `Noté par toi : ${ADDED}`,
    ]);
    expect(read[0]!.props.accessibilityRole).toBeUndefined();
    expect(fiche().queryByRole('header', { name: BLOCK })).toBeNull();
  });

  test('A fiche without addition shows no block', async () => {
    await openFiche([
      aLink({ user_note: 'Vu chez un collègue fictif.', annotations: 'À relire.' }),
    ]);

    expect(fiche().queryByText(BLOCK)).toBeNull();
    expect(screen.queryByTestId('fiche-note-added')).toBeNull();
    expect(fiche().getByRole('header', { name: 'Noté par toi' })).toBeVisible();
    expectInOrder(['Noté par toi', 'Mes annotations', 'Note de capture']);
  });

  test.each<[string, string, boolean]>([
    ['the new note goes on from the former one', 'testé, cherche le prix', true],
    ['the new note holds the former one after a negation', 'pas testé', false],
  ])('The addition leaves at once with the note it came from: %s', async (_case, note, shown) => {
    await openFiche([aLink({ user_note: 'testé', note_added: 'Tu as testé Fictor.' })], offline);
    expect(fiche().getByText('Noté par toi : Tu as testé Fictor.')).toBeVisible();

    await press(fiche().getByRole('button', { name: 'Modifier la note de capture' }));
    await fireEvent.changeText(screen.getByLabelText('Ma note'), note);
    await press(screen.getByRole('button', { name: 'Enregistrer' }));
    await settle();

    expect(fiche().getByText(note)).toBeVisible();
    expect(fiche().queryAllByText(BLOCK)).toHaveLength(shown ? 1 : 0);
  });

  test('An item kept before the update shows neither text', async () => {
    const item = beforeNoteTexts(aLink({ user_note: 'Sans le bootcamp.' }));
    expect(item).not.toHaveProperty('note_added');
    expect(item).not.toHaveProperty('note_left_out');
    await openFiche([item]);

    const { name } = resourceExample();
    expect(within(template()).getByText(name)).toBeVisible();
    expect(fiche().getByText('Sans le bootcamp.')).toBeVisible();
    expect(fiche().queryByText(BLOCK)).toBeNull();
    expect(fiche().queryByText(LEFT_OUT)).toBeNull();
    expect(screen.queryByTestId(/^fiche-note-/)).toBeNull();
  });
});

describe('What the note left out is one line after the fiche', () => {
  const leftOut = { note_left_out: 'le bootcamp' };

  test('A reel says that its transcript keeps everything', async () => {
    await openFiche([aReel(heard, leftOut)]);

    const line = 'Laissé de côté à ta demande : le bootcamp. La transcription garde tout.';
    expect(fiche().getByText(line)).toBeVisible();
    const last = allTexts(template()).map(textOf).at(-1)!;
    expectInOrder([plainSpaces(last), line, 'Lu ✓']);
    // Read at once, with plain spaces: the query itself takes any space for a plain one.
    expect(fiche().getByLabelText(line).props.accessibilityLabel).toBe(line);
  });

  test('A page and an image say what keeps everything', async () => {
    const said = 'Laissé de côté à ta demande : le bootcamp.';
    for (const [item, keeps] of [
      [aLink(leftOut), "L'original garde tout."],
      // Looked at, but nothing was heard: no transcript to name.
      [
        aReel({ ...heard, voice: 'no_speech', transcript: null }, leftOut),
        "L'original garde tout.",
      ],
      // Heard after the fiche was written: what was left out may be in the caption alone.
      [aReel({ ...heard, in_fiche: false }, leftOut), "L'original garde tout."],
      [anImage(leftOut), 'Ton image garde tout.'],
    ] as const) {
      await openFiche([item]);
      expect(fiche().getByText(`${said} ${keeps}`)).toBeVisible();
      await tearDown();
    }
  });

  test('A line that was cut has one sign at its end', async () => {
    await openFiche([aLink({ note_left_out: 'le bootcamp, son prix et ses dates…' })]);

    expect(
      fiche().getByText(
        "Laissé de côté à ta demande : le bootcamp, son prix et ses dates… L'original garde tout.",
      ),
    ).toBeVisible();
  });

  test('Nothing left out shows no line', async () => {
    await openFiche([aLink({ user_note: 'Vu chez un collègue fictif.' })]);

    expect(template()).toBeVisible();
    expect(fiche().queryByText(LEFT_OUT)).toBeNull();
    // Its rule is its own border.
    expect(screen.queryByTestId('fiche-note-left-out')).toBeNull();
  });

  test('The line changes neither the position nor the table of contents', async () => {
    const three = {
      ...genericExample(),
      sections: ['Trieur', 'Mailo', 'Boîte Zéro'].map((heading) => ({ heading, body: 'Fictif.' })),
      key_points: [],
    };
    const item = anAnalysedItem(three, {
      title: 'Trier ses mails',
      read_status: 'in_progress',
      read_progress: 0.1,
      read_progress_at: '2026-12-01T08:00:00Z',
      user_note: 'Sans le bootcamp.',
      note_added: ADDED,
      ...leftOut,
    });
    await openFiche([item], accepted);
    await layOutFiche({ templateBottom: 3_000 });

    // The last line of the last section, at the bottom of the 800 points that show.
    await scrollFiche(2_200);

    expect(ficheProgress()).toBe(100);
    // Inside the measured view, it would move the end of the reading.
    expect(within(template()).queryByText(LEFT_OUT)).toBeNull();
    expect(fiche().getByText(LEFT_OUT)).toBeVisible();

    await press(screen.getByRole('button', { name: /^Sommaire, 3 sections/ }));
    const rows = within(screen.getByTestId('contents-scroll')).getAllByRole('button');
    expect(rows.map((row) => textOf(allTexts(row)[0]!))).toEqual([
      'Début de la fiche',
      'Trieur',
      'Mailo',
      'Boîte Zéro',
      'Note de capture',
    ]);
  });
});

describe('The two texts of the note come with their item', () => {
  test('The two texts come with the next sync', async () => {
    const item = aLink({ user_note: 'Sans le bootcamp. Fictor déjà testé.' });
    const app = await openFiche([item]);
    expect(fiche().queryByText(BLOCK)).toBeNull();
    expect(fiche().queryByText(LEFT_OUT)).toBeNull();

    await app.syncs({ items: [{ ...item, note_added: ADDED, note_left_out: 'le bootcamp' }] });

    expect(fiche().getByText(`Noté par toi : ${ADDED}`)).toBeVisible();
    expect(fiche().getByText(LEFT_OUT)).toBeVisible();
  });
});

describe('The two texts of the note are readable at their longest', () => {
  const word = 'Anticonstitutionnellement'.repeat(4);
  const added = `${word} ${'déjà vu chez un collègue fictif, '.repeat(6)}`.slice(0, 299).trim();
  const subject = `le bootcamp ${word} ${'et ses dates '.repeat(7)}`.slice(0, 190).trim();

  test.each(['light', 'dark'] as const)(
    'whole at the largest text size, on the colours of the theme (%s)',
    async (scheme) => {
      await setFontScale(3.571);
      const { colors } = themeFor(scheme);
      await openFiche([aLink({ note_added: `${added}…`, note_left_out: `${subject}…` })], {
        themeChoice: scheme,
      });

      const block = fiche().getByText(`Noté par toi : ${added}…`);
      const line = fiche().getByText(
        `Laissé de côté à ta demande : ${subject}… L'original garde tout.`,
      );
      for (const text of [block, line]) {
        expect(text.props.numberOfLines).toBeUndefined();
        expect(text.props.allowFontScaling).not.toBe(false);
      }
      expect(styleOf(block).color).toBe(colors.text);
      expect(styleOf(line).color).toBe(colors.textMuted);
      expect(styleOf(screen.getByTestId('fiche-note-left-out')).borderColor).toBe(colors.border);
      expect(styleOf(screen.getByTestId('fiche-note-added')).backgroundColor).toBe(
        notedGround(colors.background),
      );
    },
  );

  test('a fiche of any template has the block above it and the line below', async () => {
    for (const example of Object.values(EXAMPLES)) {
      await openFiche([aLink({ note_added: ADDED, note_left_out: 'le bootcamp' }, example)]);
      const texts = allTexts(template()).map((text) => plainSpaces(textOf(text)));
      const shown = lines();
      const at = shown.indexOf(
        texts[0]!,
        shown.findIndex((text) => BLOCK.test(text)),
      );
      expect(at).toBeGreaterThan(-1);
      expect(shown.findIndex((text) => LEFT_OUT.test(text))).toBeGreaterThan(at);
      expect(within(template()).queryByText(LEFT_OUT)).toBeNull();
      await tearDown();
    }
  });
});
