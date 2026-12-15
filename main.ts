// main.ts — hand-in for When the Mountain Calls (Node 22, standard library
// only). Copies game/ (static ASCII roguelike, offline, no network) and
// screenshots/ beside this file into /output, then writes
// /output/dossier.json with the vendored make.fun game library, unchanged.
// Both grader runs write the same bytes: no timestamps, no randomness,
// only game/, screenshots/ and the dossier the library derives from them.
// Local check: mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier, DossierError, type DossierCaps } from "./vendor/makefun-game.ts";

const here = fileURLToPath(new URL(".", import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

mkdirSync(out, { recursive: true });
cpSync(join(here, "game"), join(out, "game"), { recursive: true });
mkdirSync(join(out, "screenshots"), { recursive: true });
if (existsSync(join(here, "screenshots")))
  cpSync(join(here, "screenshots"), join(out, "screenshots"), { recursive: true });

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, "dossier.json"), buildDossier(out, caps));
  console.log("dossier.json written: game/, screenshots/ and dossier handed in.");
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error("main.ts: buildDossier refused this entry: " + err.message);
  process.exitCode = 1;
}
