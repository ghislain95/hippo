import type { components } from '@/api/schema.gen';

import type { IconName } from './Icon';

/** The icons the contract holds. A newer server may send one this version does not know. */
export type CategoryIconKey = components['schemas']['CategoryIcon'];

/**
 * The icons of categories (RG-130, category-icons design D1), in the order of the contract and of
 * the picker: each key with the name VoiceOver reads in the picker and the SF Symbol drawn. A key
 * added to the contract does not compile until it is here.
 */
export const CATEGORY_ICONS: Record<CategoryIconKey, { name: string; symbol: IconName }> = {
  // Default
  folder: { name: 'Dossier', symbol: 'folder' },
  // Home
  house: { name: 'Maison', symbol: 'house' },
  sofa: { name: 'Canapé', symbol: 'sofa' },
  washing_machine: { name: 'Lave-linge', symbol: 'washer' },
  key: { name: 'Clé', symbol: 'key' },
  bubbles: { name: 'Bulles', symbol: 'bubbles.and.sparkles' },
  // Food
  cutlery: { name: 'Couverts', symbol: 'fork.knife' },
  cup: { name: 'Tasse', symbol: 'cup.and.saucer' },
  carrot: { name: 'Carotte', symbol: 'carrot' },
  wine_glass: { name: 'Verre à pied', symbol: 'wineglass' },
  // Health, sport
  heart: { name: 'Cœur', symbol: 'heart' },
  medical_kit: { name: 'Trousse de soins', symbol: 'cross.case' },
  pills: { name: 'Médicaments', symbol: 'pills' },
  running: { name: 'Course à pied', symbol: 'figure.run' },
  dumbbell: { name: 'Haltère', symbol: 'dumbbell' },
  ball: { name: 'Ballon', symbol: 'soccerball' },
  bicycle: { name: 'Vélo', symbol: 'bicycle' },
  trophy: { name: 'Trophée', symbol: 'trophy' },
  // Money, work
  credit_card: { name: 'Carte bancaire', symbol: 'creditcard' },
  banknote: { name: 'Billet de banque', symbol: 'banknote' },
  chart: { name: 'Courbe', symbol: 'chart.line.uptrend.xyaxis' },
  briefcase: { name: 'Mallette', symbol: 'briefcase' },
  building: { name: 'Immeuble', symbol: 'building.2' },
  newspaper: { name: 'Journal', symbol: 'newspaper' },
  // People
  person: { name: 'Personne', symbol: 'person.crop.circle' },
  people: { name: 'Deux personnes', symbol: 'person.2' },
  family: { name: 'Famille', symbol: 'figure.2.and.child.holdinghands' },
  gift: { name: 'Cadeau', symbol: 'gift' },
  // Culture
  theatre_masks: { name: 'Masques de théâtre', symbol: 'theatermasks' },
  paint_palette: { name: 'Palette de peintre', symbol: 'paintpalette' },
  music_note: { name: 'Note de musique', symbol: 'music.note' },
  headphones: { name: 'Casque audio', symbol: 'headphones' },
  film: { name: 'Pellicule', symbol: 'film' },
  television: { name: 'Télévision', symbol: 'tv' },
  book: { name: 'Livre', symbol: 'book' },
  books: { name: 'Rangée de livres', symbol: 'books.vertical' },
  camera: { name: 'Appareil photo', symbol: 'camera' },
  photo: { name: 'Photo', symbol: 'photo' },
  // Nature, animals
  leaf: { name: 'Feuille', symbol: 'leaf' },
  tree: { name: 'Arbre', symbol: 'tree' },
  mountain: { name: 'Montagne', symbol: 'mountain.2' },
  sun: { name: 'Soleil', symbol: 'sun.max' },
  water_drop: { name: "Goutte d'eau", symbol: 'drop' },
  paw: { name: 'Patte', symbol: 'pawprint' },
  bird: { name: 'Oiseau', symbol: 'bird' },
  // Travel, transport
  airplane: { name: 'Avion', symbol: 'airplane' },
  map: { name: 'Carte', symbol: 'map' },
  map_pin: { name: 'Repère de carte', symbol: 'mappin.and.ellipse' },
  suitcase: { name: 'Valise', symbol: 'suitcase' },
  tent: { name: 'Tente', symbol: 'tent' },
  globe: { name: 'Globe', symbol: 'globe' },
  car: { name: 'Voiture', symbol: 'car' },
  train: { name: 'Train', symbol: 'tram' },
  boat: { name: 'Bateau', symbol: 'ferry' },
  // Shopping
  cart: { name: 'Chariot', symbol: 'cart' },
  clothes: { name: 'Vêtement', symbol: 'tshirt' },
  // School, science
  graduation_cap: { name: 'Coiffe de diplômé', symbol: 'graduationcap' },
  pencil: { name: 'Crayon', symbol: 'pencil' },
  atom: { name: 'Atome', symbol: 'atom' },
  test_tube: { name: 'Éprouvette', symbol: 'testtube.2' },
  // Tech
  computer: { name: 'Ordinateur', symbol: 'desktopcomputer' },
  code: { name: 'Code', symbol: 'chevron.left.forwardslash.chevron.right' },
  smartphone: { name: 'Téléphone', symbol: 'iphone' },
  database: { name: 'Base de données', symbol: 'cylinder.split.1x2' },
  server: { name: 'Serveur', symbol: 'server.rack' },
  cloud: { name: 'Nuage', symbol: 'cloud' },
  hard_drive: { name: 'Disque dur', symbol: 'externaldrive' },
  package: { name: 'Colis', symbol: 'shippingbox' },
  cycle: { name: 'Flèches en boucle', symbol: 'arrow.triangle.2.circlepath' },
  layers: { name: 'Couches', symbol: 'square.stack.3d.up' },
  sparkles: { name: 'Étincelles', symbol: 'sparkles' },
  magic_wand: { name: 'Baguette magique', symbol: 'wand.and.stars' },
  brain: { name: 'Cerveau', symbol: 'brain' },
  game_controller: { name: 'Manette de jeu', symbol: 'gamecontroller' },
  // Tools, security
  hammer: { name: 'Marteau', symbol: 'hammer' },
  tools: { name: 'Outils', symbol: 'wrench.and.screwdriver' },
  gear: { name: 'Engrenage', symbol: 'gearshape' },
  scissors: { name: 'Ciseaux', symbol: 'scissors' },
  lock: { name: 'Cadenas', symbol: 'lock' },
  shield: { name: 'Bouclier', symbol: 'shield' },
  // Ideas
  light_bulb: { name: 'Ampoule', symbol: 'lightbulb' },
  star: { name: 'Étoile', symbol: 'star' },
  puzzle: { name: 'Pièce de puzzle', symbol: 'puzzlepiece' },
};

const SYMBOLS = new Map<string, IconName>(
  Object.entries(CATEGORY_ICONS).map(([key, { symbol }]) => [key, symbol]),
);

/** The symbol of an icon; the folder for a key this version does not know. */
export function symbolOf(key: string): IconName {
  return SYMBOLS.get(key) ?? CATEGORY_ICONS.folder.symbol;
}
