// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The game
// moves between four screens: title, play, paused and game over. On the title screen the
// autopilot plays a demo game behind the rules panel.
// ?seed=N fixes the dealt letters. ?shot=start|play|clear|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP, GRID_X, GRID_Y, CELL, GAP, COLS } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_CLEAR, EVENT_LAND, EVENT_LEVEL, EVENT_OVER, EVENT_SWAP } from './world.js';
import { ACTION_CONFIRM, ACTION_DROP, ACTION_MUTE, ACTION_PAUSE, ACTION_SWAP, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const input = createInput(canvas);
const renderer = createRenderer(canvas, input);

let muted = false;
const audio = createAudio(() => muted);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

/** The grid column a canvas point falls in, or null when the click missed the grid. */
function pointToColumn(point) {
  if (!point) return null;
  const relX = point.x - GRID_X;
  const relY = point.y - GRID_Y;
  if (relX < 0 || relY < 0 || relY > 11 * (CELL + GAP)) return null;
  const col = Math.floor(relX / (CELL + GAP));
  if (col < 0 || col >= COLS) return null;
  const within = relX - col * (CELL + GAP);
  if (within > CELL) return null;
  return col;
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let pendingDrop = false;
  let pendingSwap = false;
  let clickTarget = null;

  // Screen readers (and anyone watching the page's text) hear the screen changes and each word.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    pendingDrop = false;
    pendingSwap = false;
    clickTarget = null;
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Steer the falling letters to spell words.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    audio.over();
    announce(`Game over. Score ${world.state.score}. Best ${best}. ${world.state.wordsFound} words found.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      muted = !muted;
      announce(muted ? 'Muted.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    if (actions & ACTION_DROP) pendingDrop = true;
    if (actions & ACTION_SWAP) pendingSwap = true;
    const clicked = pointToColumn(input.takeClick());
    if (clicked !== null) {
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER) startGame();
      else clickTarget = clicked;
    }
  }

  function playStep() {
    const tile = world.state.falling;
    if (tile && clickTarget !== null && tile.col === clickTarget) clickTarget = null;
    const stepInput = {
      dir: input.direction(),
      softDrop: input.softDrop(),
      hardDrop: pendingDrop,
      swap: pendingSwap,
      clickCol: clickTarget,
    };
    pendingDrop = false;
    pendingSwap = false;
    const events = world.step(STEP, stepInput, 'play');
    if (events & EVENT_LAND) audio.land();
    if (events & EVENT_SWAP) audio.swap();
    if (events & EVENT_CLEAR) {
      const flash = world.state.flash;
      const longest = flash ? Math.max(...flash.words.map((w) => w.text.length)) : 3;
      audio.clear(longest);
      announce(`${flash.words.map((w) => w.text).join(' and ')}! Plus ${flash.points} points.`);
    }
    if (events & EVENT_LEVEL) {
      audio.level();
      announce(`Level ${world.state.level}. The letters fall faster now.`);
    }
    if (events & EVENT_OVER || world.state.over) endGame();
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, {}, 'demo');
      if (world.state.over) world.reset();
      return;
    }
    playStep();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best);
  }

  // Leaving the tab pauses a running game rather than letting letters fall unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('DROPWORD. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
