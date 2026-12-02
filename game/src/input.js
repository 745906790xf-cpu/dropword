// Keyboard and mouse input for DROPWORD. Keys are read as actions each frame (held keys
// repeat through the browser's own key repeat for left/right/down); a click on the grid steers
// the falling tile toward that column, and the on-screen buttons below the grid work by mouse
// alone. The canvas reports its button rectangles back to the renderer through `buttons`.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;
export const ACTION_SWAP = 8;
export const ACTION_DROP = 16;

/** The actions the loop reads from the keyboard each frame. */
export function createInput(canvas) {
  let direction = 0;
  let softDrop = false;
  let actions = 0;
  /** The column a click asked the tile to slide toward, or null. */
  let clickColumn = null;
  /** Button rectangles the renderer registers, by action name. */
  const buttons = new Map();

  function press(event) {
    const key = event.key;
    if (key === 'ArrowLeft' || key === 'a' || key === 'A') { direction = -1; event.preventDefault(); }
    else if (key === 'ArrowRight' || key === 'd' || key === 'D') { direction = 1; event.preventDefault(); }
    else if (key === 'ArrowDown' || key === 's' || key === 'S') { softDrop = true; event.preventDefault(); }
    else if (key === ' ') { actions |= ACTION_DROP; event.preventDefault(); }
    else if (key === 'Enter') { actions |= ACTION_CONFIRM; event.preventDefault(); }
    else if (key === 'p' || key === 'P' || key === 'Escape') { actions |= ACTION_PAUSE; }
    else if (key === 'm' || key === 'M') { actions |= ACTION_MUTE; }
    else if (key === 'x' || key === 'X') { actions |= ACTION_SWAP; }
  }

  function release(event) {
    const key = event.key;
    if ((key === 'ArrowLeft' || key === 'a' || key === 'A') && direction === -1) direction = 0;
    else if ((key === 'ArrowRight' || key === 'd' || key === 'D') && direction === 1) direction = 0;
    else if (key === 'ArrowDown' || key === 's' || key === 'S') softDrop = false;
  }

  function canvasPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * (canvas.width / rect.width),
      y: (event.clientY - rect.top) * (canvas.height / rect.height),
    };
  }

  function click(event) {
    const point = canvasPoint(event);
    for (const [name, rect] of buttons) {
      if (point.x >= rect.x && point.x <= rect.x + rect.w && point.y >= rect.y && point.y <= rect.y + rect.h) {
        if (name === 'left') direction = -1;
        else if (name === 'right') direction = 1;
        else if (name === 'drop') actions |= ACTION_DROP;
        else if (name === 'swap') actions |= ACTION_SWAP;
        else if (name === 'confirm') actions |= ACTION_CONFIRM;
        else if (name === 'pause') actions |= ACTION_PAUSE;
        return;
      }
    }
    clickColumn = point;
  }

  window.addEventListener('keydown', press);
  window.addEventListener('keyup', release);
  canvas.addEventListener('pointerdown', click);

  return {
    /** The held horizontal direction: -1, 0 or 1. */
    direction() { return direction; },
    /** Whether the down key is held for a soft drop. */
    softDrop() { return softDrop; },
    /** The column a click pointed at, as a canvas point (the world turns it into a column). */
    takeClick() {
      const point = clickColumn;
      clickColumn = null;
      return point;
    },
    /** One-shot actions since the last read; the bits are cleared on read. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** The renderer registers a clickable button rectangle under a name. */
    setButton(name, rect) { buttons.set(name, rect); },
    /** The renderer clears the buttons when a screen stops showing them. */
    clearButtons() { buttons.clear(); },
  };
}
