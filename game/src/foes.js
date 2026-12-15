// foes.js — who lives in the pass. Six ordinary kinds plus the quest beast,
// each with a different question for the player: the wolf asks about the
// pack, the bandit about your supplies, the goat about the line you stand
// on, the vulture about cover, the marmot about the ground itself, and the
// warden about the three tiles in front of it. Behaviour lives in combat.js;
// this file is the roster, the numbers, and where they wake up.

import { dist, key } from "./rng.js";
import { W, H, regionOf, isSolid, tileAt } from "./world.js";

export const FOE_KINDS = {
  wolf: {
    glyph: "w", name: "Pass Wolf", hp: 7, dmg: 2,
    tell: "stalks, winds up (!), strikes the marked tile, stands exposed",
    twist: "pack: +1 damage while another wolf stands beside you — FLANKED",
  },
  bandit: {
    glyph: "b", name: "Toll Bandit", hp: 6, dmg: 2,
    tell: "does not wind up — it grabs and runs",
    twist: "steals a tonic or flare, then flees for the pass edge; chase or let it go",
  },
  goat: {
    glyph: "g", name: "Crag Goat", hp: 8, dmg: 3,
    tell: "paws the ground, marks its charge line, then charges it",
    twist: "scree (%) stops the charge dead; wind stretches it downwind",
  },
  vulture: {
    glyph: "v", name: "Storm Vulture", hp: 5, dmg: 2,
    tell: "circles, marks your tile from the sky, swoops",
    twist: "tall grass (\") breaks its aim; a downwind swoop hits +1",
  },
  marmot: {
    glyph: "m", name: "Burrow Marmot", hp: 4, dmg: 2,
    tell: "a moving mound (m) under the snow, then it pops up biting",
    twist: "brace or step off the marked tile; it stands exposed after",
  },
  warden: {
    glyph: "W", name: "Stone Warden", hp: 14, dmg: 4,
    tell: "slow as weather; marks a three-tile sweep before it swings",
    twist: "guards the quest ground; a kite shield halves the sweep",
  },
  beast: {
    glyph: "B", name: "the Pass Beast", hp: 16, dmg: 3,
    tell: "winds up like a wolf, hits like the mountain",
    twist: "the quest itself: strike it exposed, never trade standing still",
  },
};

let nextId = 1;
export function makeFoe(kind, x, y) {
  const base = FOE_KINDS[kind];
  return {
    id: nextId++, kind, x, y,
    hp: base.hp, maxHp: base.hp, dmg: base.dmg,
    state: kind === "marmot" ? "burrowed" : "stalk", // stalk|windup|recover|stunned|flee|burrowed
    marked: [],        // tiles the next strike will hit (the telegraph)
    stun: 0,           // turns left stunned (flare, scree, brace)
    loot: null,        // what a bandit stole: "tonic" | "flare"
    homeRegion: regionOf(x, y),
    slowTick: false,   // warden moves every other turn
  };
}

function freeTile(world, rng, regions, taken, minFromStart) {
  for (let tries = 0; tries < 300; tries++) {
    const x = rng.range(1, W - 2), y = rng.range(1, H - 2);
    if (!regions.includes(regionOf(x, y))) continue;
    const t = tileAt(world, x, y);
    if (isSolid(t) || t === "&" || t === "X" || t === "?") continue;
    if (taken.has(key(x, y))) continue;
    if (dist({ x, y }, world.start) < minFromStart) continue;
    taken.add(key(x, y));
    return { x, y };
  }
  return null;
}

// The outward roster: a teaching wolf low, the mixed country in the middle,
// the warden on the quest ground. The return roster hunts: fresh wolves and
// a bandit who knows you are carrying something worth stealing.
export function spawnFoes(world, rng, phase) {
  const foes = [];
  const taken = new Set([key(world.quest.x, world.quest.y), key(world.start.x, world.start.y)]);
  const add = (kind, regions, minFromStart = 8) => {
    const spot = freeTile(world, rng, regions, taken, minFromStart);
    if (spot) foes.push(makeFoe(kind, spot.x, spot.y));
  };
  if (phase === "out") {
    add("wolf", [7, 8]);
    add("wolf", [4, 5]);
    add("wolf", [3, 4]);            // the pack pair that teaches FLANKED
    add("bandit", [4, 7]);
    add("goat", [3, 4, 5]);
    add("goat", [0, 1, 2]);
    add("vulture", [5, 2, 4]);
    add("marmot", [6, 7, 8], 6);
    add("marmot", [3, 4]);
    // Warden stands on the quest ground, close enough to matter.
    const q = world.quest;
    outer: for (let r = 2; r <= 4; r++) {
      for (const [dx, dy] of [[r,0],[-r,0],[0,r],[0,-r],[r,r],[-r,-r]]) {
        const x = q.x + dx, y = q.y + dy;
        if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1) continue;
        if (isSolid(tileAt(world, x, y)) || taken.has(key(x, y))) continue;
        foes.push(makeFoe("warden", x, y));
        taken.add(key(x, y));
        break outer;
      }
    }
    if (world.quest.kind === "beast") foes.push(makeFoe("beast", q.x, q.y));
  } else {
    add("wolf", [4, 5, 7], 6);
    add("wolf", [3, 4, 6], 6);
    add("bandit", [4, 7], 6);
    add("vulture", [5, 4], 6);
    add("marmot", [7, 8], 6);
  }
  return foes;
}

// One hunter wolf at a time while the storm meter climbs: pressure with a
// name, announced in the log, never an ambush from nowhere.
export function spawnHunter(world, rng, player) {
  const taken = new Set();
  const spot = freeTile(world, rng, [regionOf(player.x, player.y)], taken, 0);
  if (!spot || dist(spot, player) < 6) return null;
  const wolf = makeFoe("wolf", spot.x, spot.y);
  wolf.hunter = true;
  return wolf;
}

export const foeGlyph = (foe) =>
  foe.state === "windup" ? "!" : FOE_KINDS[foe.kind].glyph;

// Panel label: hunter wolves carry their name so the storm pressure reads.
export const foeLabel = (foe) =>
  foe.hunter ? "Hunter Wolf" : FOE_KINDS[foe.kind].name;
