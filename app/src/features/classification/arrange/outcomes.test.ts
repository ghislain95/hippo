import type { WriteOutcome } from '../problems';

import { arrangeAlertOf } from './outcomes';

const CHANGED = {
  title: 'Tes catégories ont changé',
  message:
    "L'une d'elles a été modifiée entre-temps : rien n'a été enregistré. Vérifie ton rangement, puis touche « Terminé ».",
};
const refused = (status: number, type: string | null, detail: string | null = null) =>
  ({ kind: 'refused', status, type, detail }) as const;

test.each<[string, WriteOutcome<unknown>, ReturnType<typeof arrangeAlertOf>]>([
  ['accepted', { kind: 'done', data: undefined }, null],
  ['another write waits', { kind: 'busy' }, null],
  [
    'no answer',
    { kind: 'noAnswer' },
    {
      title: 'Pas de réseau',
      message: "Ton rangement reste à l'écran. Touche « Terminé » une fois connecté.",
    },
  ],
  ['a category gone meanwhile', refused(400, 'urn:hippo:problem:unknown-category', 'D.'), CHANGED],
  ['a loop', refused(400, 'urn:hippo:problem:category-loop', 'D.'), CHANGED],
  ['a name taken meanwhile', { kind: 'nameTaken' }, CHANGED],
  [
    'a server without the gesture',
    { kind: 'gone' },
    {
      title: 'Serveur pas encore à jour',
      message:
        'Il ne sait pas encore enregistrer un rangement. Réessaie après sa mise à jour de la nuit.',
    },
  ],
  [
    'a token refused',
    { kind: 'tokenRefused' },
    {
      title: 'Accès refusé',
      message: "Le token de l'appli ne correspond plus au serveur. Reconstruis l'appli.",
    },
  ],
  [
    'any other refusal, with the words of the server',
    refused(400, 'about:blank', 'Le corps ne respecte pas le contrat.'),
    { title: 'Hippo a refusé', message: 'Le corps ne respecte pas le contrat.' },
  ],
  [
    'an error without a word',
    refused(500, null),
    { title: 'Hippo a refusé', message: 'Le serveur a refusé ce changement (HTTP 500).' },
  ],
])('%s', (_name, outcome, expected) => {
  expect(arrangeAlertOf(outcome)).toEqual(expected);
});
