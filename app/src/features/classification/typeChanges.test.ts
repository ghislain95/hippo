import { aContentType } from '@/features/offline/__fixtures__/builders';

import {
  changedMembers,
  creationBody,
  fieldsOf,
  isNameValid,
  nameError,
  NEW_TYPE,
  type TypeFields,
} from './typeChanges';

const podcast: TypeFields = { name: 'Podcast', description: 'Un épisode à écouter.' };

describe('fieldsOf', () => {
  test('the stored type, its name on one line and no description as blank', () => {
    expect(
      fieldsOf(aContentType('video_guide', 'Guide\nvidéo', { description: 'Pas à pas.' })),
    ).toEqual({ name: 'Guide vidéo', description: 'Pas à pas.' });
    expect(fieldsOf(aContentType('tutorial', 'Tuto'))).toEqual({ name: 'Tuto', description: '' });
  });

  test('a type stored without the member, by an older server, has no description', () => {
    const { description: _description, ...older } = aContentType('tutorial', 'Tuto');

    expect(fieldsOf(older as ReturnType<typeof aContentType>).description).toBe('');
  });
});

describe('changedMembers', () => {
  test.each<[string, Partial<TypeFields>, object]>([
    ['nothing changed', {}, {}],
    ['the name alone, trimmed', { name: ' Émission ' }, { name: 'Émission' }],
    ['spaces around the name only', { name: '  Podcast ' }, {}],
    [
      'the description alone, trimmed',
      { description: ' À écouter. ' },
      { description: 'À écouter.' },
    ],
    ['spaces around the description only', { description: ' Un épisode à écouter. ' }, {}],
    ['a cleared description is null', { description: '' }, { description: null }],
    ['a blank description is null', { description: '   ' }, { description: null }],
    [
      'both members',
      { name: 'Émission', description: '' },
      { name: 'Émission', description: null },
    ],
  ])('%s', (_name, typed, expected) => {
    expect(changedMembers(podcast, { ...podcast, ...typed })).toEqual(expected);
  });

  test('a type without a description left blank sends nothing', () => {
    const tuto = { name: 'Tuto', description: '' };

    expect(changedMembers(tuto, { ...tuto, description: '  ' })).toEqual({});
  });

  test('a member sent without an answer is sent again, changed or not', () => {
    expect(changedMembers(podcast, podcast, new Set(['name']))).toEqual({ name: 'Podcast' });
    expect(
      changedMembers(podcast, { ...podcast, description: '' }, new Set(['name', 'description'])),
    ).toEqual({ name: 'Podcast', description: null });
  });
});

describe('creationBody', () => {
  test('the name, then the description only when there is one', () => {
    expect(creationBody({ name: ' Podcast ', description: ' Un épisode à écouter. ' })).toEqual({
      name: 'Podcast',
      description: 'Un épisode à écouter.',
    });
    expect(creationBody({ name: 'Podcast', description: '  ' })).toEqual({ name: 'Podcast' });
  });

  test('a new type starts blank', () => {
    expect(NEW_TYPE).toEqual({ name: '', description: '' });
  });
});

describe('the name of a type', () => {
  test.each<[string, string, string | null, boolean]>([
    ['one character', 'P', null, true],
    // An emoji is one character, as the contract counts them.
    ['40 characters', '\u{1F399}'.repeat(40), null, true],
    ['40 characters between spaces', ` ${'é'.repeat(40)} `, null, true],
    ['41 characters', 'T'.repeat(41), '40 caractères au plus.', false],
    ['nothing', '', null, false],
    ['spaces only', '   ', null, false],
  ])('%s', (_name, typed, error, valid) => {
    expect(nameError(typed)).toBe(error);
    expect(isNameValid(typed)).toBe(valid);
  });
});
