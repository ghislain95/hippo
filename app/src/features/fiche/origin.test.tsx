// Where each thing of a fiche comes from, in words (RG-145, RG-22, RG-23, RG-45, fiche-redesign
// design D4): the line under the header, by table and on the screen, « Noté par toi » and
// « L'original ». Fictitious addresses only: the repository is public.
import { fireEvent, screen, within } from 'expo-router/testing-library';
import { Linking } from 'react-native';

import {
  anAnalysedItem,
  ANALYZED_AT,
  aSharePreview,
  genericExample,
  noteExample,
  openFiche,
  READ_PREVIEW,
  resourceExample,
  techArticleFiche,
  UNREAD_PREVIEW,
} from '@/features/fiche/__fixtures__/fiche';
import { anItem, type Item } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { press, screenText } from '@/testing/renderApp';

import { originOf } from './origin';
import type { ReelSources } from './sources';
import { plainSpaces } from './texts';

const BY_AI = /Écrit par l'IA/;
const FAILED = "Impossible d'ouvrir l'original.";

const REEL = 'https://www.instagram.com/reel/FICTIF00001/';
const POST = 'https://www.instagram.com/p/FICTIF00002/';
const REDDIT_POST = 'https://www.reddit.com/r/example/comments/abc123/tuning_sqlite/';
const unopened = { extraction_mode: 'fallback', site_name: 'Reddit · r/example' } as const;
/** Captured before RG-154: its page was asked, and it has another site name. */
const asked = { extraction_mode: 'fallback', site_name: 'www.reddit.com' } as const;

const read = { read_status: 'read', read_progress: 1, read_at: '2026-11-25T08:00:00Z' } as const;
const aLink = (fiche: unknown, overrides: Partial<Item> = {}) =>
  anAnalysedItem(fiche, { title: 'Exemple', ...read, ...overrides });

const sources = (overrides: Partial<ReelSources> = {}): ReelSources => ({
  caption: true,
  voice: null,
  in_fiche: false,
  transcript: null,
  screen: null,
  screen_in_fiche: false,
  screen_text: null,
  screen_shown: null,
  ...overrides,
});
const whole = sources({
  voice: 'read',
  in_fiche: true,
  transcript: 'Un texte entendu.',
  screen: 'read',
  screen_in_fiche: true,
  screen_text: 'Un texte lu.',
});

const scroll = () => within(screen.getByTestId('fiche-scroll'));
/** The line, as VoiceOver reads it. */
const line = () => plainSpaces(screenText(screen.getByTestId('fiche-origin')));

beforeEach(() => {
  jest.mocked(Linking.openURL).mockReset();
});

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

describe('what the AI read to write a fiche', () => {
  const resource = resourceExample();
  test.each<[string, Item, string | null]>([
    ['an article', aLink(techArticleFiche()), "l'article"],
    ['a page', aLink(resource), 'la page'],
    ['a page whose fiche the app cannot read', aLink({ template: 'event' }), 'la page'],
    ['a preview', aLink(resource, { extraction_mode: 'fallback' }), "l'aperçu de la page"],
    [
      'the preview of an article',
      aLink(techArticleFiche(), { extraction_mode: 'fallback' }),
      "l'aperçu de la page",
    ],
    [
      'a video',
      aLink(resource, {
        url: 'https://www.youtube.com/watch?v=fictif00001',
        extraction_mode: 'fallback',
      }),
      'la description de la vidéo',
    ],
    ...['@fictif', 'playlist?list=PLfictif', ''].map((path): [string, Item, string] => [
      `youtube.com/${path}, which could not be read`,
      aLink(resource, { url: `https://www.youtube.com/${path}`, extraction_mode: 'fallback' }),
      "l'aperçu de la page",
    ]),
    [
      'a channel, read as a page',
      aLink(resource, { url: 'https://www.youtube.com/@fictif', extraction_mode: 'full' }),
      'la page',
    ],
    [
      'a host that only ends like it',
      aLink(resource, { url: 'https://notyoutube.com/a', extraction_mode: 'full' }),
      'la page',
    ],
    [
      'a reel, whole',
      aLink(resource, { url: REEL, reel_sources: whole }),
      'le reel : légende, voix, écran',
    ],
    [
      'a post, its caption and its cover',
      aLink(resource, {
        url: POST,
        reel_sources: sources({ screen: 'cover', screen_in_fiche: true }),
      }),
      'la publication Instagram : légende, couverture',
    ],
    [
      'a reel listened to for nothing',
      aLink(resource, { url: REEL, reel_sources: sources({ voice: 'no_speech' }) }),
      'la légende du reel',
    ],
    ['a reel never listened to', aLink(resource, { url: REEL }), 'la légende du reel'],
    ['a post never looked at', aLink(resource, { url: POST }), 'la légende de la publication'],
    [
      'a reel after a user name',
      aLink(resource, { url: 'https://www.instagram.com/fictif/reel/FICTIF00001/' }),
      'la légende du reel',
    ],
    [
      'a reel that gave nothing',
      aLink(resource, { url: REEL, extraction_mode: 'fallback' }),
      "l'aperçu du reel",
    ],
    [
      'a reel of which nothing is in the fiche',
      aLink(resource, {
        url: REEL,
        extraction_mode: 'fallback',
        reel_sources: sources({ caption: false, voice: 'read' }),
      }),
      "l'aperçu du reel",
    ],
    [
      'a post that gave nothing',
      aLink(resource, { url: POST, extraction_mode: 'fallback' }),
      "l'aperçu de la publication",
    ],
    [
      'a post of Reddit',
      aLink(resource, { url: REDDIT_POST, ...unopened }),
      "l'adresse de la publication Reddit",
    ],
    // Whatever the status: it does not tell what the analysis that wrote the fiche read.
    ...(['analyzed', 'extracted', 'submitted', 'failed'] as const).flatMap(
      (status): [string, Item, string][] => [
        [
          `a post of Reddit whose preview was read, ${status}`,
          aLink(resource, { url: REDDIT_POST, ...unopened, assets: [READ_PREVIEW], status }),
          "l'aperçu de la publication Reddit",
        ],
        [
          `a post of Reddit whose preview was not read, ${status}`,
          aLink(resource, { url: REDDIT_POST, ...unopened, assets: [UNREAD_PREVIEW], status }),
          "l'adresse de la publication Reddit",
        ],
      ],
    ),
    [
      // As texts, « .5Z » comes before « Z ».
      'a post of Reddit whose preview came half a second after its analysis',
      aLink(resource, {
        url: REDDIT_POST,
        ...unopened,
        assets: [aSharePreview(ANALYZED_AT.replace('Z', '.5Z'))],
      }),
      "l'adresse de la publication Reddit",
    ],
    ...(['fallback', 'full'] as const).map((extraction_mode): [string, Item, string] => [
      `a post captured before RG-154 whose preview was read, ${extraction_mode}`,
      aLink(resource, { url: REDDIT_POST, ...asked, extraction_mode, assets: [READ_PREVIEW] }),
      "l'aperçu de la publication Reddit",
    ]),
    [
      'a post captured before RG-154 whose preview was not read',
      aLink(resource, { url: REDDIT_POST, ...asked, assets: [UNREAD_PREVIEW] }),
      "l'aperçu de la page",
    ],
    [
      'an article posted on a profile of Reddit, by a link that leads to it',
      aLink(techArticleFiche(), {
        url: 'https://go.example.com/a',
        extraction_mode: 'fallback',
        site_name: 'Reddit · u/example',
      }),
      "l'adresse de la publication Reddit",
    ],
    [
      'an article of Reddit whose community is unknown',
      aLink(techArticleFiche(), { ...unopened, site_name: 'Reddit · publication' }),
      "l'adresse de la publication Reddit",
    ],
    [
      'a post of Reddit whose page was asked, before RG-154',
      aLink(resource, { url: REDDIT_POST, ...asked }),
      "l'aperçu de la page",
    ],
    [
      'a note',
      aLink(noteExample(), { kind: 'note', url: null, extraction_mode: 'none' }),
      'ta note',
    ],
    [
      'an image',
      aLink(genericExample(), {
        kind: 'image',
        url: null,
        extraction_mode: 'none',
        assets: [READ_PREVIEW],
      }),
      'ton image',
    ],
    ['an item without fiche', anItem({ title: 'Sans fiche', status: 'extracted' }), null],
  ])('%s', (_name, item, expected) => {
    const origin = originOf(item);
    expect(origin === null ? null : plainSpaces(origin)).toBe(expected);
  });
});

describe('The fiche says in words where each thing comes from', () => {
  test('An article says it was read by the AI', async () => {
    await openFiche([aLink(techArticleFiche(), { title: 'Un article' })]);
    expect(line()).toBe("Écrit par l'IA d'après l'article");
    // Under the header, above the fiche.
    const shown = screenText(screen.getByTestId('fiche-scroll'));
    expect(shown.indexOf('Un article')).toBeLessThan(shown.search(BY_AI));
    expect(shown.search(BY_AI)).toBeLessThan(shown.indexOf('TL;DR'));
    await tearDown();

    await openFiche([aLink(resourceExample())]);
    expect(line()).toBe("Écrit par l'IA d'après la page");
  });

  test('The line opens the original', async () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValueOnce();
    await openFiche([aLink(resourceExample(), { url: 'https://example.com/a' })]);
    const button = () => screen.getByRole('button', { name: "Écrit par l'IA d'après la page" });

    await press(button());
    expect(openURL.mock.calls).toEqual([['https://example.com/a']]);
    expect(screen.queryByText(FAILED)).toBeNull();

    openURL.mockRejectedValueOnce(new Error('Cannot open'));
    await press(button());

    expect(within(screen.getByTestId('fiche-origin')).getByRole('alert')).toHaveTextContent(FAILED);
    // Said where it was asked, once.
    expect(screen.getAllByText(FAILED)).toHaveLength(1);
  });

  test('A page that could not be read is not claimed', async () => {
    await openFiche([aLink(techArticleFiche(), { extraction_mode: 'fallback' })]);

    expect(line()).toBe("Écrit par l'IA d'après l'aperçu de la page");
  });

  test.each([
    'https://youtube.com/watch?v=',
    'https://m.youtube.com/watch?v=',
    'https://youtu.be/',
  ])('A video is said to be known by its description (%s)', async (address) => {
    await openFiche([
      // As the server answers it: a video is always a fallback, its transcript is not read.
      aLink(resourceExample(), { url: `${address}fictif00001`, extraction_mode: 'fallback' }),
    ]);

    expect(line()).toBe("Écrit par l'IA d'après la description de la vidéo");
  });

  test('A channel is not said to be a video', async () => {
    await openFiche([
      aLink(resourceExample(), {
        url: 'https://www.youtube.com/@fictif',
        extraction_mode: 'fallback',
      }),
    ]);

    expect(line()).toBe("Écrit par l'IA d'après l'aperçu de la page");
  });

  test('A post of Reddit says it was written from its address', async () => {
    for (const url of [REDDIT_POST, 'https://www.reddit.com/r/example/s/AbCdEf1234']) {
      await openFiche([aLink(resourceExample(), { url, ...unopened })]);

      expect(screen.getByTestId('fiche-origin')).toBeVisible();
      expect(line()).toBe("Écrit par l'IA d'après l'adresse de la publication Reddit");
      expect(screen.queryByText(/l'aperçu de la page/)).toBeNull();
      await tearDown();
    }
  });

  test('A post of Reddit says it was written from its preview', async () => {
    const posts: Partial<Item>[] = [
      { ...unopened, status: 'analyzed' },
      { ...unopened, status: 'extracted' },
      { ...unopened, status: 'failed', last_error: 'request_errored' },
      { ...asked, status: 'analyzed' },
    ];
    for (const post of posts) {
      await openFiche([
        aLink(resourceExample(), { url: REDDIT_POST, assets: [READ_PREVIEW], ...post }),
      ]);

      expect(screen.getByTestId('fiche-origin')).toBeVisible();
      expect(line()).toBe("Écrit par l'IA d'après l'aperçu de la publication Reddit");
      await tearDown();
    }
  });

  test('A preview not read yet is not named as the origin', async () => {
    const posts: Partial<Item>[] = [
      { status: 'extracted' },
      // Made private while it waited: `analyzed` again, and nothing was asked.
      { status: 'analyzed', is_private: true },
    ];
    for (const post of posts) {
      await openFiche([
        aLink(resourceExample(), {
          url: REDDIT_POST,
          ...unopened,
          assets: [UNREAD_PREVIEW],
          ...post,
        }),
      ]);

      await fireEvent(scroll().getByTestId('item-image'), 'load', {
        nativeEvent: { source: { uri: '', width: 100, height: 100 } },
      });
      expect(scroll().getByTestId('item-image')).toBeVisible();
      expect(line()).toBe("Écrit par l'IA d'après l'adresse de la publication Reddit");
      await tearDown();
    }
  });

  test('A link that cannot be opened is not a button', async () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue();
    // Only http and https are ever opened (RG-02).
    await openFiche([aLink(resourceExample(), { url: 'ftp://example.com/a' })]);

    expect(line()).toBe("Écrit par l'IA d'après la page");
    expect(within(screen.getByTestId('fiche-origin')).queryByRole('button')).toBeNull();
    await fireEvent.press(screen.getByText(BY_AI));
    expect(openURL).not.toHaveBeenCalled();
    expect(screen.queryByText("L'original")).toBeNull();
    expect(screen.queryByRole('button', { name: "Ouvrir l'original" })).toBeNull();
  });

  test('A reel names what was read of it', async () => {
    await openFiche([aLink(genericExample(), { url: REEL, reel_sources: whole })]);
    expect(line()).toBe("Écrit par l'IA d'après le reel : légende, voix, écran");
    await tearDown();

    const heardAfter = sources({ voice: 'read', in_fiche: false, transcript: 'Entendu après.' });
    await openFiche([aLink(genericExample(), { url: REEL, reel_sources: heardAfter })]);
    expect(line()).not.toMatch(/voix/);
    await tearDown();

    await openFiche([aLink(genericExample(), { url: REEL, reel_sources: null })]);
    expect(line()).toBe("Écrit par l'IA d'après la légende du reel");
  });

  test('A note and an image say so without a link', async () => {
    await openFiche([
      aLink(noteExample(), {
        kind: 'note',
        url: null,
        extraction_mode: 'none',
        user_note: 'une note fictive',
      }),
    ]);
    expect(line()).toBe("Écrit par l'IA d'après ta note");
    expect(screen.queryByRole('button', { name: BY_AI })).toBeNull();
    await tearDown();

    await openFiche([
      aLink(genericExample(), { kind: 'image', url: null, extraction_mode: 'none' }),
    ]);
    expect(line()).toBe("Écrit par l'IA d'après ton image");
    expect(screen.queryByRole('button', { name: BY_AI })).toBeNull();
  });

  test('What the user wrote is apart', async () => {
    const fiche = resourceExample();
    await openFiche([
      aLink(fiche, { annotations: 'À relire.', user_note: 'Vu chez un collègue fictif.' }),
    ]);

    const shown = screenText(screen.getByTestId('fiche-scroll'));
    const places = [
      fiche.alternatives[0]!.name,
      'Noté par toi',
      'Mes annotations',
      'À relire.',
      'Note de capture',
      'Vu chez un collègue fictif.',
      "L'original",
      "Ouvrir l'original",
    ].map((text) => shown.lastIndexOf(text));
    expect(places).not.toContain(-1);
    expect(places).toEqual([...places].sort((a, b) => a - b));
    for (const name of ['Noté par toi', "L'original"]) {
      expect(scroll().getByRole('header', { name })).toBeVisible();
    }
  });

  test('a note has no original to open', async () => {
    await openFiche([
      aLink(noteExample(), {
        kind: 'note',
        url: null,
        extraction_mode: 'none',
        user_note: 'une note fictive',
      }),
    ]);

    expect(scroll().getByRole('header', { name: 'Noté par toi' })).toBeVisible();
    expect(screen.queryByText("L'original")).toBeNull();
  });

  test.each<[string, Partial<Item>]>([
    ['waiting', { status: 'extracted' }],
    ['private', { status: 'extracted', is_private: true }],
    ['kept as a link', { status: 'extracted', link_only: true }],
  ])('Without fiche nothing is said to be written (%s)', async (_state, overrides) => {
    await openFiche([anItem({ title: 'Sans fiche', ...overrides })]);

    expect(screen.getByTestId('fiche-header')).toBeVisible();
    expect(screen.queryByText(BY_AI)).toBeNull();
    expect(screen.queryByTestId('fiche-origin')).toBeNull();
  });
});
