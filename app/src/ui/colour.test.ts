import { CATEGORY_PALETTE } from '@/ui/categoryPalette';
import { categoryColour, categoryFill, contrast, notedGround, tint, tintedCard } from '@/ui/colour';

import tokens from './theme/tokens.json';

const DARK_SURFACE = tokens.colors.dark.surface;
const WHITE = '#FFFFFF';
const INK = tokens.colors.light.text;

/** Colours from every part of the cube, its corners included: the extremes of any tint. */
const STEPS = ['00', '40', '80', 'C0', 'FF'];
const COLOURS = STEPS.flatMap((r) => STEPS.flatMap((g) => STEPS.map((b) => `#${r}${g}${b}`)));

describe('A category colour is checked before it is drawn', () => {
  test.each(['#3A5BC7', '#3a5bc7'])('%s is a colour', (colour) => {
    expect(categoryColour(colour, 'light', '#000000')).toBe('#3A5BC7');
  });

  test.each(['', 'red', '#FFF', '#3A5BC7FF', 'rgb(1,2,3)', '#3A5BCG', null, undefined])(
    '%p falls back, in both themes, and is filled as an item without category',
    (colour) => {
      expect(categoryColour(colour, 'light', '#000000')).toBe('#000000');
      expect(categoryColour(colour, 'dark', '#8FA8FF')).toBe('#8FA8FF');
      expect(categoryFill(colour)).toEqual({
        fill: tokens.colors.light.accent,
        on: WHITE,
        curves: INK,
      });
    },
  );
});

describe('A category colour is drawn in the shade of the theme', () => {
  test.each([
    ['#3F71D3', '#34587C', '#8FB3D6'],
    ['#895FC9', '#5E4B7D', '#B6A4D9'],
    ['#088187', '#2F6F6D', '#7DBDB8'],
    ['#667789', '#53636F', '#A3B1BC'],
    ['#946F04', '#86661B', '#D9B25F'],
    ['#BC5805', '#96562A', '#DDA06B'],
    ['#32851B', '#4B6A3B', '#A0C08B'],
    ['#AD52A7', '#7C3E5B', '#D79AB6'],
    ['#C64955', '#B0492F', '#EE8C70'],
    ['#bc5805', '#96562A', '#DDA06B'],
  ])('%s is drawn %s in the light theme and %s in the dark one', (stored, light, dark) => {
    expect(categoryColour(stored, 'light', '#000000')).toBe(light);
    expect(categoryColour(stored, 'dark', '#000000')).toBe(dark);
  });

  test.each([
    ['#3A5BC7', '#758CD8'],
    ['#000000', '#8C8C8C'],
    ['#1C1C1E', '#8E8E8F'],
    ['#b3366b', '#CA7297'],
  ])('%s, outside the palette, is lightened to %s in the dark theme', (colour, lightened) => {
    expect(categoryColour(colour, 'dark', '#8FA8FF')).toBe(lightened);
    expect(contrast(lightened, DARK_SURFACE)).toBeGreaterThanOrEqual(4.5);
  });

  test.each([
    ['#FFFF00', '#737300'],
    ['#FFFFFF', '#737373'],
    ['#c2571a', '#B85319'],
    ['#FF0000', '#E60000'],
  ])('%s, outside the palette, is darkened to %s in the light theme', (colour, darkened) => {
    expect(categoryColour(colour, 'light', '#000000')).toBe(darkened);
    expect(contrast(darkened, WHITE)).toBeGreaterThanOrEqual(4.5);
  });

  test('A colour already readable in the dark theme is kept', () => {
    expect(categoryColour('#FFFF00', 'dark', '#8FA8FF')).toBe('#FFFF00');
  });

  test('A colour already readable in the light theme is kept', () => {
    expect(categoryColour('#3A5BC7', 'light', '#000000')).toBe('#3A5BC7');
  });

  test('any colour outside the palette reaches 4.5:1 on the surface of the theme', () => {
    for (const any of COLOURS) {
      for (const scheme of ['light', 'dark'] as const) {
        const drawn = categoryColour(any, scheme, '#8FA8FF');
        expect(contrast(drawn, tokens.colors[scheme].surface)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  test('Every filled surface carries a readable text', () => {
    for (const { name, stored } of CATEGORY_PALETTE) {
      const { fill, on } = categoryFill(stored);
      expect(on).toBe(name === 'Ocre' ? INK : WHITE);
      expect(contrast(on, fill)).toBeGreaterThanOrEqual(4.5);
    }
    // Any other colour, then an item without category.
    for (const any of [...COLOURS, null]) {
      const { fill, on } = categoryFill(any);
      expect(on).toBe(WHITE);
      expect(contrast(on, fill)).toBeGreaterThanOrEqual(4.5);
    }
  });

  test('a filled surface is the light mark, but for the ochre', () => {
    expect(categoryFill('#bc5805')).toEqual({ fill: '#96562A', on: WHITE, curves: INK });
    expect(categoryFill('#946F04')).toEqual({ fill: '#C89B3C', on: INK, curves: WHITE });
    expect(categoryFill('#FFFF00')).toEqual({ fill: '#737300', on: WHITE, curves: INK });
  });
});

describe('The colours of the theme are readable', () => {
  test('Any tinted surface keeps its texts readable', () => {
    for (const { surface, textMuted, accent, text } of [tokens.colors.light, tokens.colors.dark]) {
      for (const any of COLOURS) {
        const tinted = tint(any, surface);
        for (const colour of [textMuted, accent, text]) {
          expect(contrast(colour, tinted)).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
  });
});

describe('What the user adds to a fiche is on ochre', () => {
  test.each([
    ['light', '#ECE1C8'],
    ['dark', '#383325'],
  ] as const)('seen on the page, its text readable, in %s', (scheme, ground) => {
    const { background, text } = tokens.colors[scheme];

    expect(notedGround(background)).toBe(ground);
    expect(contrast(ground, background)).toBeGreaterThanOrEqual(1.15);
    expect(contrast(text, ground)).toBeGreaterThanOrEqual(4.5);
  });
});

describe('What the AI answers to a note is on a card of its colour', () => {
  test.each([
    ['Vert', 'light', { ground: '#F1F3EF', edge: '#B7C3B1' }],
    ['Vert', 'dark', { ground: '#273033', edge: '#516251' }],
    ['Violet', 'light', { ground: '#F2F1F5', edge: '#BFB7CB' }],
    ['Violet', 'dark', { ground: '#282D39', edge: '#5A5771' }],
  ] as const)('%s, in %s: told from the other cards, its texts readable', (name, scheme, card) => {
    const { surface, text, textMuted, accent, danger } = tokens.colors[scheme];

    expect(tintedCard(name, scheme)).toEqual(card);
    expect(contrast(card.edge, surface)).toBeGreaterThanOrEqual(1.5);
    for (const colour of [text, textMuted, accent, danger]) {
      expect(contrast(colour, card.ground)).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe('A tint keeps its texts readable', () => {
  test('a tint never goes beyond its limit', () => {
    expect(tint('#000000', '#FFFFFF', 1)).toBe(tint('#000000', '#FFFFFF'));
    expect(tint('#3A5BC7', '#FFFFFF', 0)).toBe('#FFFFFF');
  });

  test.each(['light', 'dark'] as const)('the badges on the surface, in %s', (scheme) => {
    const { surface, warning, danger, textMuted } = tokens.colors[scheme];
    for (const colour of [warning, danger, textMuted]) {
      expect(contrast(colour, surface)).toBeGreaterThanOrEqual(4.5);
    }
  });
});
