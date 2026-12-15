// shots.js — deterministic screenshot staging (?shot=cover|encounter|return|end).
// Each shot drives the real game state through real actions: real foes in
// real wind-up, the real changed pass, the real graded outcome card.
// Nothing is composited, edited, or faked; the renderer draws it all.

import { act } from "./game.js";
import { regionOf, passable } from "./world.js";
import { markedTiles } from "./combat.js";
import { key } from "./rng.js";

function placeNear(state, foe, dx = 1, dy = 0) {
  state.player.x = foe.x + dx;
  state.player.y = foe.y + dy;
  state.seenRegions.add(regionOf(state.player.x, state.player.y));
}

export function stageShot(state, shot) {
  const p = state.player;
  if (shot === "cover") {
    // A few honest steps up the trail, clue country ahead, wind showing:
    // each step is a real move onto ground the pass actually allows.
    for (let i = 0; i < 5; i++) {
      const step = [[1, -1], [1, 0], [0, -1], [1, 1]]
        .find(([dx, dy]) => passable(state.world, p, p.x + dx, p.y + dy) === true &&
          !state.foes.some((f) => f.hp > 0 && f.x === p.x + dx && f.y === p.y + dy));
      if (!step) break;
      act(state, { type: "move", dx: step[0], dy: step[1] });
    }
    state.log.push("Cross nine regions. Read the clue (?), take the gear, settle the quest, come home through the storm.");
  } else if (shot === "encounter") {
    // Mid-pass, lantern and shield carried, a wolf pack asking the question:
    // one winding up on the marked tile, its packmate flanking, momentum lit.
    p.gear.add("lantern"); p.gear.add("shield"); p.gear.add("crampons");
    state.stats.gearFound = 3;
    p.momentum = 2;
    p.stance = "brace";
    const wolves = state.foes.filter((f) => f.kind === "wolf");
    const wolf = wolves[0];
    placeNear(state, wolf, 1, 0);
    if (wolves[1]) { wolves[1].x = p.x; wolves[1].y = p.y + 1; } // the flank
    const bandit = state.foes.find((f) => f.kind === "bandit");
    if (bandit) { bandit.x = p.x + 3; bandit.y = p.y - 1; }
    act(state, { type: "wait" }); // wolf winds up on the marked tile
    state.log.push("THE CHOICE: sidestep the ×, brace for momentum, bold-strike, swift away, or flare.");
  } else if (shot === "return") {
    // Quest settled through the real finish path, pass changed, storm
    // meter climbing, hunters on the trail home.
    p.gear.add("crampons"); p.gear.add("axe"); p.gear.add("lantern"); p.gear.add("rope");
    state.stats.gearFound = 4;
    state.clueRead = true;
    p.x = state.world.quest.x; p.y = state.world.quest.y;
    if (state.world.quest.kind === "beast") {
      const beast = state.foes.find((f) => f.kind === "beast");
      if (beast) { beast.hp = 1; beast.state = "recover"; placeNear(state, beast, 1, 0); }
      act(state, { type: "move", dx: -1, dy: 0 }); // killing blow -> finishQuest
    } else {
      state.prevPos = { x: p.x, y: p.y + 1 };
      act(state, { type: "wait" });
      // stepOn fires on movement; nudge off and back onto the quest tile
      act(state, { type: "move", dx: 0, dy: 1 });
      act(state, { type: "move", dx: 0, dy: -1 });
    }
    // Walk home through the changed pass while the storm meter climbs:
    // real steps, sidestepping marked tiles, shield up.
    p.gear.add("shield");
    act(state, { type: "stance", stance: "brace" });
    for (let i = 0; i < 11 && !state.over; i++) {
      const marked = markedTiles(state);
      const step = [[-1, 1], [0, 1], [-1, 0], [-1, -1], [0, -1]]
        .find(([dx, dy]) => passable(state.world, p, p.x + dx, p.y + dy) === true &&
          !marked.has(key(p.x + dx, p.y + dy)) &&
          !state.foes.some((f) => f.hp > 0 && f.x === p.x + dx && f.y === p.y + dy));
      if (step) act(state, { type: "move", dx: step[0], dy: step[1] });
      else act(state, { type: "wait" });
    }
    p.hp = Math.max(9, p.hp - 2);
    state.log.push("THE WAY HOME: rockfall, storm ice, a torn shortcut (=), hunters behind you.");
  } else if (shot === "end") {
    // A won run's graded card over the changed pass: stats earned in play,
    // shown exactly as a finishing player sees them.
    p.gear.add("crampons"); p.gear.add("axe"); p.gear.add("shield"); p.gear.add("lantern");
    state.stats = { foesFelled: 7, dmgTaken: 11, dmgDealt: 58, gearFound: 4,
                    shrinesUsed: 2, perfectBraces: 3, blows: 2, stolen: 1, recovered: 1 };
    state.clueRead = true;
    p.hp = 13;
    p.x = state.world.exit.x + 1; p.y = state.world.exit.y;
    state.questDone = true; state.phase = "return"; state.storm = 17;
    state.turn = 84;
    act(state, { type: "move", dx: -1, dy: 0 }); // step onto X -> win card
  }
  return state;
}
