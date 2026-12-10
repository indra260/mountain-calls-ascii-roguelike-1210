// combat.js — ordinary encounters as a real choice. Every foe telegraphs its next
// blow (! wind-up, marked target tile), then strikes, then is exposed in recovery.
// Strike it, brace and counter, sidestep onto terrain, or spend gear: each ends
// the same fight differently.
import { dist } from "./rng.js";
import { tileAt, regionOf } from "./world.js";

export const STANCES = {
  bold: { name: "BOLD", key: "1", text: "damage +2, but you take +1 from every hit" },
  brace: { name: "BRACE", key: "2", text: "waiting blocks the telegraphed blow and counters" },
  swift: { name: "SWIFT", key: "3", text: "move 2 tiles a turn; a wind-up aimed at you may miss" },
};

export const FOES = {
  wolf: { glyph: "w", name: "Pass Wolf", hp: 7, dmg: 3, note: "lunges in a straight line" },
  bandit: { glyph: "b", name: "Toll Bandit", hp: 10, dmg: 4, note: "overhead chop, slow and heavy" },
  goat: { glyph: "G", name: "Crag Goat", hp: 8, dmg: 3, note: "charges; scree (%) stops it cold" },
  vulture: { glyph: "v", name: "Storm Vulture", hp: 6, dmg: 2, note: "dives, then must recover low" },
  beast: { glyph: "B", name: "Pass Beast", hp: 16, dmg: 5, note: "the quest beast: read every wind-up" },
};

let foeSeq = 0;
export function makeFoe(kind, x, y) {
  const base = FOES[kind];
  return {
    id: ++foeSeq, kind, glyph: base.glyph, name: base.name, note: base.note,
    x, y, hp: base.hp, maxHp: base.hp, dmg: base.dmg,
    state: "stalk", // stalk -> windup (!) -> strike -> recover (exposed) -> stalk
    target: null, region: regionOf(x, y), alive: true, stunned: 0,
  };
}

export function spawnFoes(world, rng, phase) {
  const spots = phase === "return"
    ? [["wolf", 5], ["bandit", 4], ["goat", 6], ["vulture", 2], ["wolf", 1]]
    : [["wolf", 1], ["goat", 2], ["bandit", 4], ["vulture", 3],
       ["wolf", 5], ["bandit", 6], ["goat", 7], ["vulture", 8]];
  const foes = [];
  for (const [kind, region] of spots) {
    const c = world.centers[region];
    let x = c.x + rng.int(-4, 4), y = c.y + rng.int(-2, 2), guard = 0;
    while (guard++ < 60 && ["#", "^", "T", "~", "&", "X"].includes(tileAt(world, x, y))) {
      x = c.x + rng.int(-5, 5); y = c.y + rng.int(-3, 3);
    }
    foes.push(makeFoe(kind, x, y));
  }
  if (world.quest.id === "beast" && phase === "out")
    foes.push(makeFoe("beast", world.goal.x, world.goal.y));
  return foes;
}

export function playerDamage(player, foe) {
  let dmg = 3;
  if (player.stance === "bold") dmg += 2;
  if (player.gear.has("axe")) dmg += 1;
  if (foe.state === "recover") dmg += 3; // the exposed turn is the reward for reading it
  return dmg;
}

export function intentText(foe, player) {
  if (!foe.alive) return "";
  if (foe.stunned > 0) return `${foe.glyph} ${foe.name}: STUNNED by flare — free turns`;
  if (foe.state === "windup")
    return `${foe.glyph} ${foe.name}: ! WIND-UP — strikes ${foe.dmg} on the marked tile next turn`;
  if (foe.state === "recover")
    return `${foe.glyph} ${foe.name}: RECOVERING — exposed, your hit deals +3`;
  return `${foe.glyph} ${foe.name}: stalking (${foe.note})`;
}

// One enemy turn. Returns log lines; mutates player.hp / foe state.
export function foeTurn(state, foe) {
  const { world, player, rng } = state;
  const log = [];
  if (!foe.alive) return log;
  if (foe.stunned > 0) { foe.stunned--; foe.state = "stalk"; return log; }
  const d = dist(foe, player);
  const seen = d <= 7 || player.gear.has("lantern");

  if (foe.state === "windup") {
    foe.state = "recover";
    const hitTile = foe.target && foe.target.x === player.x && foe.target.y === player.y;
    if (!hitTile) {
      log.push(`${foe.name} strikes the empty marked tile — your sidestep worked. It is exposed.`);
      return log;
    }
    if (player.stance === "swift" && rng.chance(player.gear.has("rope") ? 0.65 : 0.45)) {
      log.push(`${foe.name}'s blow whistles past — SWIFT dodge. It is exposed.`);
      return log;
    }
    if (tileAt(world, player.x, player.y) === '"' && rng.chance(0.5)) {
      log.push(`Tall grass (") swallows ${foe.name}'s aim. It is exposed.`);
      return log;
    }
    let dmg = foe.dmg + (player.stance === "bold" ? 1 : 0);
    if (player.bracing) {
      const blocked = player.gear.has("shield") ? dmg : Math.ceil(dmg / 2);
      dmg -= blocked;
      const counter = player.gear.has("shield") ? 3 : 2;
      foe.hp -= counter;
      log.push(`BRACE: you block ${blocked}, counter for ${counter}. ${foe.name} HP ${Math.max(0, foe.hp)}/${foe.maxHp}.`);
      if (foe.hp <= 0) { foe.alive = false; log.push(`${foe.name} falls to your counter.`); state.kills++; }
    }
    if (dmg > 0) {
      player.hp -= dmg;
      log.push(`${foe.name} hits you for ${dmg}. HP ${Math.max(0, player.hp)}/${player.maxHp}.`);
    }
    return log;
  }
  if (foe.state === "recover") { foe.state = "stalk"; return log; }

  // stalk: close in, then telegraph instead of hitting for free.
  if (d <= 1) {
    foe.state = "windup";
    foe.target = { x: player.x, y: player.y };
    if (seen) log.push(`! ${foe.name} winds up on your tile — sidestep, BRACE, flare (f) or kill it first.`);
    return log;
  }
  if (d <= 8) {
    const dx = Math.sign(player.x - foe.x), dy = Math.sign(player.y - foe.y);
    const tries = Math.abs(player.x - foe.x) >= Math.abs(player.y - foe.y)
      ? [[dx, 0], [0, dy]] : [[0, dy], [dx, 0]];
    for (const [mx, my] of tries) {
      const nx = foe.x + mx, ny = foe.y + my;
      const t = tileAt(world, nx, ny);
      if (["#", "^", "T", "&"].includes(t)) continue;
      if (state.foes.some((f) => f.alive && f !== foe && f.x === nx && f.y === ny)) continue;
      if (t === "%" && foe.kind === "goat") {
        foe.state = "recover";
        log.push(`Scree (%) stops the Crag Goat cold — it is exposed.`);
        return log;
      }
      foe.x = nx; foe.y = ny;
      if (t === "~") { foe.hp -= 1; log.push(`${foe.name} skids on ice (~), -1 HP.`); }
      if (foe.hp <= 0) { foe.alive = false; state.kills++; log.push(`${foe.name} falls.`); }
      break;
    }
    if (dist(foe, player) <= 1 && foe.alive) {
      foe.state = "windup";
      foe.target = { x: player.x, y: player.y };
      if (seen) log.push(`! ${foe.name} winds up on your tile — sidestep, BRACE, flare (f) or kill it first.`);
    }
  }
  return log;
}
