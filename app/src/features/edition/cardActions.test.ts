// The places of the bar of an event (news-cards design D7): what each shows for each state of the event,
// and what VoiceOver says of it. Pure; fictitious media only.
import { anEditionStory } from '@/features/offline/__fixtures__/builders';
import type { KeptItem, KeptPage } from '@/features/offline/kept';

import { cardActions, type CardAction } from './cardActions';
import type { Kept } from './keep';
import { articlesOf, type EditionArticle } from './stories';
import { storyActions, type ActionInput } from './storyActions';

const article = (media: string, link_only = false): EditionArticle => ({
  media,
  title: `Titre de ${media}`,
  url: `https://${media.toLowerCase()}.example.com/a`,
  link_only,
});
/** Told by « Octet », which its sentence cites, and by « Orane », which refuses the AI. */
const story = anEditionStory({
  title: 'Arvenel',
  articles: [article('Octet'), article('Orane', true)],
  sentences: [{ text: 'Un fait.', kind: 'fact', sources: [1] }],
});
const [octet, orane] = articlesOf(story);

const keptItem = (overrides: Partial<KeptItem> = {}): KeptItem => ({
  itemId: 'I1',
  fromEdition: true,
  linkOnly: false,
  hasFiche: false,
  failed: false,
  submitted: false,
  isPrivate: false,
  undoable: true,
  ...overrides,
});
const keptAs = (page: Partial<KeptPage>): Kept => ({
  named: octet!,
  page: { url: octet!.article.url, item: null, capture: null, ...page },
});

/** The places of an event nothing was done to, read as its card stopped, but for `state`. */
function places(
  state: Partial<ActionInput> = {},
  card: Partial<Parameters<typeof cardActions>[1]> = {},
): CardAction[] {
  const actions = storyActions({
    story,
    markable: true,
    state: { read: true, dismissed: false },
    kept: null,
    offline: false,
    follow: { kind: 'notFollowed', resume: null },
    ...state,
  });
  return cardActions(actions, { story: state.story ?? story, stopped: true, ...card });
}

const at = (place: CardAction['place'], ...asked: Parameters<typeof places>) =>
  places(...asked).find((one) => one.place === place);
const plain = (text: string | undefined) => text?.replaceAll('\u00a0', ' ');

const FOLLOW = 'point.topleft.down.curvedto.point.bottomright.up';
const REFUSED = "Pas de suivi possible : ses médias refusent l'IA.";

describe('Each action has its place, whatever its state', () => {
  test('an event nothing was done to', () => {
    expect(
      places().map(({ word, icon, colour, done, action }) => [
        word,
        icon,
        colour,
        done,
        action?.key,
      ]),
    ).toEqual([
      ['Garder', 'bookmark', 'text', false, 'keep'],
      ['Suivre', FOLLOW, 'text', false, 'follow'],
      ['Pas pour moi', 'eye.slash', 'text', false, 'dismiss'],
      ['Non lue', 'envelope.badge', 'text', false, 'unread'],
    ]);
  });

  test('an event to which everything was done: the same touch undoes each', () => {
    const done = places({
      state: { read: false, dismissed: true },
      kept: keptAs({ item: keptItem() }),
      follow: { kind: 'followed', id: 'F1', detail: 'Depuis hier' },
    });

    expect(
      done.map(({ word, icon, colour, done: isDone, action }) => [
        word,
        icon,
        colour,
        isDone,
        action?.key,
      ]),
    ).toEqual([
      ['Gardée', 'bookmark.fill', 'success', true, 'unkeep'],
      ['Suivie', `${FOLLOW}.fill`, 'accent', true, 'unfollow'],
      ['Écartée', 'eye.slash.fill', 'text', true, 'putBack'],
      ['Non lue', 'envelope.badge.fill', 'accent', true, 'read'],
    ]);
  });

  test('a follow and a capture that wait on this iPhone are done too', () => {
    const waiting = places({
      kept: keptAs({ capture: { clientId: 'C1', state: 'waiting', attempted: false } }),
      follow: { kind: 'waiting', id: 'F1', detail: 'Sur cet iPhone.' },
    });

    expect(waiting.slice(0, 2).map(({ word, done }) => [word, done])).toEqual([
      ['Gardée', true],
      ['Suivie', true],
    ]);
  });
});

describe('« Non lue » is done only once its card has stopped', () => {
  test('before, nobody has read the event: a touch does nothing', () => {
    const unread = { state: { read: false, dismissed: false } };

    expect(at('unread', unread, { stopped: false })).toMatchObject({
      done: false,
      colour: 'text',
      icon: 'envelope.badge',
      action: null,
      // Its name alone: it would announce what it does not do.
      hint: undefined,
    });
    expect(at('unread', unread)).toMatchObject({ done: true, action: { key: 'read' } });
  });

  test('nor on a read event: stopping there would read it again', () => {
    expect(at('unread', {}, { stopped: false })).toMatchObject({ done: false, action: null });
    // The others do not wait for it.
    expect(at('keep', {}, { stopped: false })?.action?.key).toBe('keep');
  });
});

describe('An action that cannot be done is muted, at its place, and says why', () => {
  test.each<[string, CardAction['place'], Partial<ActionInput>, string]>([
    [
      'a page captured before',
      'keep',
      { kept: keptAs({ item: keptItem({ fromEdition: false, undoable: false }) }) },
      'Déjà dans ta bibliothèque.',
    ],
    [
      'an event without an article to keep',
      'keep',
      { story: anEditionStory({ articles: [{ ...article('Octet'), url: 'tel:15' }] }) },
      'Rien à garder dans cet événement.',
    ],
    ['media that refuse the AI', 'follow', { follow: { kind: 'refused' } }, REFUSED],
    [
      'ten follows',
      'follow',
      { follow: { kind: 'limit', resume: null } },
      'Tu suis déjà 10 nouvelles. Arrête-en une pour suivre celle-ci.',
    ],
  ])('%s', (_case, place, state, why) => {
    const shown = at(place, state);

    expect(shown).toMatchObject({ colour: 'textMuted', done: false });
    expect(plain(shown?.hint)).toBe(why);
    expect(plain(shown?.action?.reason ?? '')).toBe(why);
    expect(places(state)).toHaveLength(4);
  });

  test('one that is done and cannot be undone still shows that it is done', () => {
    const shown = at('keep', { kept: keptAs({ item: keptItem({ undoable: false }) }) });

    expect(shown).toMatchObject({ word: 'Gardée', colour: 'success', done: true });
    expect(plain(shown?.hint)).toBe("Rien à annuler ici : supprime l'élément depuis sa fiche.");
  });
});

describe('An older server gives fewer actions', () => {
  test('an event without identifier is neither dismissed nor marked', () => {
    expect(places({ markable: false }).map(({ word }) => word)).toEqual(['Garder', 'Suivre']);
  });

  test('nor does one that does not tell who refuses the AI give « Garder »', () => {
    const { link_only: _, ...untold } = article('Octet');
    const older = anEditionStory({ title: 'Arvenel', articles: [untold as EditionArticle] });

    expect(places({ story: older }).map(({ word }) => word)).toEqual([
      'Suivre',
      'Pas pour moi',
      'Non lue',
    ]);
    // What the library holds already is still told.
    const page = { url: 'https://octet.example.com/a', item: keptItem(), capture: null };
    expect(at('keep', { story: older, kept: { named: octet!, page } })?.word).toBe('Gardée');
  });

  test('a server without follows offers none', () => {
    expect(places({ follow: { kind: 'none' } }).map(({ word }) => word)).toEqual([
      'Garder',
      'Pas pour moi',
      'Non lue',
    ]);
  });
});

describe('VoiceOver reads the event of an action, and what a touch does', () => {
  const read = (...asked: Parameters<typeof places>) =>
    places(...asked).map(({ label, hint }) => [plain(label), plain(hint)]);

  test('to do', () => {
    expect(read()).toEqual([
      ['Garder, Arvenel', 'Octet, avec sa fiche la nuit prochaine.'],
      ['Suivre, Arvenel', 'La suite, les matins où il y a du nouveau.'],
      ['Pas pour moi, Arvenel', "L'écarte de l'édition."],
      ['Non lue, Arvenel', 'Marquer non lue'],
    ]);
  });

  test('done', () => {
    expect(
      read({
        state: { read: false, dismissed: true },
        kept: keptAs({ item: keptItem() }),
        follow: { kind: 'followed', id: 'F1', detail: 'Depuis hier' },
      }),
    ).toEqual([
      ['Gardée, Arvenel', 'Ne plus garder'],
      ['Suivie, Arvenel', 'Ne plus suivre'],
      ['Écartée, Arvenel', 'Remettre'],
      ['Non lue, Arvenel', 'Marquer lue'],
    ]);
  });

  test('the medium chosen is the one named; one that refuses the AI is kept as a link', () => {
    expect(at('keep', {}, { chosen: orane })).toMatchObject({
      word: 'Garder',
      label: 'Garder le lien, Arvenel',
      hint: "Orane, sans fiche\u00a0: son site refuse l'IA.",
    });
    expect(at('keep', {}, { chosen: octet })?.label).toBe('Garder, Arvenel');
  });
});
