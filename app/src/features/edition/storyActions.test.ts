// The actions of an event (edition-redesign design D9): one list for the swipes, the menu and
// VoiceOver, each named for what the event is, and why one cannot be done. Fictitious media only.
import { anEditionStory } from '@/features/offline/__fixtures__/builders';
import type { KeptItem } from '@/features/offline/kept';
import type { FollowState } from '@/features/follow/view';

import type { Kept } from './keep';
import { articlesOf } from './stories';
import { actionFor, keptText, storyActions, undoReason, type ActionInput } from './storyActions';
import { keepTexts } from './texts';

const nb = '\u00a0';
const story = anEditionStory();
const [octet] = articlesOf(story);

const anItem = (overrides: Partial<KeptItem> = {}): KeptItem => ({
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
const kept = (item: KeptItem | null): Kept => ({
  named: octet!,
  page: {
    url: octet!.article.url,
    item,
    capture: item === null ? { clientId: 'C1', state: 'waiting', attempted: false } : null,
  },
});

const input = (overrides: Partial<ActionInput> = {}): ActionInput => ({
  story,
  markable: true,
  state: { read: false, dismissed: false },
  kept: null,
  offline: false,
  follow: { kind: 'notFollowed', resume: null },
  ...overrides,
});

const titles = (overrides: Partial<ActionInput> = {}) =>
  storyActions(input(overrides)).map(({ title, reason }) =>
    reason === null ? title : `${title} (${reason})`,
  );

describe('The actions of an event', () => {
  test('an unread event offers to read, keep, follow and dismiss it, in that order', () => {
    expect(titles()).toEqual(['Marquer lue', 'Garder', 'Suivre', 'Pas pour moi']);
  });

  test('each names what the event is: read, kept, followed', () => {
    const followed: FollowState = { kind: 'followed', id: 'F1', detail: 'Depuis hier' };
    expect(
      titles({
        state: { read: true, dismissed: false },
        kept: kept(anItem()),
        follow: followed,
      }),
    ).toEqual(['Marquer non lue', 'Ne plus garder', 'Ne plus suivre', 'Pas pour moi']);
  });

  test('a follow that waits on this iPhone is stopped too', () => {
    const waiting: FollowState = { kind: 'waiting', id: 'F1', detail: 'Sur cet iPhone.' };
    expect(titles({ follow: waiting })).toContain('Ne plus suivre');
  });

  test('an event without identifier is neither marked nor dismissed', () => {
    expect(titles({ markable: false })).toEqual(['Garder', 'Suivre']);
  });

  test('a dismissed event is put back, in place of « Pas pour moi »', () => {
    const actions = storyActions(input({ state: { read: true, dismissed: true } }));
    expect(actions.at(-1)).toMatchObject({
      key: 'putBack',
      title: 'Remettre',
      word: 'Remettre',
      leaves: false,
      reason: null,
    });
    expect(actions.map(({ key }) => key)).not.toContain('dismiss');
  });

  test('a server without follows offers no follow', () => {
    expect(titles({ follow: { kind: 'none' } })).toEqual(['Marquer lue', 'Garder', 'Pas pour moi']);
  });

  test('the words of a swipe and their colours', () => {
    const words = (overrides: Partial<ActionInput> = {}) =>
      storyActions(input(overrides)).map(({ word, colour }) => [word, colour]);
    expect(words()).toEqual([
      ['Lue', 'accent'],
      ['Garder', 'success'],
      ['Suivre', 'accent'],
      ['Pas pour moi', 'textMuted'],
    ]);
    expect(words({ state: { read: true, dismissed: false } })[0]).toEqual(['Non lue', 'accent']);
  });

  test('only « Pas pour moi » takes the line out of its card', () => {
    const leaving = storyActions(input())
      .filter(({ leaves }) => leaves)
      .map(({ title }) => title);
    expect(leaving).toEqual(['Pas pour moi']);
  });
});

describe('Why an action cannot be done', () => {
  test.each<[string, Partial<ActionInput>, string]>([
    [
      'an event whose media all refuse the AI is not followed',
      { follow: { kind: 'refused' } },
      `Suivre (Pas de suivi possible${nb}: ses médias refusent l'IA.)`,
    ],
    [
      'ten follows leave no room',
      { follow: { kind: 'limit', resume: null } },
      `Suivre (Tu suis déjà 10${nb}nouvelles. Arrête-en une pour suivre celle-ci.)`,
    ],
    [
      'a page captured otherwise is not kept again',
      { kept: kept(anItem({ fromEdition: false, undoable: false })) },
      'Garder (Déjà dans ta bibliothèque.)',
    ],
    [
      'an item with its fiche is not removed',
      { kept: kept(anItem({ hasFiche: true, undoable: false })) },
      `Ne plus garder (Rien à annuler ici${nb}: supprime l'élément depuis sa fiche.)`,
    ],
    [
      'an item sent is not removed without network',
      { kept: kept(anItem()), offline: true },
      'Ne plus garder (Annulation impossible : serveur injoignable. Réessaie avec le réseau.)',
    ],
    [
      'an event without an article to keep',
      { story: anEditionStory({ articles: [{ ...octet!.article, url: 'tel:15' }] }) },
      'Garder (Rien à garder dans cet événement.)',
    ],
  ])('%s', (_case, overrides, said) => {
    expect(titles(overrides)).toContain(said);
  });

  test('a capture that still waits is unkept', () => {
    expect(titles({ kept: kept(null) })).toContain('Ne plus garder');
  });

  test('without network, an item whose capture is sent again may still be: its answer tells', () => {
    const page = kept(anItem()).page;
    const capture = { clientId: 'C1', attempted: true } as const;

    expect(undoReason({ ...page, capture: { ...capture, state: 'sending' } }, true)).toBeNull();
    expect(undoReason({ ...page, capture: { ...capture, state: 'waiting' } }, true)).toBe(
      keepTexts.unreached,
    );
  });
});

describe('The action of a side', () => {
  const actions = storyActions(input());

  test.each([
    ['read', 'read'],
    ['keep', 'keep'],
    ['follow', 'follow'],
    ['dismiss', 'dismiss'],
  ] as const)('%s does %s', (gesture, key) => {
    expect(actionFor(actions, gesture)?.key).toBe(key);
  });

  test('none does nothing, nor an action the event does not offer', () => {
    expect(actionFor(actions, 'none')).toBeNull();
    expect(actionFor(storyActions(input({ markable: false })), 'read')).toBeNull();
  });
});

test('a keeping says its medium, and whether there will be a fiche', () => {
  expect(keptText('La Dune', { accepts: true, offline: false })).toBe(
    `Gardée${nb}: La Dune, fiche la nuit prochaine.`,
  );
  expect(keptText('Le Cap', { accepts: false, offline: false })).toBe(
    `Gardée${nb}: Le Cap, sans fiche.`,
  );
  expect(keptText('La Dune', { accepts: true, offline: true })).toBe(
    `Gardée${nb}: La Dune, avec sa fiche. Partira au retour du réseau.`,
  );
  expect(keptText('Le Cap', { accepts: false, offline: true })).toBe(
    `Gardée${nb}: Le Cap, sans fiche. Partira au retour du réseau.`,
  );
});
