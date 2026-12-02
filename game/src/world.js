// DROPWORD's rules: one letter falls at a time onto an 8 by 11 grid. Steer it, drop it, and
// when a whole row or column spells a real English word the run clears and scores. Words read
// across left to right, and down or up a column (letters stack upward, so a column built from
// the floor reads bottom-up). A cleared word's neighbours fall, which can chain more words.
import {
  COLS, ROWS, MIN_WORD, FALL_START, FALL_FACTOR, FALL_MIN, LEVEL_POINTS,
  SWAPS_START, CLEAR_FLASH, LETTER_VALUES, LETTER_BAG,
} from './config.js';
import { isWord, isPrefix } from './words.js';
import { pick } from './random.js';

export const EVENT_CLEAR = 1;
export const EVENT_LEVEL = 2;
export const EVENT_OVER = 4;
export const EVENT_LAND = 8;
export const EVENT_SWAP = 16;

const SPAWN_ORDER = [3, 4, 2, 5, 1, 6, 0, 7];

/** One letter tile: its letter and its Scrabble-style value. */
function makeLetter(random) {
  const letter = pick(random, LETTER_BAG);
  return { letter, value: LETTER_VALUES[letter] };
}

/** The row a tile dropped in `column` would land on, or -1 when the column is full. */
function landingRow(grid, column) {
  for (let row = ROWS - 1; row >= 0; row -= 1) {
    if (!grid[row][column]) return row;
  }
  return -1;
}

/** The letters stacked in a column from the floor upward, as one string. */
function columnStack(grid, column) {
  let letters = '';
  for (let row = ROWS - 1; row >= 0; row -= 1) {
    const tile = grid[row][column];
    if (!tile) break;
    letters += tile.letter;
  }
  return letters;
}

/**
 * Every word on the grid right now: each maximal run of 3 or more tiles that spells a word,
 * read across left to right, or down or up a column. A run that spells a word in both column
 * directions counts once.
 */
export function findWords(grid) {
  const found = [];
  const seen = new Set();
  function add(cells, text) {
    const key = cells.map(([r, c]) => `${r},${c}`).join('|');
    if (seen.has(key)) return;
    seen.add(key);
    found.push({ cells, text });
  }
  for (let row = 0; row < ROWS; row += 1) {
    let col = 0;
    while (col < COLS) {
      if (!grid[row][col]) { col += 1; continue; }
      let end = col;
      while (end + 1 < COLS && grid[row][end + 1]) end += 1;
      if (end - col + 1 >= MIN_WORD) {
        const cells = [];
        let text = '';
        for (let c = col; c <= end; c += 1) { cells.push([row, c]); text += grid[row][c].letter; }
        if (isWord(text)) add(cells, text);
      }
      col = end + 1;
    }
  }
  for (let col = 0; col < COLS; col += 1) {
    let row = 0;
    while (row < ROWS) {
      if (!grid[row][col]) { row += 1; continue; }
      let end = row;
      while (end + 1 < ROWS && grid[end + 1][col]) end += 1;
      if (end - row + 1 >= MIN_WORD) {
        const down = [];
        const up = [];
        let textDown = '';
        let textUp = '';
        for (let r = row; r <= end; r += 1) { down.push([r, col]); textDown += grid[r][col].letter; }
        for (let r = end; r >= row; r -= 1) { up.push([r, col]); textUp += grid[r][col].letter; }
        if (isWord(textDown)) add(down, textDown);
        else if (isWord(textUp)) add(up, textUp);
      }
      row = end + 1;
    }
  }
  return found;
}

/** The fall interval at a level, in seconds per row. */
export function fallInterval(level) {
  return Math.max(FALL_MIN, FALL_START * Math.pow(FALL_FACTOR, level - 1));
}

/** A fresh world: an empty grid, the first tile falling, the next one previewed. */
export function createWorld(random) {
  const state = {
    grid: [],
    falling: null,
    next: null,
    score: 0,
    level: 1,
    swaps: SWAPS_START,
    wordsFound: 0,
    longestWord: '',
    lastWords: [],
    flash: null,
    chain: 0,
    over: false,
    fallTimer: 0,
    moveTimer: 0,
    tilesDropped: 0,
    /** The doomed autopilot's column for the current tile: picked once per tile, so the */
    /** tile actually travels there instead of chasing a new random column every step. */
    doomTarget: null,
    doomTile: null,
  };

  function emptyGrid() {
    return Array.from({ length: ROWS }, () => Array(COLS).fill(null));
  }

  function spawn() {
    state.next = state.next ?? makeLetter(random);
    const letter = state.next;
    state.next = makeLetter(random);
    for (const col of SPAWN_ORDER) {
      if (!state.grid[0][col]) {
        state.falling = { ...letter, col, row: 0 };
        state.fallTimer = 0;
        state.moveTimer = 0;
        return true;
      }
    }
    state.falling = null;
    state.over = true;
    return false;
  }

  /** Score the words of one clear: letter values times length, times how many cleared at once. */
  function scoreWords(words, chain) {
    let points = 0;
    for (const word of words) {
      let base = 0;
      for (const [row, col] of word.cells) base += state.grid[row][col].value;
      points += base * word.text.length;
    }
    return points * words.length * chain;
  }

  /** Drop every tile above a gap straight down, column by column. */
  function applyGravity() {
    for (let col = 0; col < COLS; col += 1) {
      const stack = [];
      for (let row = ROWS - 1; row >= 0; row -= 1) {
        if (state.grid[row][col]) stack.push(state.grid[row][col]);
      }
      for (let row = ROWS - 1, index = 0; row >= 0; row -= 1, index += 1) {
        state.grid[row][col] = index < stack.length ? stack[index] : null;
      }
    }
  }

  /** Start the flash for `words`, or spawn the next tile when there are none. */
  function afterLock(words) {
    if (words.length === 0) {
      state.chain = 0;
      spawn();
      return 0;
    }
    state.chain += 1;
    const points = scoreWords(words, state.chain);
    state.score += points;
    state.wordsFound += words.length;
    for (const word of words) {
      if (word.text.length > state.longestWord.length) state.longestWord = word.text;
    }
    state.lastWords.unshift({ text: words.map((w) => w.text).join(' + '), points, chain: state.chain });
    state.lastWords = state.lastWords.slice(0, 4);
    const cells = new Set();
    for (const word of words) {
      for (const [row, col] of word.cells) cells.add(`${row},${col}`);
    }
    state.flash = { cells, words, points, timer: 0, duration: CLEAR_FLASH };
    const level = Math.floor(state.score / LEVEL_POINTS) + 1;
    let events = EVENT_CLEAR;
    if (level > state.level) {
      state.level = level;
      events |= EVENT_LEVEL;
    }
    return events;
  }

  /** Finish a flash: remove its tiles, let the rest fall, and look for chain words. */
  function finishFlash() {
    const flash = state.flash;
    state.flash = null;
    for (const key of flash.cells) {
      const [row, col] = key.split(',').map(Number);
      state.grid[row][col] = null;
    }
    applyGravity();
    return afterLock(findWords(state.grid));
  }

  function lockTile() {
    const tile = state.falling;
    state.grid[tile.row][tile.col] = { letter: tile.letter, value: tile.value };
    state.falling = null;
    state.tilesDropped += 1;
    return afterLock(findWords(state.grid));
  }

  function tryMove(delta) {
    const tile = state.falling;
    if (!tile) return false;
    const col = tile.col + delta;
    if (col < 0 || col >= COLS) return false;
    if (state.grid[tile.row][col]) return false;
    tile.col = col;
    return true;
  }

  function tryFall() {
    const tile = state.falling;
    if (!tile) return false;
    if (tile.row + 1 >= ROWS || state.grid[tile.row + 1][tile.col]) return false;
    tile.row += 1;
    return true;
  }

  function reset() {
    state.grid = emptyGrid();
    state.next = null;
    state.score = 0;
    state.level = 1;
    state.swaps = SWAPS_START;
    state.wordsFound = 0;
    state.longestWord = '';
    state.lastWords = [];
    state.flash = null;
    state.chain = 0;
    state.over = false;
    state.fallTimer = 0;
    state.moveTimer = 0;
    state.tilesDropped = 0;
    state.doomTarget = null;
    state.doomTile = null;
    spawn();
  }

  /**
   * Advance the world one fixed step. `input` is { dir, softDrop, hardDrop, swap, clickCol };
   * `mode` is 'play' (a person), 'demo' (the autopilot plays well, for the title screen) or
   * 'doomed' (the autopilot plays blind, so the game ends, for the end screenshot). Returns
   * the events that happened, as a bitmask.
   */
  function step(dt, input, mode = 'play') {
    if (state.over) return 0;
    if (state.flash) {
      state.flash.timer += dt;
      if (state.flash.timer >= state.flash.duration) return finishFlash();
      return 0;
    }
    if (!state.falling) {
      if (!spawn()) return EVENT_OVER;
      return 0;
    }
    if (mode !== 'play') {
      if (mode === 'doomed') {
        if (state.falling !== state.doomTile) {
          state.doomTile = state.falling;
          state.doomTarget = Math.floor(random() * COLS);
        }
        input = autopilot(state, random, true, state.doomTarget);
      } else {
        input = autopilot(state, random, false);
      }
    }
    let events = 0;
    if (input.swap && state.swaps > 0) {
      state.swaps -= 1;
      state.falling = { ...makeLetter(random), col: state.falling.col, row: state.falling.row };
      events |= EVENT_SWAP;
    }
    if (input.clickCol !== null && input.clickCol !== undefined) {
      input.dir = input.clickCol > state.falling.col ? 1 : input.clickCol < state.falling.col ? -1 : 0;
    }
    if (input.dir) {
      state.moveTimer -= dt;
      if (state.moveTimer <= 0) {
        if (tryMove(input.dir)) state.moveTimer = 0.11;
        else state.moveTimer = 0.05;
      }
    } else {
      state.moveTimer = 0;
    }
    if (input.hardDrop) {
      while (tryFall()) { /* fall to rest */ }
      return events | lockTile() | EVENT_LAND;
    }
    const interval = fallInterval(state.level) / (input.softDrop ? 3 : 1);
    state.fallTimer += dt;
    while (state.fallTimer >= interval) {
      state.fallTimer -= interval;
      if (!tryFall()) {
        return events | lockTile() | EVENT_LAND;
      }
    }
    return events;
  }

  reset();
  return { state, step, reset, findWords: () => findWords(state.grid) };
}

/**
 * The autopilot: pick the column where the falling letter does the most good — completing a
 * word first, then growing the longest word-prefix stack, then starting fresh in the emptiest
 * column — and hard-drop once the tile is over it. `doomed` ignores words entirely and drops
 * each letter in one fixed column (`doomTarget`, picked once per tile), so the grid fills and
 * the game ends.
 */
export function autopilot(state, random, doomed, doomTarget = 0) {
  const tile = state.falling;
  if (!tile) return { dir: 0, softDrop: false, hardDrop: false, swap: false, clickCol: null };
  let target = 0;
  if (doomed) {
    target = doomTarget;
  } else {
    let bestScore = -1;
    for (let col = 0; col < COLS; col += 1) {
      const row = landingRow(state.grid, col);
      if (row < 0) continue;
      // A vertical word: the column's stack from the floor, plus this letter on top.
      const stack = columnStack(state.grid, col);
      const grown = stack + tile.letter;
      let score = -1;
      if (isWord(grown)) score = 100 + grown.length;
      else if (isPrefix(grown)) score = 40 + grown.length;
      // A horizontal word: the row this tile would land in, with the letter in place.
      let across = '';
      for (let c = 0; c < COLS; c += 1) {
        const here = c === col ? tile : state.grid[row][c];
        across += here ? here.letter : ' ';
      }
      const run = runAround(across, col);
      if (run.length >= MIN_WORD && isWord(run)) score = Math.max(score, 100 + run.length);
      // Starting fresh in an empty column beats piling junk on a dead stack.
      if (score < 0) score = stack.length === 0 ? 10 - col * 0.1 : 1 - stack.length;
      // Prefer the emptiest column among equal scores, so the grid stays playable.
      score -= landingRow(state.grid, col) * 0.001;
      if (score > bestScore) { bestScore = score; target = col; }
    }
  }
  const dir = target > tile.col ? 1 : target < tile.col ? -1 : 0;
  return { dir, softDrop: false, hardDrop: dir === 0, swap: false, clickCol: null };
}

/** The contiguous run of letters in `row` around `col` (spaces are gaps). */
function runAround(row, col) {
  let start = col;
  while (start > 0 && row[start - 1] !== ' ') start -= 1;
  let end = col;
  while (end + 1 < row.length && row[end + 1] !== ' ') end += 1;
  return row.slice(start, end + 1);
}
