// game.js — run state and turn rules: move, bump-attack, stance, momentum,
// gear, wayshrine choices, the quest, the storming return, death and the
// graded outcome. Rendering lives in render.js; foe behaviour in combat.js.

import { makeRng, dist, DIRS, key } from "./rng.js";
import { buildWorld, changePass, spreadStorm, passable, tileAt, regionOf, GEAR } from "./world.js";
import { spawnFoes, spawnHunter, FOE_KINDS } from "./foes.js";
import { foeTurn, playerDamage, hurtPlayer, gainMomentum, isDownwind, windDir } from "./combat.js";

export const BOONS = {
  heart:  { name: "Stone Heart", text: "+4 max HP and heal 4" },
  flares: { name: "Signal Cache", text: "+2 flares" },
  tonics: { name: "Herb Bundle", text: "+2 tonics" },
  sharpen:{ name: "Whetstone", text: "+1 base damage, all run" },
  ward:   { name: "Storm Ward", text: "return ice never bites or slides you" },
  reveal: { name: "Far Sight", text: "every gear piece shows on the panel" },
};

export function newRun(seedText) {
  const world = buildWorld(seedText);
  const rng = makeRng(seedText + ":run");
  const state = {
    seedText, world, rng,
    player: {
      x: world.start.x, y: world.start.y, hp: 20, maxHp: 20,
      stance: "bold", gear: new Set(), tonics: 1, flares: 1,
      momentum: 0, sharpen: 0, stormWard: false, reveal: false,
    },
    foes: spawnFoes(world, rng, "out"),
    turn: 0, phase: "out", questDone: false, clueRead: false,
    over: false, outcome: null, pendingShrine: null, waitedThisTurn: false,
    blowArmed: false, storm: 0,
    weather: { dir: rng.int(4), turnsLeft: 6 },
    seenRegions: new Set([regionOf(world.start.x, world.start.y)]),
    stats: { foesFelled: 0, dmgTaken: 0, dmgDealt: 0, gearFound: 0,
             shrinesUsed: 0, perfectBraces: 0, blows: 0, stolen: 0, recovered: 0 },
    log: [
      `Seed ${seedText}: ${world.quest.verb} ${world.quest.name}. A true clue (?) waits mid-pass.`,
      "Every foe telegraphs (!). Sidestep, brace, or strike it EXPOSED.",
    ],
  };
  return state;
}

function say(state, lines) {
  for (const line of lines) if (line) state.log.push(line);
  if (state.log.length > 60) state.log.splice(0, state.log.length - 60);
}

function finishQuest(state, lines) {
  state.questDone = true;
  state.phase = "return";
  lines.push(`QUEST DONE: ${state.world.quest.done}. Now get home to the trailhead (X).`);
  lines.push(...changePass(state.world, state.rng));
  const hunters = spawnFoes(state.world, state.rng, "return");
  state.foes.push(...hunters);
  lines.push("The changed pass is not empty: fresh foes hunt the way home.");
}

function win(state, lines) {
  state.over = true;
  state.outcome = "won";
  lines.push("You step off the pass alive. The mountain lets you go — this time.");
}

function die(state, lines) {
  state.over = true;
  state.outcome = "died";
  lines.push("Death ends the run. The pass keeps what it caught.");
}

export function gradeRun(state) {
  const s = state.stats, p = state.player;
  const score = s.foesFelled * 12 + s.gearFound * 15 + s.shrinesUsed * 10 +
    s.perfectBraces * 6 + s.blows * 8 + Math.max(0, p.hp) * 4 -
    Math.floor(state.turn / 4) - s.dmgTaken;
  const grade = state.outcome !== "won" ? "—"
    : score >= 190 ? "S" : score >= 150 ? "A" : score >= 110 ? "B" : score >= 70 ? "C" : "D";
  return { score, grade };
}

function stepOn(state, lines) {
  const p = state.player, world = state.world;
  const t = tileAt(world, p.x, p.y);
  state.seenRegions.add(regionOf(p.x, p.y));

  const gear = world.gearItems.find((g) => !g.taken && g.x === p.x && g.y === p.y);
  if (gear) {
    gear.taken = true;
    p.gear.add(gear.kind);
    state.stats.gearFound++;
    lines.push(`GEAR: ${GEAR[gear.kind].name} (${GEAR[gear.kind].glyph}) — ${GEAR[gear.kind].job}; ${GEAR[gear.kind].second}.`);
  }
  if (t === "?" && !state.clueRead) {
    state.clueRead = true;
    lines.push("TRUE CLUE: " + world.clue.text);
  }
  if (t === "t") { world.tiles[p.y][p.x] = "."; p.tonics++; lines.push("Picked up a tonic (Q)."); }
  if (t === "f") { world.tiles[p.y][p.x] = "."; p.flares++; lines.push("Picked up a flare (F)."); }
  if (t === "*") {
    const fire = world.fires.find((f) => f.x === p.x && f.y === p.y && f.lit);
    if (fire) {
      fire.lit = false;
      const healed = Math.min(5, p.maxHp - p.hp);
      p.hp += healed;
      lines.push(`Campfire: warm hands, +${healed} HP. It will not burn twice.`);
    }
  }
  const shrine = world.shrines.find((s) => !s.used && s.x === p.x && s.y === p.y);
  if (shrine && !state.pendingShrine) {
    if (!shrine.boons) shrine.boons = state.rng.shuffle(Object.keys(BOONS)).slice(0, 2);
    state.pendingShrine = shrine;
    lines.push(`WAYSHRINE: choose one boon — [4] ${BOONS[shrine.boons[0]].name}: ${BOONS[shrine.boons[0]].text}` +
      ` · [5] ${BOONS[shrine.boons[1]].name}: ${BOONS[shrine.boons[1]].text}. Walking away keeps both unchosen.`);
  }
  if (t === "~" && !p.gear.has("crampons") && !p.stormWard) {
    hurtPlayer(state, 1, "The ice", lines);
    const w = windDir(state);
    const sx = p.x + w.dx, sy = p.y + w.dy;
    if (passable(world, p, sx, sy) === true && !foeAt(state, sx, sy)) {
      p.x = sx; p.y = sy;
      lines.push(`Bare boots slide ${w.arrow} ${w.name} with the wind. Crampons (c) end this.`);
    }
  }
  if (t === "=" && !p.gear.has("rope") && state.rng.chance(0.35)) {
    hurtPlayer(state, 1, "Loose scree on the shortcut", lines);
    lines.push("The chute shifts under you. Climbing rope (r) makes it safe.");
  }
  // Quest ground.
  const q = world.quest;
  if (!state.questDone && p.x === q.x && p.y === q.y) {
    if (q.kind === "relic") finishQuest(state, lines);
    else if (q.kind === "curse") {
      if (p.gear.has("axe")) finishQuest(state, lines);
      else {
        hurtPlayer(state, 2, "The curse", lines);
        lines.push("Bare hands cannot break the Curse Stone — find the ice axe (a).");
        p.x = state.prevPos.x; p.y = state.prevPos.y;
      }
    }
    // beast: the quest is the foe standing here; handled on its death.
  }
  if (t === "X") {
    if (state.questDone) win(state, lines);
    else lines.push("The trailhead (X) is home — but the quest is not done. The mountain is still calling.");
  }
}

const foeAt = (state, x, y) => state.foes.find((f) => f.hp > 0 && f.x === x && f.y === y);

function attack(state, foe, lines) {
  const p = state.player;
  state.blowArmed = p.stance === "bold" && p.momentum >= 3;
  const blow = state.blowArmed;
  if (blow) { p.momentum = 0; state.stats.blows++; }
  const wasExposed = foe.state === "recover";
  const dmg = playerDamage(state, foe);
  state.blowArmed = false;
  foe.hp -= dmg;
  state.stats.dmgDealt += dmg;
  lines.push(`${blow ? "MOUNTAIN BLOW! " : ""}You hit the ${FOE_KINDS[foe.kind].name} for ${dmg}` +
    `${wasExposed ? " (EXPOSED)" : ""}. (${Math.max(0, foe.hp)}/${foe.maxHp})`);
  if (wasExposed && foe.hp > 0) gainMomentum(state, 1, "exposed strike", lines);
  if (foe.hp <= 0) {
    state.stats.foesFelled++;
    lines.push(`The ${FOE_KINDS[foe.kind].name} is down.`);
    if (foe.loot) {
      if (foe.loot === "tonic") p.tonics += 2; else p.flares += 2;
      state.stats.recovered++;
      lines.push(`You recover your ${foe.loot} — and take one of its own. (+2 ${foe.loot}s)`);
      foe.loot = null;
    }
    if (foe.kind === "beast" && !state.questDone) finishQuest(state, lines);
  }
}

function endTurn(state, lines) {
  state.turn++;
  for (const foe of state.foes) {
    if (state.over) break;
    const before = state.player.tonics + state.player.flares;
    lines.push(...foeTurn(state, foe));
    if (state.player.tonics + state.player.flares < before) state.stats.stolen++;
    if (foe.hp <= 0 && foe.kind === "beast" && !state.questDone) finishQuest(state, lines);
  }
  state.foes = state.foes.filter((f) => f.hp > 0 && !f.escaped);
  // The wind walks the compass; every turn of it is announced by the panel.
  if (--state.weather.turnsLeft <= 0) {
    state.weather.dir = (state.weather.dir + 1 + state.rng.int(2)) % 4;
    state.weather.turnsLeft = 6;
    const w = windDir(state);
    lines.push(`The wind swings ${w.arrow} ${w.name}. Goat charges stretch downwind; ice slides ${w.name}.`);
  }
  if (state.phase === "return" && !state.over) {
    state.storm++;
    if (state.storm % 5 === 0) {
      const spread = spreadStorm(state.world, state.rng, 2);
      if (spread) lines.push(`STORM METER ${state.storm}: ice spreads over ${spread} more tiles. Do not dawdle.`);
    }
    if (state.storm % 12 === 0) {
      const hunter = spawnHunter(state.world, state.rng, state.player);
      if (hunter) {
        state.foes.push(hunter);
        lines.push("A hunter wolf picks up your trail in the storm.");
      }
    }
  }
  if (state.player.hp <= 0 && !state.over) die(state, lines);
  state.waitedThisTurn = false;
}

// One player action. Stance changes are free (the choice is the game);
// everything else is a turn, and every foe answers it.
export function act(state, action) {
  const lines = [];
  const p = state.player;
  if (state.over) return lines;

  if (action.type === "stance") {
    p.stance = action.stance;
    lines.push(`Stance: ${action.stance.toUpperCase()}.`);
    say(state, lines);
    return lines;
  }
  if (action.type === "boon") {
    const shrine = state.pendingShrine;
    if (!shrine) return lines;
    const kind = shrine.boons[action.idx];
    shrine.used = true;
    state.pendingShrine = null;
    state.stats.shrinesUsed++;
    if (kind === "heart") { p.maxHp += 4; p.hp = Math.min(p.maxHp, p.hp + 4); }
    if (kind === "flares") p.flares += 2;
    if (kind === "tonics") p.tonics += 2;
    if (kind === "sharpen") p.sharpen += 1;
    if (kind === "ward") p.stormWard = true;
    if (kind === "reveal") p.reveal = true;
    lines.push(`WAYSHRINE: you take ${BOONS[kind].name} — ${BOONS[kind].text}. The other offering fades.`);
    endTurn(state, lines);
    say(state, lines);
    return lines;
  }
  if (state.pendingShrine && action.type === "move") {
    lines.push("You leave the wayshrine unanswered. It will wait.");
    state.pendingShrine = null;
  }

  if (action.type === "tonic") {
    if (p.tonics <= 0) { lines.push("No tonics left."); say(state, lines); return lines; }
    p.tonics--;
    const healed = Math.min(6, p.maxHp - p.hp);
    p.hp += healed;
    lines.push(`Tonic: +${healed} HP. (${p.tonics} left)`);
    endTurn(state, lines);
  } else if (action.type === "flare") {
    if (p.flares <= 0) { lines.push("No flares left."); say(state, lines); return lines; }
    p.flares--;
    let caught = 0;
    for (const foe of state.foes) {
      if (foe.hp > 0 && dist(foe, p) <= 3 && foe.state !== "burrowed") {
        foe.state = "stunned";
        foe.stun = 2 + (isDownwind(state, p, foe) ? 1 : 0);
        foe.marked = [];
        caught++;
      }
    }
    lines.push(caught
      ? `Flare! ${caught} foe${caught > 1 ? "s" : ""} blinded and STUNNED (downwind foes burn longer).`
      : "Flare! Nothing close enough to blind — the light dies on the snow.");
    endTurn(state, lines);
  } else if (action.type === "wait") {
    state.waitedThisTurn = true;
    lines.push(p.stance === "brace" ? "You brace and wait for the blow." : "You wait a turn, watching the pass.");
    endTurn(state, lines);
  } else if (action.type === "move") {
    const steps = p.stance === "swift" ? 2 : 1;
    let moved = false;
    for (let i = 0; i < steps && !state.over; i++) {
      const nx = p.x + action.dx, ny = p.y + action.dy;
      const foe = foeAt(state, nx, ny);
      if (foe && foe.state !== "burrowed") { attack(state, foe, lines); moved = true; break; }
      const can = passable(state.world, p, nx, ny);
      if (can === false) {
        if (i === 0) lines.push("Rock and pine say no. The trail goes around.");
        break;
      }
      state.prevPos = { x: p.x, y: p.y };
      p.x = nx; p.y = ny; moved = true;
      if (can === "bramble") {
        state.world.tiles[ny][nx] = ".";
        hurtPlayer(state, 1, "The bramble", lines);
        lines.push("You tear through bramble (&) bare-handed. An ice axe (a) cuts it clean.");
      }
      if (tileAt(state.world, nx, ny) === "&" && p.gear.has("axe")) {
        state.world.tiles[ny][nx] = ".";
        lines.push("The ice axe cuts the bramble open.");
      }
      stepOn(state, lines);
      if (p.stance === "swift" && isDownwind(state, state.prevPos, p) && i === steps - 1)
        gainMomentum(state, 1, "swift downwind", lines);
    }
    if (moved) endTurn(state, lines);
  }
  say(state, lines);
  return lines;
}

export function nearbyFoes(state, radius = 9) {
  return state.foes
    .filter((f) => f.hp > 0 && dist(f, state.player) <= radius)
    .sort((a, b) => dist(a, state.player) - dist(b, state.player) || a.id - b.id);
}
