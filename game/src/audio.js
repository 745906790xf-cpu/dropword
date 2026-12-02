// Tiny synthesised sounds for DROPWORD: no audio files, no network, just the Web Audio API
// playing short oscillator blips. Created lazily on the first user gesture (browsers block
// audio before one) and silent when muted or unavailable.
/** Make the sound player; `muted()` reads the current mute flag each call. */
export function createAudio(muted) {
  let context = null;

  function ensure() {
    if (context) return context;
    try {
      const AudioContext = window.AudioContext ?? window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
    } catch {
      return null;
    }
    return context;
  }

  /** Play one note: a sine blip that slides from `from` Hz to `to` Hz over `seconds`. */
  function blip(from, to, seconds, volume, when = 0) {
    if (muted()) return;
    const audio = ensure();
    if (!audio) return;
    try {
      if (audio.state === 'suspended') void audio.resume();
      const start = audio.currentTime + when;
      const oscillator = audio.createOscillator();
      const gain = audio.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(from, start);
      oscillator.frequency.exponentialRampToValueAtTime(Math.max(to, 1), start + seconds);
      gain.gain.setValueAtTime(volume, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
      oscillator.connect(gain);
      gain.connect(audio.destination);
      oscillator.start(start);
      oscillator.stop(start + seconds + 0.02);
    } catch {
      // Sound is garnish: a failure here never stops the game.
    }
  }

  return {
    /** A tile nudges sideways. */
    move() { blip(520, 480, 0.05, 0.05); },
    /** A tile locks into the grid. */
    land() { blip(220, 140, 0.08, 0.12); },
    /** A word clears: a rising arpeggio, one note per letter of the longest word. */
    clear(letters) {
      const notes = [523, 659, 784, 1047, 1319];
      const count = Math.min(Math.max(letters, 3), 5);
      for (let index = 0; index < count; index += 1) blip(notes[index], notes[index], 0.12, 0.12, index * 0.07);
    },
    /** The level goes up. */
    level() { blip(392, 392, 0.1, 0.12); blip(523, 523, 0.1, 0.12, 0.09); blip(659, 784, 0.16, 0.12, 0.18); },
    /** The letter is swapped for a new one. */
    swap() { blip(700, 900, 0.07, 0.08); },
    /** The game ends. */
    over() { blip(392, 392, 0.16, 0.12); blip(330, 330, 0.16, 0.12, 0.15); blip(262, 196, 0.3, 0.12, 0.3); },
  };
}
