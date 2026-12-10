// world.js — the seeded mountain pass: nine connected regions, one quest, one true
// clue, gear that gates the dangerous ground, and the changed pass on the way back.
import { makeRng, key, dist } from "./rng.js";

export const W = 46;
export const H = 27;
export const REGION_NAMES = [
  "Trailhead", "Pine Shelf", "Goat Steps",
  "Frozen Tarn", "Wind Col", "Bramble Hollow",
  "Scree Field", "Old Shrine", "Summit Cairn",
];
export const regionOf = (x, y) =>
  Math.min(2, Math.floor(y / 9)) * 3 + Math.min(2, Math.floor(x / 16));
export const regionCenter = (r) => ({
  x: (r % 3) * 16 + 7 + (r % 3 === 2 ? -1 : 0),
  y: Math.floor(r / 3) * 9 + 4,
});

export const QUESTS = [
  {
    id: "relic", glyph: "$", name: "Recover the Sun Relic",
    clue: "The clue-stone is true: the Relic ($) waits in Region 9, Summit Cairn. Take it, then walk home to X.",
    objective: "Reach Region 9 and take the Relic ($), then return to X in Region 1.",
    done: "Relic in your pack. The pass turns against you — get back to X.",
  },
  {
    id: "curse", glyph: "O", name: "Break the Cairn Curse",
    clue: "The clue-stone is true: the Curse Stone (O) stands in Region 9. Strike it with the ice axe (a), then return to X.",
    objective: "Reach Region 9 and break the Curse Stone (O) with the axe, then return to X in Region 1.",
    done: "The curse breaks like ice. The pass changes behind you — get back to X.",
  },
  {
    id: "beast", glyph: "B", name: "Drive Out the Pass Beast",
    clue: "The clue-stone is true: the Beast (B) dens in Region 9. Read its wind-up (!), strike in its recovery, then return to X.",
    objective: "Reach Region 9 and drive out the Beast (B), then return to X in Region 1.",
    done: "The Beast flees over the ridge. The pass changes behind you — get back to X.",
  },
];

export const GEAR = {
  crampons: { glyph: "c", name: "Crampons", text: "ice (~) is safe" },
  axe: { glyph: "a", name: "Ice Axe", text: "cuts bramble (&), +1 dmg, breaks curse" },
  lantern: { glyph: "l", name: "Storm Lantern", text: "all intents (!) shown" },
  shield: { glyph: "s", name: "Kite Shield", text: "Brace blocks all, counters 3" },
  rope: { glyph: "r", name: "Climbing Rope", text: "Swift dodge steadier" },
};

const SOLID = new Set(["#", "^", "T"]);
export const isSolid = (t) => SOLID.has(t);

function blankMap(rng) {
  const tiles = [];
  for (let y = 0; y < H; y++) {
    const row = [];
    for (let x = 0; x < W; x++) {
      if (x === 0 || y === 0 || x === W - 1 || y === H - 1) row.push("#");
      else if (x % 16 === 15 || y % 9 === 8) row.push(rng.chance(0.72) ? "#" : ",");
      else row.push(rng.chance(0.16) ? "," : ".");
    }
    tiles.push(row);
  }
  return tiles;
}

function scatter(tiles, rng, glyph, count, regions, avoid) {
  let placed = 0, guard = 0;
  while (placed < count && guard++ < 900) {
    const r = rng.pick(regions);
    const x = (r % 3) * 16 + rng.int(1, 13);
    const y = Math.floor(r / 3) * 9 + rng.int(1, 7);
    if (x >= W - 1 || y >= H - 1) continue;
    if (tiles[y][x] !== "." && tiles[y][x] !== ",") continue;
    if (avoid.some((p) => dist(p, { x, y }) < 3)) continue;
    tiles[y][x] = glyph;
    placed++;
  }
}

function carve(tiles, a, b, glyph = ".") {
  let { x, y } = a;
  const step = () => {
    if (x !== b.x && (y === b.y || Math.abs(b.x - x) >= Math.abs(b.y - y))) x += Math.sign(b.x - x);
    else if (y !== b.y) y += Math.sign(b.y - y);
    if (x > 0 && y > 0 && x < W - 1 && y < H - 1 && tiles[y][x] !== "~" && tiles[y][x] !== "&")
      tiles[y][x] = glyph;
  };
  let guard = 0;
  while ((x !== b.x || y !== b.y) && guard++ < 200) step();
}

export function buildWorld(seedText) {
  const rng = makeRng(seedText);
  const quest = QUESTS[Number(String(seedText).replace(/\D/g, "") || 0) % 3] ||
    QUESTS[rng.int(0, 2)];
  const tiles = blankMap(rng);
  const centers = REGION_NAMES.map((_, r) => regionCenter(r));
  // Snake path through all nine region centres guarantees one connected pass.
  const snake = [0, 1, 2, 5, 4, 3, 6, 7, 8];
  for (let i = 0; i < snake.length - 1; i++)
    carve(tiles, centers[snake[i]], centers[snake[i + 1]]);
  // Two seeded shortcuts so route choice is real, not a corridor.
  carve(tiles, centers[1], centers[4]);
  carve(tiles, centers[3], centers[7]);

  const start = { x: centers[0].x - 4, y: centers[0].y };
  const exit = { x: centers[0].x - 6, y: centers[0].y };
  const goal = { x: centers[8].x + 2, y: centers[8].y - 1 };
  const clue = { x: centers[1].x, y: centers[1].y - 2 };
  const keepClear = [start, exit, goal, clue, ...centers];

  scatter(tiles, rng, "T", 34, [0, 1, 2, 5], keepClear);
  scatter(tiles, rng, "^", 26, [2, 4, 6, 7, 8], keepClear);
  scatter(tiles, rng, "%", 22, [2, 4, 6, 7], keepClear);       // scree: tactical ground
  scatter(tiles, rng, '"', 18, [1, 3, 5], keepClear);          // tall grass: hiding ground
  scatter(tiles, rng, "~", 26, [3, 4, 8], keepClear);          // ice: needs crampons
  scatter(tiles, rng, "&", 20, [5, 7, 8], keepClear);          // bramble: needs axe
  // Re-carve the snake after scattering so no seed can wall off a region:
  // the pass is always connected, the danger sits beside the path, not on it.
  for (let i = 0; i < snake.length - 1; i++)
    carve(tiles, centers[snake[i]], centers[snake[i + 1]]);
  for (const c of centers) if (!isSolid(tiles[c.y][c.x])) tiles[c.y][c.x] = ".";
  tiles[start.y][start.x] = ".";
  tiles[exit.y][exit.x] = "X";
  tiles[clue.y][clue.x] = "?";
  tiles[goal.y][goal.x] = quest.glyph;
  tiles[centers[4].y + 2][centers[4].x] = "*";                 // campfire, Wind Col
  tiles[centers[6].y - 2][centers[6].x] = "*";                 // campfire, Scree Field

  // Gear sits before the danger it gates: crampons before the ice, axe before bramble.
  const gearSpots = [
    ["crampons", centers[1].x + 3, centers[1].y + 2],
    ["axe", centers[2].x - 2, centers[2].y + 2],
    ["lantern", centers[0].x + 3, centers[0].y - 2],
    ["shield", centers[4].x - 4, centers[4].y + 1],
    ["rope", centers[6].x + 3, centers[6].y + 1],
  ];
  const items = gearSpots.map(([id, x, y]) => {
    tiles[y][x] = ".";
    return { id, kind: "gear", glyph: GEAR[id].glyph, x, y, taken: false };
  });
  const supplies = [
    { id: "tonic", kind: "tonic", glyph: "+", x: centers[3].x - 3, y: centers[3].y + 2, taken: false },
    { id: "flare", kind: "flare", glyph: "f", x: centers[5].x + 2, y: centers[5].y - 2, taken: false },
    { id: "tonic", kind: "tonic", glyph: "+", x: centers[7].x - 3, y: centers[7].y - 2, taken: false },
    { id: "flare", kind: "flare", glyph: "f", x: centers[2].x + 3, y: centers[2].y - 2, taken: false },
  ];
  for (const s of supplies) tiles[s.y][s.x] = ".";
  items.push(...supplies);

  return { seed: String(seedText), quest, tiles, start, exit, goal, clue, items, centers };
}

// The return journey: quest done, the pass itself changes — rockfall, storm ice,
// bramble growth and a shortcut torn open. Called once, in the open, with a banner.
export function changePass(world, rng) {
  const t = world.tiles;
  const changes = [];
  const put = (x, y, glyph, note) => {
    if (x <= 0 || y <= 0 || x >= W - 1 || y >= H - 1) return;
    if (["X", "?", "$", "O", "B", "*"].includes(t[y][x])) return;
    t[y][x] = glyph;
    changes.push(note);
  };
  for (let i = 0; i < 16; i++)
    put(rng.int(2, W - 3), rng.int(2, H - 3), "~", "storm ice spreads");
  for (let i = 0; i < 10; i++)
    put(rng.int(2, W - 3), rng.int(2, H - 3), "&", "bramble creeps over the path");
  for (let i = 0; i < 8; i++)
    put(rng.int(2, W - 3), rng.int(2, H - 3), "#", "rockfall blocks a way");
  // A torn-open shortcut down the middle column of regions.
  carve(t, world.centers[7], world.centers[4], "=");
  carve(t, world.centers[4], world.centers[1], "=");
  changes.push("a rockfall shortcut (=) tears open through Regions 8-5-2");
  // Keep start, exit and goal reachable tiles themselves clear.
  t[world.exit.y][world.exit.x] = "X";
  t[world.goal.y][world.goal.x] = ".";
  return [...new Set(changes)];
}

export function passable(world, player, x, y) {
  if (x < 0 || y < 0 || x >= W || y >= H) return { ok: false, why: "the mountain itself" };
  const t = world.tiles[y][x];
  if (isSolid(t)) return { ok: false, why: t === "T" ? "pine trees" : "bare rock" };
  if (t === "&" && !player.gear.has("axe"))
    return { ok: false, why: "bramble (&) — you need the ice axe (a)" };
  return { ok: true, tile: t };
}

export function tileAt(world, x, y) {
  return world.tiles[y]?.[x] ?? "#";
}
export { key };
