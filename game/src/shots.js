// The screenshot scenes behind ?shot=start|play|clear|end. Each one plays the real rules
// forward from a fresh world for a fixed time, steered by the world's own autopilot, so the
// frame is what a short game really looks like and the same seed always gives the same frame:
// the title screen over a demo game, a round in progress, the flash of a word clearing, and
// the end of a game the blind autopilot lost.
import { STEP } from './config.js';
import { EVENT_CLEAR, EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 5;
const PLAY_SECONDS = 20;
const CLEAR_LIMIT_SECONDS = 240;
const END_LIMIT_SECONDS = 600;

/**
 * Set `world` to the named scene and return the screen to draw over it and the best score to
 * show. Any other name stages the title screen.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'clear' && name !== 'end') {
    for (let index = 0; index < START_SECONDS / STEP; index += 1) world.step(STEP, {}, 'demo');
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'clear') {
    for (let index = 0; index < CLEAR_LIMIT_SECONDS / STEP; index += 1) {
      const events = world.step(STEP, {}, 'demo');
      if (events & EVENT_CLEAR) return { screen: SCREEN_PLAY, best: world.state.score };
      if (events & EVENT_OVER) break;
    }
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  const limit = name === 'end' ? END_LIMIT_SECONDS : PLAY_SECONDS;
  const mode = name === 'end' ? 'doomed' : 'demo';
  for (let index = 0; index < limit / STEP; index += 1) {
    if (world.step(STEP, {}, mode) & EVENT_OVER) break;
  }
  const over = world.state.over;
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
}
