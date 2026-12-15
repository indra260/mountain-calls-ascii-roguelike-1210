// combat.js — ordinary encounters as a real choice. Every foe telegraphs:
// it stalks, winds up (!) on marked tiles, strikes those tiles, then stands
// EXPOSED in recovery. So even a wolf asks a question with six answers —
// sidestep, brace and counter, bold strike, swift dodge, flare, terrain —
// and the wind, the pack, and your momentum change which answer is right.

import { dist, key, DIRS } from "./rng.js";
import { FOE_KINDS } from "./foes.js";
import { tileAt, isSolid, W, H } from "./world.js";

export const STANCES = {
  bold:  { key: "1", name: "BOLD",  text: "+2 damage dealt, +1 taken; at 3 momentum, MOUNTAIN BLOW +4" },
  brace: { key: "2", name: "BRACE", text: "-2 damage taken (shield: none, counter 2), -1 dealt" },
  swift: { key: "3", name: "SWIFT", text: "move 2 tiles, -1 damage dealt; downwind steps build momentum" },
};

export const windDir = (state) => DIRS[state.weather.dir];
export function isDownwind(state, from, to) {
  const w = windDir(state);
  return (to.x - from.x) * w.dx + (to.y - from.y) * w.dy > 0;
}

export function gainMomentum(state, n, why, lines) {
  const before = state.player.momentum;
  state.player.momentum = Math.min(3, before + n);
  if (state.player.momentum > before)
    lines.push(`Momentum ${"●".repeat(state.player.momentum)}${"○".repeat(3 - state.player.momentum)} (${why})` +
      (state.player.momentum === 3 ? " — BOLD now lands a MOUNTAIN BLOW." : ""));
}

export function flankedBy(state, foe) {
  // A wolf hits harder while its packmate stands on your other side.
  if (foe.kind !== "wolf") return false;
  return state.foes.some((o) => o !== foe && o.kind === "wolf" && o.hp > 0 &&
    dist(o, state.player) <= 1);
}

export function foeDamage(state, foe) {
  let dmg = foe.dmg;
  if (flankedBy(state, foe)) dmg += 1;
  if (foe.kind === "vulture" && isDownwind(state, foe, state.player)) dmg += 1;
  return dmg;
}

export function playerDamage(state, foe) {
  const p = state.player;
  let dmg = 3 + p.sharpen;
  if (p.stance === "bold") dmg += 2;
  if (p.stance === "brace" || p.stance === "swift") dmg -= 1;
  if (foe.state === "recover") dmg += 3 + (p.gear.has("axe") ? 1 : 0); // EXPOSED
  if (state.blowArmed) dmg += 4;                                        // MOUNTAIN BLOW
  return Math.max(1, dmg);
}

// Damage into the player, through stance and shield. Returns what landed.
export function hurtPlayer(state, raw, source, lines, foe = null) {
  const p = state.player;
  let dmg = raw;
  if (p.stance === "bold") dmg += 1;
  if (p.stance === "brace") {
    if (foe && foe.kind === "warden" && p.gear.has("shield")) dmg = Math.ceil(dmg / 2);
    else if (p.gear.has("shield")) dmg = 0;
    else dmg = Math.max(0, dmg - 2);
  }
  p.hp -= dmg;
  state.stats.dmgTaken += dmg;
  lines.push(dmg > 0
    ? `${source} hits you for ${dmg}. (HP ${Math.max(0, p.hp)}/${p.maxHp})`
    : `${source} breaks on your kite shield — no damage.`);
  if (p.stance === "brace" && foe && p.gear.has("shield") && foe.hp > 0) {
    foe.hp -= 2;
    lines.push(`Counter! The shield rim takes 2 off the ${FOE_KINDS[foe.kind].name}.`);
  }
  if (p.stance === "brace" && state.waitedThisTurn) {
    state.stats.perfectBraces++;
    gainMomentum(state, 1, "perfect brace", lines);
  }
  return dmg;
}

export function markedTiles(state) {
  const out = new Map();
  for (const foe of state.foes)
    if (foe.state === "windup" && foe.hp > 0)
      for (const t of foe.marked) out.set(key(t.x, t.y), foe);
  return out;
}

function occupied(state, x, y, self) {
  return state.foes.some((f) => f !== self && f.hp > 0 && f.x === x && f.y === y);
}

function stepToward(state, foe, target, { fly = false, burrow = false } = {}) {
  // Greedy step that prefers closing distance; deterministic tie-break by
  // direction order, so replays and the playtest bot see the same fight.
  let best = null, bestScore = dist(foe, target);
  for (const d of DIRS) {
    const x = foe.x + d.dx, y = foe.y + d.dy;
    if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1) continue;
    if (x === state.player.x && y === state.player.y) continue;
    if (occupied(state, x, y, foe)) continue;
    const t = tileAt(state.world, x, y);
    if (!fly && !burrow && isSolid(t)) continue;
    if (!burrow && t === "&") continue;
    const score = dist({ x, y }, target);
    if (score < bestScore) { bestScore = score; best = { x, y }; }
  }
  if (best) { foe.x = best.x; foe.y = best.y; return true; }
  return false;
}

function windUp(state, foe, marked, tell, lines) {
  foe.state = "windup";
  foe.marked = marked;
  lines.push(tell);
}

function strike(state, foe, lines) {
  const p = state.player;
  const name = FOE_KINDS[foe.kind].name;
  const onMark = foe.marked.some((t) => t.x === p.x && t.y === p.y);
  if (foe.kind === "goat") {
    // Charge along the marked line until scree, rock, or the player.
    let stopped = "";
    for (const t of foe.marked) {
      const tile = tileAt(state.world, t.x, t.y);
      if (tile === "%" && !p.gear.has("crampons")) { stopped = "scree"; break; }
      if (isSolid(tile)) { stopped = "rock"; break; }
      if (t.x === p.x && t.y === p.y) break;
      if (!occupied(state, t.x, t.y, foe)) { foe.x = t.x; foe.y = t.y; }
    }
    if (stopped) {
      foe.state = "stunned"; foe.stun = 1;
      lines.push(`The goat's charge dies in the ${stopped} — STUNNED, then exposed.`);
      foe.marked = [];
      return;
    }
  }
  if (foe.kind === "marmot" || foe.kind === "vulture") {
    // It arrives beside you whether it lands the blow or not.
    const spot = DIRS.map((d) => ({ x: p.x + d.dx, y: p.y + d.dy }))
      .find((s) => !isSolid(tileAt(state.world, s.x, s.y)) && !occupied(state, s.x, s.y, foe));
    if (spot) { foe.x = spot.x; foe.y = spot.y; }
  }
  if (onMark) hurtPlayer(state, foeDamage(state, foe), `The ${name}`, lines, foe);
  else lines.push(`The ${name} strikes the marked tile — empty ground. It stands EXPOSED.`);
  foe.state = "recover";
  foe.marked = [];
}

// One enemy turn. Returns log lines; mutates foe state and player HP.
export function foeTurn(state, foe) {
  const lines = [];
  const p = state.player;
  const name = FOE_KINDS[foe.kind].name;
  if (foe.hp <= 0 || state.over) return lines;

  if (foe.state === "stunned") {
    if (--foe.stun <= 0) { foe.state = "recover"; lines.push(`The ${name} shakes it off — EXPOSED.`); }
    return lines;
  }
  if (foe.state === "recover") {
    foe.state = foe.kind === "marmot" && dist(foe, p) > 2 ? "burrowed" : "stalk";
    return lines;
  }
  if (foe.state === "windup") { strike(state, foe, lines); return lines; }

  if (foe.kind === "bandit" && foe.state === "flee") {
    // Runs for the nearest pass edge with your supplies. Catch it or not.
    const edge = { x: foe.x < W / 2 ? 1 : W - 2, y: foe.y };
    if (Math.abs(foe.x - edge.x) <= 1) {
      foe.escaped = true;
      lines.push(`The bandit slips off the pass with your ${foe.loot}. Gone.`);
    } else stepToward(state, foe, edge);
    return lines;
  }

  const d = dist(foe, p);
  const playerTile = tileAt(state.world, p.x, p.y);

  switch (foe.kind) {
    case "wolf": case "beast": case "warden": {
      if (foe.kind === "warden") {
        foe.slowTick = !foe.slowTick;
        if (d <= 2) {
          const dx = Math.sign(p.x - foe.x), dy = Math.sign(p.y - foe.y);
          const marked = [-1, 0, 1].map((i) => ({
            x: foe.x + dx + (dy !== 0 ? i : 0), y: foe.y + dy + (dx !== 0 ? i : 0),
          }));
          windUp(state, foe, marked,
            `! The Stone Warden raises both arms — a three-tile SWEEP is marked.`, lines);
        } else if (foe.slowTick) stepToward(state, foe, p);
        break;
      }
      if (d <= 1) windUp(state, foe, [{ x: p.x, y: p.y }],
        `! The ${name} winds up on your tile${flankedBy(state, foe) ? " — FLANKED, +1 damage" : ""}.`, lines);
      else if (d <= 9) stepToward(state, foe, p);
      break;
    }
    case "bandit": {
      if (d <= 1) {
        const steal = p.tonics > 0 ? "tonic" : p.flares > 0 ? "flare" : null;
        if (steal) {
          if (steal === "tonic") p.tonics--; else p.flares--;
          foe.loot = steal; foe.state = "flee";
          lines.push(`The Toll Bandit snatches a ${steal} and RUNS for the pass edge — chase it or let it go!`);
        } else windUp(state, foe, [{ x: p.x, y: p.y }],
          `! Nothing to steal — the bandit winds up a knife blow instead.`, lines);
      } else if (d <= 9) stepToward(state, foe, p);
      break;
    }
    case "goat": {
      const sameRow = foe.y === p.y, sameCol = foe.x === p.x;
      const reach = 4 + (isDownwind(state, foe, p) ? 1 : 0);
      if ((sameRow || sameCol) && d >= 2 && d <= reach) {
        const dx = Math.sign(p.x - foe.x), dy = Math.sign(p.y - foe.y);
        const marked = [];
        for (let i = 1; i <= d; i++) marked.push({ x: foe.x + dx * i, y: foe.y + dy * i });
        windUp(state, foe, marked,
          `! The Crag Goat paws the ground — its charge line is marked${reach > 4 ? " (wind stretches it)" : ""}. Step off the line or brace.`, lines);
      } else if (d <= 9) stepToward(state, foe, p);
      break;
    }
    case "vulture": {
      if (playerTile === '"') {
        if (d <= 6) lines.push(`The vulture circles — tall grass breaks its aim.`);
      } else if (d <= 3) windUp(state, foe, [{ x: p.x, y: p.y }],
        `! The Storm Vulture folds its wings — swoop marked on your tile${isDownwind(state, foe, p) ? ", downwind +1" : ""}.`, lines);
      else if (d <= 10) stepToward(state, foe, p, { fly: true });
      break;
    }
    case "marmot": {
      if (d <= 1) windUp(state, foe, [{ x: p.x, y: p.y }],
        `! The mound under your boots heaves — the marmot pops up HERE. Step off or brace.`, lines);
      else if (d <= 8) stepToward(state, foe, p, { burrow: true });
      break;
    }
  }
  return lines;
}

// Panel text: what this foe does next, with exact damage if you carry the
// storm lantern, a honest range if you do not.
export function intentText(state, foe) {
  const p = state.player;
  const dmg = foeDamage(state, foe);
  const dmgText = p.gear.has("lantern") ? `${dmg}` : `${Math.max(1, dmg - 1)}–${dmg + 1}`;
  switch (foe.state) {
    case "windup":
      return `! WINDS UP — strikes the marked tile${foe.marked.length > 1 ? "s" : ""} for ${dmgText}` +
        (flankedBy(state, foe) ? " (FLANKED +1)" : "") + ". Sidestep, brace, or kill it first.";
    case "recover": return `EXPOSED — your hits land +3${p.gear.has("axe") ? " (+1 axe)" : ""}. Strike now.`;
    case "stunned": return `STUNNED ${foe.stun} more turn${foe.stun > 1 ? "s" : ""}, then exposed.`;
    case "flee": return `FLEEING with your ${foe.loot} — kill it to get it back, plus one more.`;
    case "burrowed": return p.gear.has("lantern")
      ? "burrowed — the lantern shows the mound; it pops up beside you."
      : "burrowed — watch for the mound beside your boots.";
    default:
      if (foe.kind === "bandit") return `stalks your pack — adjacent, it steals and runs.`;
      if (foe.kind === "goat") return `stalks — on your row or column it marks a charge line.`;
      if (foe.kind === "vulture") return `circles — within 3 it marks a swoop; grass breaks its aim.`;
      if (foe.kind === "warden") return `guards — within 2 it marks a three-tile sweep for ${dmgText}.`;
      return `stalks — adjacent, it winds up on your tile for ${dmgText}.`;
  }
}
