// game.js — run state and turn rules: move, bump-attack, stance, gear, quest,
// the changed return, death and victory outcomes. Rendering lives in render.js.
import { makeRng, dist } from "./rng.js";
import { buildWorld, changePass, passable, tileAt, regionOf, GEAR } from "./world.js";
import { spawnFoes, foeTurn, playerDamage, STANCES } from "./combat.js";

export function newRun(seedText) {
  const world = buildWorld(seedText);
  const rng = makeRng(seedText + ":run");
  const state = {
    world, rng, seed: String(seedText), turn: 0, phase: "out", // out -> return -> won|dead
    player: {
      x: world.start.x, y: world.start.y, hp: 24, maxHp: 24,
      stance: "bold", bracing: false, gear: new Set(), tonics: 1, flares: 1,
    },
    foes: spawnFoes(world, rng, "out"),
    visited: new Set([0]), kills: 0, clueRead: false, questDone: false,
    changedNotes: [], outcome: null,
    log: [
      `Seed ${seedText}. Quest: ${world.quest.name}.`,
      "Find the true clue (?) in Region 2, gear up, cross all 9 regions.",
      "Every foe telegraphs: ! wind-up, marked tile, then it is exposed.",
    ],
  };
  return state;
}

function say(state, lines) {
  for (const line of [].concat(lines)) if (line) state.log.push(line);
  state.log = state.log.slice(-40);
}

function endTurn(state) {
  state.turn++;
  for (const foe of state.foes) say(state, foeTurn(state, foe));
  state.player.bracing = false;
  state.visited.add(regionOf(state.player.x, state.player.y));
  if (state.player.hp <= 0 && state.phase !== "dead") {
    state.phase = "dead";
    state.outcome = {
      title: "DEATH ENDS THE RUN",
      lines: [
        `The mountain keeps another @. Seed ${state.seed}, turn ${state.turn}.`,
        `Quest: ${state.world.quest.name} — ${state.questDone ? "done, lost on the way back" : "unfinished"}.`,
        `Regions reached: ${state.visited.size}/9 · Foes felled: ${state.kills} · Gear: ${[...state.player.gear].join(", ") || "none"}.`,
        "Press N for a new seed, R to retry this seed and read the wind-ups.",
      ],
    };
    say(state, "You die. Death ends the run.");
  }
}

function finishQuest(state, how) {
  state.questDone = true;
  state.phase = "return";
  state.changedNotes = changePass(state.world, state.rng);
  state.foes = state.foes.filter((f) => f.alive);
  state.foes.push(...spawnFoes(state.world, state.rng, "return"));
  say(state, [
    how,
    state.world.quest.done,
    "THE PASS HAS CHANGED: " + state.changedNotes.join("; ") + ".",
    "New foes hunt the way back. Reach X in Region 1 to finish the run.",
  ]);
}

function win(state) {
  state.phase = "won";
  state.outcome = {
    title: "THE MOUNTAIN LETS YOU GO — RUN WON",
    lines: [
      `Quest complete: ${state.world.quest.name}. Seed ${state.seed}, ${state.turn} turns.`,
      `HP left ${state.player.hp}/${state.player.maxHp} · Regions visited ${state.visited.size}/9 · Foes felled ${state.kills}.`,
      `Gear carried home: ${[...state.player.gear].map((g) => GEAR[g].name).join(", ") || "none"}.`,
      "The pass changed behind you and you read every wind-up. Press N for a new seed.",
    ],
  };
  say(state, "You step off the pass at X. Run won.");
}

function stepOn(state) {
  const { world, player } = state;
  const t = tileAt(world, player.x, player.y);
  for (const item of world.items) {
    if (item.taken || item.x !== player.x || item.y !== player.y) continue;
    item.taken = true;
    if (item.kind === "gear") {
      player.gear.add(item.id);
      say(state, `Gear found: ${GEAR[item.id].name} (${item.glyph}) — ${GEAR[item.id].text}.`);
    } else if (item.kind === "tonic") {
      player.tonics++;
      say(state, `Tonic (+) in the pack. Press Q to drink (+8 HP). Tonics: ${player.tonics}.`);
    } else {
      player.flares++;
      say(state, `Flare (f) in the pack. Press F to stun every foe within 3. Flares: ${player.flares}.`);
    }
  }
  if (t === "~" && !player.gear.has("crampons")) {
    player.hp -= 2;
    say(state, `Ice (~) without crampons (c): you fall hard, -2 HP. HP ${Math.max(0, player.hp)}/${player.maxHp}.`);
  } else if (t === "~") say(state, "Crampons bite the ice (~). Safe footing.");
  if (t === "&" && player.gear.has("axe")) {
    world.tiles[player.y][player.x] = ".";
    say(state, "Your ice axe cuts the bramble (&) away.");
  }
  if (t === "*") {
    const healed = Math.min(6, player.maxHp - player.hp);
    player.hp += healed;
    world.tiles[player.y][player.x] = ",";
    say(state, `Campfire (*): rest, +${healed} HP. The fire is spent.`);
  }
  if (t === "?") {
    state.clueRead = true;
    say(state, "TRUE CLUE: " + world.quest.clue);
  }
  if (t === "X" && state.phase === "return") win(state);
  else if (t === "X") say(state, "Trailhead exit X. Leaving now abandons the quest — finish it first.");
}

export function act(state, action) {
  if (state.phase === "dead" || state.phase === "won") return state;
  const { world, player } = state;

  if (action.type === "stance") {
    player.stance = action.stance;
    say(state, `Stance: ${STANCES[action.stance].name} — ${STANCES[action.stance].text}. (Free switch; the choice bites on your next action.)`);
    return state;
  }
  if (action.type === "tonic") {
    if (player.tonics <= 0) { say(state, "No tonics left. Spending the last one earlier was the choice."); return state; }
    player.tonics--;
    player.hp = Math.min(player.maxHp, player.hp + 8);
    say(state, `You drink a tonic (+8 HP). HP ${player.hp}/${player.maxHp}. That was a turn — foes move.`);
    endTurn(state);
    return state;
  }
  if (action.type === "flare") {
    if (player.flares <= 0) { say(state, "No flares left."); return state; }
    player.flares--;
    let hit = 0;
    for (const foe of state.foes)
      if (foe.alive && dist(foe, player) <= 3) { foe.stunned = 2; foe.state = "stalk"; hit++; }
    say(state, `Flare! ${hit} foe(s) stunned for 2 turns — strike the exposed, or walk away.`);
    endTurn(state);
    return state;
  }
  if (action.type === "wait") {
    player.bracing = player.stance === "brace";
    say(state, player.bracing
      ? "You BRACE behind your guard, inviting the telegraphed blow to counter it."
      : "You wait a turn, watching the intents.");
    endTurn(state);
    return state;
  }
  if (action.type === "move") {
    const steps = player.stance === "swift" ? 2 : 1;
    for (let s = 0; s < steps; s++) {
      const nx = player.x + action.dx, ny = player.y + action.dy;
      const foe = state.foes.find((f) => f.alive && f.x === nx && f.y === ny);
      if (foe) {
        const dmg = playerDamage(player, foe);
        foe.hp -= dmg;
        say(state, `You strike ${foe.name} for ${dmg}${foe.state === "recover" ? " (exposed! +3)" : ""}. Its HP ${Math.max(0, foe.hp)}/${foe.maxHp}.`);
        if (foe.hp <= 0) {
          foe.alive = false; state.kills++;
          say(state, `${foe.name} falls.`);
          if (foe.kind === "beast" && !state.questDone)
            finishQuest(state, "The Pass Beast breaks and flees over the ridge — driven out.");
        }
        break;
      }
      const t = tileAt(world, nx, ny);
      if (t === world.quest.glyph && world.quest.id !== "beast" && !state.questDone) {
        if (world.quest.id === "curse" && !player.gear.has("axe")) {
          say(state, "The Curse Stone (O) will not break bare-handed — the ice axe (a) gates this. Find it in Region 3.");
          return state;
        }
        player.x = nx; player.y = ny;
        world.tiles[ny][nx] = ".";
        finishQuest(state, world.quest.id === "relic"
          ? "You lift the Sun Relic ($) from the Summit Cairn."
          : "Your axe splits the Curse Stone (O). The curse breaks.");
        break;
      }
      const gate = passable(world, player, nx, ny);
      if (!gate.ok) {
        say(state, `Blocked by ${gate.why}.`);
        return state;
      }
      player.x = nx; player.y = ny;
      stepOn(state);
      if (state.phase === "won" || state.phase === "dead") return state;
      if (s === 0 && steps === 2) continue;
    }
    endTurn(state);
    return state;
  }
  return state;
}

export function nearbyFoes(state) {
  return state.foes
    .filter((f) => f.alive && (dist(f, state.player) <= 8 || state.player.gear.has("lantern")))
    .sort((a, b) => dist(a, state.player) - dist(b, state.player));
}
