// DROPWORD — the entry point for the make.fun word-game bounty (Node 22, standard library only).
//
// The game itself is plain static files under game/: index.html plus ES modules, no
// libraries and no network requests, so it plays offline in a desktop browser. This
// program hands it in: it copies game/ and screenshots/ from beside this file into
// the output directory and writes dossier.json there, the summary the judge reads,
// using the vendored make.fun game library.
//
// To play it locally, run `node serve.ts` and open http://localhost:8080.
// Away from the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   MAKEFUN_OUTPUT_DIR=out node main.ts   # after mkdir -p out

import { cpSync, mkdirSync, existsSync, writeFileSync } from 'node:fs';
import { join as joinPath } from 'node:path';
import { fileURLToPath as urlToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

// Where this file lives, and where the handed-in copy goes.
const entryDir = urlToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps. text_max_bytes shapes the dossier's own bytes; the rest refuse
// an entry the scorer would refuse: at most 4 screenshots, each at most 256 KiB;
// at most 993 files in game/ totalling 48 MiB; no path under game/ over 1000 bytes.
const limits: DossierCaps = {
  game_max_files: 993, // files under game/
  game_max_bytes: 50331648, // 48 MiB
  game_path_max_bytes: 1000, // bytes per path
  text_max_bytes: 163840, // cap on the dossier's own text
  screenshots: {
    max: 4,
    max_bytes: 262144, // 256 KiB
  },
}; // scorer caps

// Copy the game and its screenshots into the output directory, then build the dossier.
function handIn(): void {
  mkdirSync(outDir, { recursive: true });
  cpSync(joinPath(entryDir, 'game'), joinPath(outDir, 'game'), { recursive: true });
  const shotsFrom = joinPath(entryDir, 'screenshots');
  const shotsTo = joinPath(outDir, 'screenshots');
  mkdirSync(shotsTo, { recursive: true });
  if (existsSync(shotsFrom)) cpSync(shotsFrom, shotsTo, { recursive: true });
  writeFileSync(joinPath(outDir, 'dossier.json'), buildDossier(outDir, limits));
}

try { // hand the game in
  handIn();
} catch (caught) {
  if (caught instanceof DossierError) {
    // buildDossier stops at its first refusal and its message names it. The grader
    // keeps a run's output, so a local run (see the header) is where you read this
    // and fix the files before submitting.
    console.error(`dropword: no dossier.json written — the entry was refused: ${caught.message}`);
    process.exitCode = 1; // refused: no dossier written
  } else {
    throw caught;
  }
}
