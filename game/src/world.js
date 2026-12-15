// world.js — the seeded mountain pass: nine connected regions in a 3x3 of
// named country, one quest, one true clue, gear that gates the dangerous
// ground, wayshrines that offer a choice, and the changed, storming pass on
// the way back. Pure data + generation; turn rules live in game.js.

import { makeRng, key, dist, clamp, DIRS } from "./rng.js";

export const W = 46;
export const H = 27;

// Nine regions, west to east, south row first in play: you enter at the
// south-west trailhead and the quest waits in the high north-east country.
export const REGION_NAMES = [
  "Pine Steps", "Scree Shelf", "Wind Gap",
  "Goat Pasture", "The Narrows", "Vulture Crags",
  "Trailhead", "Camp Meadows", "Icefall Foot",
];
// regionOf maps tile -> 0..8 with 0 at the north-west (row-major on screen).
export const regionOf = (x, y) =>
  clamp(Math.floor(y / (H / 3)), 0, 2) * 3 + clamp(Math.floor(x / (W / 3)), 0, 2);
export const regionCenter = (r) => ({
  x: Math.floor((r % 3) * (W / 3) + W / 6),
  y: Math.floor(Math.floor(r / 3) * (H / 3) + H / 6),
});

export const QUESTS = [
  {
    kind: "relic", glyph: "$", name: "the Sun Relic",
    verb: "Recover", done: "the Sun Relic rides in your pack, warm as a coal",
    hint: "gear first: the high ice bites bare boots",
  },
  {
    kind: "curse", glyph: "O", name: "the Curse Stone",
    verb: "Break", done: "the Curse Stone splits and the pass exhales",
    hint: "only an ice axe breaks it; bare hands take the curse",
  },
  {
    kind: "beast", glyph: "B", name: "the Pass Beast",
    verb: "Drive out", done: "the Pass Beast limps over the ridge and is gone",
    hint: "strike it exposed, never trade blows standing still",
  },
];

// Gear gates danger, and every piece does a second job so finding one
// reshapes the next three decisions, not just the next tile.
export const GEAR = {
  crampons: { glyph: "c", name: "Crampons", job: "ice is safe ground, no slide, no bite",
              second: "goats cannot shove you on scree" },
  axe:      { glyph: "a", name: "Ice Axe", job: "cuts bramble, breaks the Curse Stone",
              second: "+1 damage against exposed foes" },
  lantern:  { glyph: "l", name: "Storm Lantern", job: "every intent shows exact damage",
              second: "marmot mounds glow before they pop" },
  shield:   { glyph: "s", name: "Kite Shield", job: "Brace blocks all and counters for 2",
              second: "warden sweeps glance off for half" },
  rope:     { glyph: "r", name: "Climbing Rope", job: "Swift dodges never slip on ice",
              second: "the torn shortcut is safe both ways" },
};
export const GEAR_KINDS = Object.keys(GEAR);

const SOLID = new Set(["#", "^", "T"]);
export const isSolid = (t) => SOLID.has(t);
export const tileAt = (world, x, y) =>
  x < 0 || y < 0 || x >= W || y >= H ? "#" : world.tiles[y][x];

function blankMap(rng) {
  // Snowfield base, rock rim, then texture per region so the map reads as
  // nine kinds of country at a glance: pines low, scree mid, ice high.
  const tiles = [];
  for (let y = 0; y < H; y++) {
    const row = [];
    for (let x = 0; x < W; x++) {
      if (x === 0 || y === 0 || x === W - 1 || y === H - 1) { row.push("#"); continue; }
      const r = regionOf(x, y);
      const roll = rng.next();
      let t = ":";
      if (r >= 6) t = roll < 0.16 ? "T" : roll < 0.30 ? '"' : roll < 0.36 ? "%" : ":";
      else if (r >= 3) t = roll < 0.10 ? "T" : roll < 0.24 ? "%" : roll < 0.32 ? '"' : ":";
      else t = roll < 0.08 ? "^" : roll < 0.20 ? "~" : roll < 0.30 ? "%" : ":";
      row.push(t);
    }
    tiles.push(row);
  }
  return tiles;
}

function scatter(tiles, rng, glyph, count, regions, avoid) {
  let placed = 0, guard = 0;
  while (placed < count && guard++ < 400) {
    const x = rng.range(1, W - 2), y = rng.range(1, H - 2);
    if (!regions.includes(regionOf(x, y))) continue;
    if (avoid.has(key(x, y)) || isSolid(tiles[y][x])) continue;
    tiles[y][x] = glyph;
    placed++;
  }
  return placed;
}

function carve(tiles, a, b, glyph = ".") {
  // L-shaped trail with a seeded jog: guarantees the nine regions connect
  // and the quest is reachable on foot, whatever the scatter did.
  let { x, y } = a;
  const step = () => {
    if (x !== b.x && (y === b.y || Math.abs(b.x - x) > Math.abs(b.y - y))) x += Math.sign(b.x - x);
    else if (y !== b.y) y += Math.sign(b.y - y);
    else if (x !== b.x) x += Math.sign(b.x - x);
  };
  let guard = 0;
  while ((x !== b.x || y !== b.y) && guard++ < 300) {
    if (!isSolid(tiles[y][x]) || glyph === ".") tiles[y][x] = glyph;
    step();
  }
  tiles[b.y][b.x] = glyph;
}

export function buildWorld(seedText) {
  const rng = makeRng(seedText + ":world");
  const tiles = blankMap(rng);
  const start = { x: 3, y: H - 4 };            // Trailhead, south-west
  const exit = { x: 2, y: H - 3 };
  const questRegion = rng.pick([0, 1, 2, 2]);   // high country, NE-leaning
  const qc = regionCenter(questRegion);
  const questTile = {
    x: clamp(qc.x + rng.range(-4, 4), 2, W - 3),
    y: clamp(qc.y + rng.range(-2, 2), 2, H - 3),
  };
  const quest = { ...QUESTS[rng.int(QUESTS.length)], ...questTile, region: questRegion };

  // Trails: start -> each region centre in a snake -> quest, so all nine
  // regions are connected and readable as one pass, not nine rooms.
  const snake = [6, 7, 8, 5, 4, 3, 0, 1, 2];
  let prev = start;
  for (const r of snake) { const c = regionCenter(r); carve(tiles, prev, c); prev = c; }
  carve(tiles, prev, questTile);

  const avoid = new Set([key(start.x, start.y), key(exit.x, exit.y), key(questTile.x, questTile.y)]);
  // Danger that gear answers: bramble walls mid-pass, ice sheets up high.
  scatter(tiles, rng, "&", 26, [3, 4, 5, 1], avoid);
  scatter(tiles, rng, "~", 30, [0, 1, 2, 5], avoid);
  scatter(tiles, rng, "%", 18, [3, 4, 5], avoid);
  scatter(tiles, rng, '"', 16, [6, 7, 8, 3], avoid);

  // True clue: mid-pass, names the quest region and the gear that answers it.
  const clueRegion = rng.pick([4, 7, 3]);
  const cc = regionCenter(clueRegion);
  const clue = { x: clamp(cc.x + rng.range(-3, 3), 2, W - 3), y: clamp(cc.y + rng.range(-2, 2), 2, H - 3) };
  carve(tiles, start, clue);
  tiles[clue.y][clue.x] = "?";
  avoid.add(key(clue.x, clue.y));
  const neededGear = quest.kind === "curse" ? "axe" : quest.kind === "relic" ? "crampons" : "shield";
  clue.text = `Carved cairn: "${quest.verb} ${quest.name} in ${REGION_NAMES[questRegion]} ` +
    `(region ${questRegion + 1}). ${quest.hint}. The ${GEAR[neededGear].name.toLowerCase()} ` +
    `(${GEAR[neededGear].glyph}) lies on the way."`;

  // Gear: the needed piece guaranteed on the route, the rest seeded wide.
  const gearItems = [];
  const placeGear = (kind, regions) => {
    for (let tries = 0; tries < 300; tries++) {
      const x = rng.range(1, W - 2), y = rng.range(1, H - 2);
      if (!regions.includes(regionOf(x, y))) continue;
      if (avoid.has(key(x, y)) || isSolid(tiles[y][x]) || tiles[y][x] === "&") continue;
      if (gearItems.some((g) => dist(g, { x, y }) < 5)) continue;
      gearItems.push({ kind, x, y, taken: false });
      avoid.add(key(x, y));
      return;
    }
  };
  placeGear(neededGear, [7, 4, 8, 3]);
  for (const kind of rng.shuffle(GEAR_KINDS.filter((k) => k !== neededGear)))
    placeGear(kind, [3, 4, 5, 6, 7, 8, 1]);

  // Wayshrines: two choice points, one low, one high. Boons drawn in game.js.
  const shrines = [];
  for (const regions of [[6, 7], [4, 5, 1]]) {
    for (let tries = 0; tries < 300 && shrines.length < 2; tries++) {
      const x = rng.range(1, W - 2), y = rng.range(1, H - 2);
      if (!regions.includes(regionOf(x, y))) continue;
      if (avoid.has(key(x, y)) || isSolid(tiles[y][x]) || tiles[y][x] === "&") continue;
      shrines.push({ x, y, used: false, boons: null });
      tiles[y][x] = "Y";
      avoid.add(key(x, y));
      break;
    }
  }

  // Campfires heal once; consumables reward the detour off the trail.
  const fires = [];
  for (let i = 0; i < 3; i++) {
    const x = rng.range(2, W - 3), y = rng.range(2, H - 3);
    if (avoid.has(key(x, y)) || isSolid(tiles[y][x])) continue;
    tiles[y][x] = "*"; fires.push({ x, y, lit: true }); avoid.add(key(x, y));
  }
  scatter(tiles, rng, "t", 3, [3, 4, 5, 6, 7, 8], avoid); // tonics on the ground
  scatter(tiles, rng, "f", 3, [3, 4, 5, 6, 7, 8], avoid); // flares on the ground

  tiles[start.y][start.x] = ".";
  tiles[exit.y][exit.x] = "X";
  tiles[questTile.y][questTile.x] = quest.glyph;
  return { tiles, start, exit, quest, clue, gearItems, shrines, fires, seedText, neededGear };
}

// The return journey: the quest is done and the pass itself turns. Rockfall
// seals a trail, bramble creeps, storm ice sheets the high country — and the
// same rockfall tears a shortcut open, so the way home is new, not reversed.
export function changePass(world, rng) {
  const lines = [];
  const avoid = new Set([key(world.start.x, world.start.y), key(world.exit.x, world.exit.y),
                         key(world.quest.x, world.quest.y)]);
  let rock = 0, guard = 0;
  while (rock < 14 && guard++ < 400) {
    const x = rng.range(2, W - 3), y = rng.range(2, H - 3);
    if (avoid.has(key(x, y)) || world.tiles[y][x] !== ".") continue;
    world.tiles[y][x] = "#"; rock++;
  }
  lines.push("ROCKFALL: the pass shakes — trails seal behind you.");
  scatter(world.tiles, rng, "~", 22, [0, 1, 2, 3, 4, 5], avoid);
  scatter(world.tiles, rng, "&", 12, [3, 4, 5, 6, 7], avoid);
  lines.push("STORM: ice sheets the high country, bramble creeps over the low trail.");
  // The shortcut: a torn scree chute from the quest country toward home.
  const mid = regionCenter(4);
  carve(world.tiles, { x: world.quest.x, y: world.quest.y }, mid, "=");
  carve(world.tiles, mid, { x: world.exit.x + 2, y: world.exit.y - 2 }, "=");
  world.tiles[world.exit.y][world.exit.x] = "X";
  lines.push("SHORTCUT: the rockfall tore a scree chute (=) open toward the trailhead.");
  return lines;
}

// Storm escalation while returning: every few turns the ice spreads to
// neighbouring open ground. The meter is visible; dawdling has a price.
export function spreadStorm(world, rng, count = 2) {
  let spread = 0, guard = 0;
  while (spread < count && guard++ < 200) {
    const x = rng.range(1, W - 2), y = rng.range(1, H - 2);
    const t = world.tiles[y][x];
    if (t !== "." && t !== ":" && t !== "%") continue;
    const nearIce = DIRS.some((d) => tileAt(world, x + d.dx, y + d.dy) === "~");
    if (!nearIce && rng.chance(0.7)) continue;
    world.tiles[y][x] = "~"; spread++;
  }
  return spread;
}

export function passable(world, player, x, y) {
  const t = tileAt(world, x, y);
  if (isSolid(t)) return false;
  if (t === "&" && !player.gear.has("axe")) return "bramble"; // passable, but it bites
  return true;
}
