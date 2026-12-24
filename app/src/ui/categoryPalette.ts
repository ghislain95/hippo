/** What a colour of the palette is drawn in, each as `#RRGGBB` in upper case. */
export type Shades = {
  /** The mark, in the light theme: ≥ 5.3:1 on its surface. */
  light: string;
  /** The mark, in the dark theme: ≥ 6.5:1 on its surface. */
  dark: string;
  /** A filled surface, where it is not `light`: too light for white, it carries ink. */
  fill?: string;
};

/**
 * The category palette: one swatch for each of the nine starting categories that carry a colour,
 * Tech (the blue, which Dev inherits), IA, Infra & DevOps, Actus, Maison & quotidien, Cuisine,
 * Plantes, Jeux vidéo, Voyages & sorties. `stored` is what the server holds and what is sent and
 * compared, chosen by Ghislain on 7 December 2026: it never changes, or the categories stored would
 * leave the palette. It is never drawn: `categoryColour` and `categoryFill` give its shades, the
 * nearest tones of the art direction (art-direction design D4). Decorative: the name of a category
 * is always written beside its colour.
 */
export const CATEGORY_PALETTE = [
  { name: 'Bleu', stored: '#3F71D3', light: '#34587C', dark: '#8FB3D6' },
  { name: 'Violet', stored: '#895FC9', light: '#5E4B7D', dark: '#B6A4D9' },
  { name: 'Bleu canard', stored: '#088187', light: '#2F6F6D', dark: '#7DBDB8' },
  { name: 'Ardoise', stored: '#667789', light: '#53636F', dark: '#A3B1BC' },
  { name: 'Ocre', stored: '#946F04', light: '#86661B', dark: '#D9B25F', fill: '#C89B3C' },
  { name: 'Orange', stored: '#BC5805', light: '#96562A', dark: '#DDA06B' },
  { name: 'Vert', stored: '#32851B', light: '#4B6A3B', dark: '#A0C08B' },
  { name: 'Orchidée', stored: '#AD52A7', light: '#7C3E5B', dark: '#D79AB6' },
  { name: 'Corail', stored: '#C64955', light: '#B0492F', dark: '#EE8C70' },
] as const satisfies readonly ({ name: string; stored: string } & Shades)[];
