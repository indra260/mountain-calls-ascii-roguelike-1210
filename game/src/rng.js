// rng.js — seeded randomness. One seed text always builds the same pass,
// the same quest, the same clue, the same wind. No Math.random anywhere in
// the game: a run is a pure function of (seed, actions), which is what makes
// the playtest bot and the screenshot staging honest.

export function hashSeed(text) {
  // FNV-1a over the seed text, finished with a xorshift avalanche so that
  // neighbouring seeds ("1210", "1211") build unrelated passes.
  let h = 0x811c9dc5;
  const s = String(text);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x7feb352d);
  h ^= h >>> 15;
  return h >>> 0;
}

export function makeRng(seedText) {
  // mulberry32: tiny, fast, and good enough for scattering pines and wolves.
  let a = hashSeed(seedText) || 1;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (n) => Math.floor(next() * n),
    range: (lo, hi) => lo + Math.floor(next() * (hi - lo + 1)),
    chance: (p) => next() < p,
    pick: (arr) => arr[Math.floor(next() * arr.length)],
    shuffle(arr) {
      const out = arr.slice();
      for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
      }
      return out;
    },
  };
}

export const key = (x, y) => x + "," + y;
export const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Cardinal directions, clockwise from north. The wind walks this ring.
export const DIRS = [
  { name: "N", arrow: "↑", dx: 0, dy: -1 },
  { name: "E", arrow: "→", dx: 1, dy: 0 },
  { name: "S", arrow: "↓", dx: 0, dy: 1 },
  { name: "W", arrow: "←", dx: -1, dy: 0 },
];

// Eight-way steps for pathfinding and area checks (movement itself is
// cardinal-plus-diagonal via keyboard; foes step cardinally).
export const DIRS8 = [
  [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1],
];

export function compass(dx, dy) {
  // Eight-point compass label for the quest pointer in the panel.
  if (dx === 0 && dy === 0) return "here";
  const ns = dy < 0 ? "N" : dy > 0 ? "S" : "";
  const ew = dx < 0 ? "W" : dx > 0 ? "E" : "";
  const arrow = { N: "↑", S: "↓", E: "→", W: "←", NE: "↗", NW: "↖", SE: "↘", SW: "↙" };
  const label = ns + ew;
  return arrow[label] + " " + label;
}
