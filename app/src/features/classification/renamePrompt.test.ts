import { renameDecision, renamePrompt, type RenameSubject } from './renamePrompt';

const tag: RenameSubject = { kind: 'tag', name: 'helm' };
const active: RenameSubject = { kind: 'type', name: 'Tuto', proposed: false };
const proposed: RenameSubject = { kind: 'type', name: 'Guide\nvidéo', proposed: true };

describe('renamePrompt', () => {
  test.each<[string, RenameSubject, object]>([
    [
      'a tag',
      tag,
      {
        title: 'Renommer le tag',
        message: 'Minuscules, sans accent ; les espaces deviennent des tirets.',
        defaultValue: 'helm',
      },
    ],
    [
      'an active type',
      active,
      { title: 'Renommer le type', message: undefined, defaultValue: 'Tuto' },
    ],
    [
      'a proposed type, its name on one line',
      proposed,
      {
        title: 'Renommer le type',
        message: "Proposé par l'IA. Renommer l'accepte.",
        defaultValue: 'Guide vidéo',
      },
    ],
  ])('%s', (_name, subject, expected) => {
    expect(renamePrompt(subject)).toEqual(expected);
  });
});

describe('renameDecision', () => {
  test.each<[string, string, RenameSubject, object]>([
    [
      'a tag as typed, trimmed',
      ' Kubernetes Helm ',
      tag,
      { kind: 'send', name: 'Kubernetes Helm' },
    ],
    ['a blank name', '   ', tag, { kind: 'nothing' }],
    ['an empty name', '', active, { kind: 'nothing' }],
    ['the name shown', ' Tuto ', active, { kind: 'nothing' }],
    ['the name shown on one line', 'Guide vidéo', proposed, { kind: 'nothing' }],
    ['a type of 40 characters', 'é'.repeat(40), active, { kind: 'send', name: 'é'.repeat(40) }],
    [
      'a type of 41 characters',
      'T'.repeat(41),
      active,
      { kind: 'tooLong', message: "Le nom d'un type a 40 caractères au plus." },
    ],
    [
      'a tag of 41 characters, cut by the server',
      't'.repeat(41),
      tag,
      { kind: 'send', name: 't'.repeat(41) },
    ],
  ])('%s', (_name, typed, subject, expected) => {
    expect(renameDecision(typed, subject)).toEqual(expected);
  });
});
