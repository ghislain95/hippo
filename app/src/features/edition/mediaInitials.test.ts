// The initial of a medium on a line of the edition (edition-redesign design D12): its first word
// but an article, so that « Le Phare », « La Dune » and « L'Écho » are told apart.
import { initialOf } from './MediaInitials';

test.each([
  ['Octet', 'O'],
  ['Le Phare', 'P'],
  ['La Dune', 'D'],
  ['Les Échos du port', 'É'],
  ["L'Écho", 'É'],
  ['L’Arbre', 'A'],
  ['The Harbour', 'H'],
  ['le monde des ports', 'M'],
  ['24 Heures', '2'],
  ['Lexique', 'L'],
  ['Le', 'L'],
  ['« Octet »', 'O'],
])('« %s » is « %s »', (media, initial) => {
  expect(initialOf(media)).toBe(initial);
});
