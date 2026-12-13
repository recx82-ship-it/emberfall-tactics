// Emberfall Tactics — hand-in program for the make.fun tactics bounty.
//
// The game itself is the static site sitting next to this file in game/:
// index.html plus its stylesheet and ES modules, drawn and sounded entirely
// in code, so a browser can open it offline with nothing fetched. This
// program's whole job is delivery. It stages a copy of game/ and of the
// screenshots/ folder into the output directory, then asks the vendored
// make.fun library to fold that staged tree into dossier.json, the single
// summary document the judge reads.
//
// Where the output goes: the grader's container expects /output. When we run
// this by hand for a sanity check we point MAKEFUN_OUTPUT_DIR at a scratch
// folder instead, e.g.  MAKEFUN_OUTPUT_DIR=/tmp/emberfall-out node main.ts
// (Node 22 or newer runs this TypeScript file as-is; standard library only.)

import {
  cpSync as copyTree,
  existsSync as pathExists,
  mkdirSync as makeDir,
  readdirSync as listDir,
  statSync as statPath,
  writeFileSync as writeBytes,
} from 'node:fs';
import { join as joinPath, resolve as resolvePath } from 'node:path';
import { fileURLToPath as urlToPath } from 'node:url';
import {
  buildDossier as foldDossier,
  DossierError as DossierRefusal,
  type DossierCaps as CapsShape,
} from './vendor/makefun-game.ts';

// ---------------------------------------------------------------------------
// The scorer's ceilings, restated in round units so they are easy to audit:
// 160 KiB of embedded source text, at most four screenshots of 256 KiB each,
// and a game tree of at most 993 entries totalling 48 MiB with no single
// path longer than a thousand bytes. Handing these to the library means a
// local run refuses exactly what the scorer would refuse, before we submit.
// ---------------------------------------------------------------------------
const SCORER_CAPS: CapsShape = {
  text_max_bytes: 160 * 1024,
  screenshots: { max: 4, max_bytes: 256 * 1024 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
};

// The finished dossier also has to fit its own overall size budget.
const DOSSIER_BYTE_BUDGET = 1_572_864;

// Screenshot files the dossier will accept, by extension.
const SHOT_EXTENSIONS = ['.jpg', '.jpeg', '.png'];

// Directory this file lives in; game/ and screenshots/ are its neighbours.
const ENTRY_ROOT = urlToPath(new URL('.', import.meta.url));

/** Output directory: the env override for local runs, else the grader's. */
function outputDirectory(): string {
  const override = process.env.MAKEFUN_OUTPUT_DIR;
  return override && override.trim() !== '' ? resolvePath(override) : '/output';
}

/** Friendly byte count for the summary line, e.g. 821434 -> "802.2 KiB". */
function describeBytes(total: number): string {
  if (total < 1024) return `${total} B`;
  const kib = total / 1024;
  return kib < 1024 ? `${kib.toFixed(1)} KiB` : `${(kib / 1024).toFixed(2)} MiB`;
}

/** Recursively count plain files under a directory (0 if it is absent). */
function countFilesUnder(dir: string): number {
  if (!pathExists(dir)) return 0;
  let tally = 0;
  for (const entry of listDir(dir, { withFileTypes: true })) {
    tally += entry.isDirectory() ? countFilesUnder(joinPath(dir, entry.name)) : 1;
  }
  return tally;
}

/** Sorted names of the real screenshot images in a folder, dotfiles aside. */
function screenshotNames(dir: string): string[] {
  if (!pathExists(dir)) return [];
  return listDir(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && !entry.name.startsWith('.'))
    .map((entry) => entry.name)
    .filter((name) => SHOT_EXTENSIONS.some((ext) => name.toLowerCase().endsWith(ext)))
    .sort();
}

/**
 * Fail loudly, before copying anything, if the entry beside this file is
 * not shaped the way the bounty expects: a playable page at game/index.html
 * and between one and four screenshots, the first of which is the cover.
 */
function checkEntryShape(): { shots: string[] } {
  const pagePath = joinPath(ENTRY_ROOT, 'game', 'index.html');
  if (!pathExists(pagePath) || !statPath(pagePath).isFile()) {
    throw new Error(`Emberfall hand-in: no playable page at ${pagePath}`);
  }
  const shots = screenshotNames(joinPath(ENTRY_ROOT, 'screenshots'));
  if (shots.length === 0) {
    throw new Error('Emberfall hand-in: screenshots/ holds no JPEG or PNG to show');
  }
  if (shots.length > SCORER_CAPS.screenshots!.max) {
    throw new Error(
      `Emberfall hand-in: ${shots.length} screenshots staged, cap is ${SCORER_CAPS.screenshots!.max}`,
    );
  }
  for (const name of shots) {
    const size = statPath(joinPath(ENTRY_ROOT, 'screenshots', name)).size;
    if (size > SCORER_CAPS.screenshots!.max_bytes) {
      throw new Error(
        `Emberfall hand-in: screenshots/${name} is ${describeBytes(size)}, over the per-shot cap`,
      );
    }
  }
  return { shots };
}

/** Copy one neighbour folder of this file into the output tree. */
function stageFolder(name: 'game' | 'screenshots', destination: string): void {
  const source = joinPath(ENTRY_ROOT, name);
  const target = joinPath(destination, name);
  makeDir(target, { recursive: true });
  if (pathExists(source)) copyTree(source, target, { recursive: true });
}

function main(): void {
  const destination = outputDirectory();
  const { shots } = checkEntryShape();

  makeDir(destination, { recursive: true });
  stageFolder('game', destination);
  stageFolder('screenshots', destination);

  let dossier: Uint8Array;
  try {
    dossier = foldDossier(destination, SCORER_CAPS);
  } catch (err) {
    if (err instanceof DossierRefusal) {
      // The library stops at its first objection; surface it verbatim and
      // exit non-zero so a local run can never look like a clean hand-in.
      console.error(`Emberfall hand-in refused: ${err.message}`);
      process.exitCode = 1;
      return;
    }
    throw err;
  }

  if (dossier.byteLength > DOSSIER_BYTE_BUDGET) {
    console.error(
      `Emberfall hand-in refused: dossier is ${dossier.byteLength} bytes, ` +
        `over the ${DOSSIER_BYTE_BUDGET}-byte budget`,
    );
    process.exitCode = 1;
    return;
  }

  writeBytes(joinPath(destination, 'dossier.json'), dossier);

  const gameFiles = countFilesUnder(joinPath(destination, 'game'));
  console.log(
    `Emberfall Tactics staged in ${destination}: ` +
      `${gameFiles} game file(s), ${shots.length} screenshot(s) ` +
      `(cover: ${shots[0]}), dossier.json ${dossier.byteLength} bytes ` +
      `(${describeBytes(dossier.byteLength)} of ${describeBytes(DOSSIER_BYTE_BUDGET)} allowed).`,
  );
}

main();
