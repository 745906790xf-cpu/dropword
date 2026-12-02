// Tuning, palette and the letter economy for DROPWORD: letters fall one at a time onto an
// 8 by 11 grid; a whole row or column that spells a real English word clears and scores.
export const COLS = 8;
export const ROWS = 11;
export const MIN_WORD = 3;
export const STEP = 1 / 60;
export const BEST_KEY = 'dropword-best';

/** Fall interval (seconds per row) at level 1, and how much faster each level gets. */
export const FALL_START = 0.62;
export const FALL_FACTOR = 0.92;
export const FALL_MIN = 0.16;
/** Points that carry the game one level up. */
export const LEVEL_POINTS = 120;
/** How many letter swaps a game starts with. */
export const SWAPS_START = 3;
/** How long a cleared word flashes before its tiles leave (seconds). */
export const CLEAR_FLASH = 0.65;

/** Scrabble-style letter values: rare letters pay more. */
export const LETTER_VALUES = {
  A: 1, B: 3, C: 3, D: 2, E: 1, F: 4, G: 2, H: 4, I: 1, J: 8, K: 5, L: 1, M: 3,
  N: 1, O: 1, P: 3, Q: 10, R: 1, S: 1, T: 1, U: 1, V: 4, W: 4, X: 8, Y: 4, Z: 10,
};

/**
 * How often each letter falls, roughly the frequency of letters in English words, so common
 * letters come often and rare ones feel like a find. The bag is drawn with replacement.
 */
export const LETTER_BAG =
  'AAAAAAAAABBCCDDDDEEEEEEEEEEEEFFGGGHHIIIIIIIIIJKLLLLMMNNNNNNOOOOOOOOPPQRRRRRRSSSSTTTTTTUUUUVVWWXYYZ';

/** Canvas size in logical pixels; the page scales it to the window. */
export const VIEW_W = 1280;
export const VIEW_H = 720;

/** The grid's top-left corner and cell size on the canvas. */
export const GRID_X = 300;
export const GRID_Y = 56;
export const CELL = 56;
export const GAP = 4;

/** The side panel's geometry on the canvas. */
export const PANEL_X = 800;
export const PANEL_W = 400;

export const PALETTE = {
  bg: '#10131a',
  bg2: '#171c28',
  grid: '#1d2334',
  gridLine: '#2a3247',
  panel: '#181d2b',
  panelEdge: '#2c3550',
  text: '#eef1f8',
  dim: '#9aa5bd',
  faint: '#6b7690',
  accent: '#ffd166',
  accent2: '#6ee7b7',
  danger: '#ff6b6b',
  tile: '#f4ead8',
  tileEdge: '#c9b98f',
  tileText: '#232838',
  valueText: '#8a6d2f',
  flash: '#ffe9a8',
  ghost: '#3a4360',
  button: '#232a3d',
  buttonEdge: '#3a4560',
};
