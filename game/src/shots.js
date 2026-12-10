// shots.js — deterministic screenshot staging (?shot=cover|encounter|return|end).
// Each shot drives the real game state: real foes in real wind-up, the real changed
// pass, the real outcome card. Nothing is composited or faked.
import { act } from "./game.js";
import { makeFoe } from "./combat.js";
import { regionCenter } from "./world.js";

export function stageShot(state, shot) {
  const { world, player } = state;
  if (shot === "cover") {
    // Opening frame: @ at the Trailhead, quest/clue/gear panels all readable,
    // lantern already found so intents show, a wolf stalking in Region 2.
    player.gear.add("lantern");
    const lantern = world.items.find((i) => i.id === "lantern");
    if (lantern) lantern.taken = true;
    state.turn = 3;
    state.log.push("Arrows/WASD move and bump-attack. 1/2/3 stance. . wait/brace. Q tonic. F flare.");
    return state;
  }
  if (shot === "encounter") {
    // The first-place measure, on screen: an ordinary wolf + bandit both winding
    // up on @, who stands on scree with gear, HP spent, stance choice listed.
    const c = regionCenter(4);
    player.x = c.x; player.y = c.y;
    world.tiles[c.y][c.x] = "%";
    player.hp = 17;
    player.stance = "brace";
    for (const id of ["crampons", "axe", "lantern", "shield"]) {
      player.gear.add(id);
      const item = world.items.find((i) => i.id === id);
      if (item) item.taken = true;
    }
    state.clueRead = true;
    state.visited = new Set([0, 1, 2, 3, 4]);
    state.turn = 41;
    const wolf = makeFoe("wolf", c.x + 1, c.y);
    wolf.state = "windup"; wolf.target = { x: player.x, y: player.y }; wolf.hp = 4;
    const bandit = makeFoe("bandit", c.x, c.y - 1);
    bandit.state = "windup"; bandit.target = { x: player.x, y: player.y };
    const goat = makeFoe("goat", c.x - 3, c.y + 2);
    goat.state = "recover";
    state.foes = [wolf, bandit, goat,
      ...state.foes.filter((f) => f.region > 5)];
    state.log.push(
      "TRUE CLUE: " + world.quest.clue,
      "! Pass Wolf winds up on your tile — sidestep, BRACE, flare (f) or kill it first.",
      "! Toll Bandit winds up on your tile. Crag Goat is RECOVERING — exposed, +3 damage.",
      "You stand on scree (%) in BRACE stance with the Kite Shield: block all, counter 3 — or sidestep and strike the goat.",
    );
    return state;
  }
  if (shot === "return") {
    // Quest done for real through act(): walk onto the goal, the pass changes.
    for (const id of ["crampons", "axe", "lantern", "shield", "rope"]) player.gear.add(id);
    state.clueRead = true;
    state.visited = new Set([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    player.hp = 15;
    state.turn = 96;
    if (world.quest.id === "beast") {
      const beast = state.foes.find((f) => f.kind === "beast");
      if (beast) { beast.hp = 1; beast.state = "recover"; }
      player.x = world.goal.x - 1; player.y = world.goal.y;
      act(state, { type: "move", dx: 1, dy: 0 });
    } else {
      player.x = world.goal.x - 1; player.y = world.goal.y;
      act(state, { type: "move", dx: 1, dy: 0 });
    }
    // Step back toward home so the changed pass and X are the story.
    const c = regionCenter(4);
    player.x = c.x; player.y = c.y;
    return state;
  }
  if (shot === "end") {
    stageShot(state, "return");
    const exit = world.exit;
    player.x = exit.x + 1; player.y = exit.y;
    act(state, { type: "move", dx: -1, dy: 0 });
    return state;
  }
  return state;
}
