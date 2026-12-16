/**
 * The category palette chosen by Ghislain on 7 December 2026: one swatch for each of the nine
 * starting categories that carry a colour, Tech (the blue, which Dev inherits), IA, Infra & DevOps,
 * Actus, Maison & quotidien, Cuisine, Plantes, Jeux vidéo, Voyages & sorties. The server stores the
 * light colour only; the app draws the dark one in the dark theme (`categoryColour`). Light ≥ 4.6:1
 * on the light surface, dark ≈ 7:1 on the dark surface. Decorative: a category's name is always
 * written beside its colour.
 */
export const CATEGORY_PALETTE = [
  { name: 'Bleu', light: '#3F71D3', dark: '#7BA7F8' },
  { name: 'Violet', light: '#895FC9', dark: '#B797EF' },
  { name: 'Bleu canard', light: '#088187', dark: '#0DB9C0' },
  { name: 'Ardoise', light: '#667789', dark: '#9AA8B8' },
  { name: 'Ocre', light: '#946F04', dark: '#CCA13A' },
  { name: 'Orange', light: '#BC5805', dark: '#EA915D' },
  { name: 'Vert', light: '#32851B', dark: '#76B668' },
  { name: 'Orchidée', light: '#AD52A7', dark: '#D98DD2' },
  { name: 'Corail', light: '#C64955', dark: '#F1888D' },
] as const;
