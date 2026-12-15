// selftest.mjs — mechanic assertions + greedy bot playtests.
// Run: node tools/selftest.mjs   (exit 0 = every assertion held)
import { newRun, act, gradeRun } from "../game/src/game.js";
import { makeFoe } from "../game/src/foes.js";
import { foeDamage, flankedBy, markedTiles } from "../game/src/combat.js";
import { tileAt, isSolid, W, H } from "../game/src/world.js";
import { dist, key } from "../game/src/rng.js";

let passed = 0, failed = 0;
function check(name, cond, detail = "") {
  if (cond) { passed++; console.log("  ok  " + name); }
  else { failed++; console.log("FAIL  " + name + (detail ? " — " + detail : "")); }
}

// --- world shape -----------------------------------------------------------
for (const seed of ["1210", "7", "alpha", "9999", "storm"]) {
  const s = newRun(seed);
  check(`seed ${seed}: one quest, clue, 5 gear, 2 shrines, warden present`,
    ["relic", "curse", "beast"].includes(s.world.quest.kind) &&
    s.world.gearItems.length === 5 && s.world.shrines.length === 2 &&
    s.foes.some((f) => f.kind === "warden") &&
    s.world.clue.text.includes("region"));
}

// --- telegraph: wolf winds up, marks, strikes empty ground, exposed -------
{
  const s = newRun("1210");
  const wolf = makeFoe("wolf", s.player.x + 1, s.player.y);
  s.foes = [wolf];
  act(s, { type: "wait" });
  check("wolf winds up with marked tile on player",
    wolf.state === "windup" && markedTiles(s).has(key(s.player.x, s.player.y)));
  act(s, { type: "move", dx: 0, dy: 1 }); // sidestep
  check("sidestep: strike misses, wolf EXPOSED, no damage",
    wolf.state === "recover" && s.player.hp === s.player.maxHp);
  const hpBefore = wolf.hp;
  act(s, { type: "move", dx: 1, dy: -1 }); // bump-attack diagonally back
  check("exposed strike deals 3+3 bold damage", hpBefore - wolf.hp >= 6,
    `dealt ${hpBefore - wolf.hp}`);
}

// --- pack flank -------------------------------------------------------------
{
  const s = newRun("1210");
  const w1 = makeFoe("wolf", s.player.x + 1, s.player.y);
  const w2 = makeFoe("wolf", s.player.x, s.player.y + 1);
  s.foes = [w1, w2];
  check("flanked wolf damage +1", flankedBy(s, w1) && foeDamage(s, w1) === 3);
}

// --- bandit steals and flees; killing it recovers loot +1 -------------------
{
  const s = newRun("1210");
  const bandit = makeFoe("bandit", s.player.x + 1, s.player.y);
  s.foes = [bandit];
  const tonics = s.player.tonics;
  act(s, { type: "wait" });
  check("bandit steals tonic and flees",
    bandit.state === "flee" && bandit.loot === "tonic" && s.player.tonics === tonics - 1);
  bandit.hp = 1;
  act(s, { type: "move", dx: Math.sign(bandit.x - s.player.x) || 1, dy: Math.sign(bandit.y - s.player.y) });
  check("killing bandit recovers loot +1", s.player.tonics === tonics + 1 && s.stats.recovered === 1);
}

// --- momentum: perfect brace builds it, Mountain Blow spends it -------------
{
  const s = newRun("1210");
  s.player.gear.add("shield");
  const wolf = makeFoe("wolf", s.player.x + 1, s.player.y);
  s.foes = [wolf];
  act(s, { type: "stance", stance: "brace" });
  act(s, { type: "wait" }); // wolf winds up
  act(s, { type: "wait" }); // strike breaks on shield, perfect brace
  check("perfect brace: no damage, momentum 1, counter dealt",
    s.player.hp === s.player.maxHp && s.player.momentum === 1 && wolf.hp === wolf.maxHp - 2);
  s.player.momentum = 3;
  act(s, { type: "stance", stance: "bold" });
  const before = wolf.hp;
  act(s, { type: "move", dx: 1, dy: 0 });
  check("Mountain Blow: momentum spent, heavy damage",
    s.player.momentum === 0 && before - wolf.hp >= 9 && s.stats.blows === 1,
    `dealt ${before - wolf.hp}`);
}

// --- marmot burrows, pops, exposed ------------------------------------------
{
  const s = newRun("1210");
  const marmot = makeFoe("marmot", s.player.x + 1, s.player.y);
  s.foes = [marmot];
  act(s, { type: "wait" });
  check("marmot winds up from burrow", marmot.state === "windup");
  act(s, { type: "move", dx: 0, dy: 1 });
  check("marmot pops onto empty ground, exposed, no damage",
    marmot.state === "recover" && s.player.hp === s.player.maxHp);
}

// --- goat charge line, scree stops it ---------------------------------------
{
  const s = newRun("1210");
  const goat = makeFoe("goat", s.player.x + 3, s.player.y);
  s.foes = [goat];
  s.world.tiles[s.player.y][s.player.x + 2] = "%"; // scree on the line
  act(s, { type: "wait" });
  check("goat marks charge line", goat.state === "windup" && goat.marked.length === 3);
  act(s, { type: "wait" });
  check("scree stops goat charge: stunned, no damage",
    goat.state === "stunned" && s.player.hp === s.player.maxHp);
}

// --- warden sweep marks three tiles ------------------------------------------
{
  const s = newRun("1210");
  const warden = makeFoe("warden", s.player.x + 2, s.player.y);
  s.foes = [warden];
  act(s, { type: "wait" });
  check("warden marks 3-tile sweep", warden.state === "windup" && warden.marked.length === 3);
}

// --- wayshrine choice ---------------------------------------------------------
{
  const s = newRun("1210");
  const shrine = s.world.shrines[0];
  s.player.x = shrine.x; s.player.y = shrine.y;
  act(s, { type: "move", dx: 0, dy: 0 }); // no-op guard: stepOn via real move below
  s.player.x = shrine.x - 1; s.player.y = shrine.y;
  if (isSolid(tileAt(s.world, s.player.x, s.player.y))) s.player.x = shrine.x + 1;
  act(s, { type: "move", dx: Math.sign(shrine.x - s.player.x), dy: 0 });
  check("stepping on shrine offers 2 boons", !!s.pendingShrine && shrine.boons.length === 2);
  act(s, { type: "boon", idx: 0 });
  check("choosing boon consumes shrine", shrine.used && s.stats.shrinesUsed === 1);
}

// --- weather rotates, storm escalates on return ------------------------------
{
  const s = newRun("1210");
  const dirs = new Set([s.weather.dir]);
  for (let i = 0; i < 30; i++) { act(s, { type: "wait" }); dirs.add(s.weather.dir); }
  check("wind swings over time", dirs.size >= 2);
}
{
  const s = newRun("1210");
  s.player.gear.add("axe"); s.player.gear.add("crampons");
  s.player.x = s.world.quest.x; s.player.y = s.world.quest.y;
  if (s.world.quest.kind === "beast") {
    const beast = s.foes.find((f) => f.kind === "beast");
    beast.hp = 1; beast.state = "recover";
    s.player.x = beast.x + 1; s.player.y = beast.y;
    act(s, { type: "move", dx: -1, dy: 0 });
  } else {
    act(s, { type: "move", dx: 0, dy: 1 });
    act(s, { type: "move", dx: 0, dy: -1 });
  }
  check("quest done -> return phase, pass changed, hunters spawned",
    s.questDone && s.phase === "return" && s.foes.length > 3);
  const iceBefore = s.world.tiles.flat().filter((t) => t === "~").length;
  for (let i = 0; i < 10 && !s.over; i++) act(s, { type: "wait" });
  const iceAfter = s.world.tiles.flat().filter((t) => t === "~").length;
  check("storm meter climbs and ice spreads", s.storm >= 10 && iceAfter >= iceBefore,
    `storm ${s.storm}, ice ${iceBefore}->${iceAfter}`);
}

// --- death ends the run --------------------------------------------------------
{
  const s = newRun("1210");
  s.player.hp = 2;
  const wolf = makeFoe("wolf", s.player.x + 1, s.player.y);
  s.foes = [wolf];
  act(s, { type: "wait" }); // windup
  act(s, { type: "wait" }); // strike lands in bold stance: 2+1
  check("death ends run with outcome", s.over && s.outcome === "died" && gradeRun(s).grade === "—");
}

// --- greedy bot playtest: clue -> gear -> quest -> home ----------------------
function bfsPath(s, target) {
  const start = key(s.player.x, s.player.y);
  const prev = new Map([[start, null]]);
  const queue = [{ x: s.player.x, y: s.player.y }];
  const foeTiles = new Set(s.foes.filter((f) => f.hp > 0 && f.state !== "burrowed").map((f) => key(f.x, f.y)));
  while (queue.length) {
    const cur = queue.shift();
    if (cur.x === target.x && cur.y === target.y) {
      const path = [];
      let k = key(cur.x, cur.y);
      while (prev.get(k)) { path.unshift(prev.get(k).from); k = key(prev.get(k).from.x, prev.get(k).from.y); }
      return path;
    }
    for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]) {
      const nx = cur.x + dx, ny = cur.y + dy, k = key(nx, ny);
      if (nx < 1 || ny < 1 || nx >= W - 1 || ny >= H - 1 || prev.has(k)) continue;
      const t = tileAt(s.world, nx, ny);
      if (isSolid(t)) continue;
      if (foeTiles.has(k) && !(nx === target.x && ny === target.y)) continue;
      prev.set(k, { from: cur });
      queue.push({ x: nx, y: ny });
    }
  }
  return null;
}

function botPlay(seed) {
  const s = newRun(seed);
  const targets = () => {
    const list = [];
    if (!s.clueRead) list.push(s.world.clue);
    const needed = s.world.gearItems.find((g) => g.kind === s.world.neededGear && !g.taken);
    if (needed && !s.questDone) list.push(needed);
    if (!s.questDone) list.push(s.world.quest);
    else list.push(s.world.exit);
    return list;
  };
  for (let turn = 0; turn < 600 && !s.over; turn++) {
    const p = s.player;
    if (s.pendingShrine) { act(s, { type: "boon", idx: 0 }); continue; }
    if (p.hp <= 6 && p.tonics > 0) { act(s, { type: "tonic" }); continue; }
    const marked = markedTiles(s);
    const adjacent = s.foes.filter((f) => f.hp > 0 && f.state !== "burrowed" && dist(f, p) <= 1);
    if (marked.has(key(p.x, p.y))) {
      // Sidestep to an unmarked, passable tile if one exists.
      const safe = [[1,0],[-1,0],[0,1],[0,-1]].map(([dx, dy]) => ({ dx, dy, x: p.x + dx, y: p.y + dy }))
        .find((m) => !marked.has(key(m.x, m.y)) && !isSolid(tileAt(s.world, m.x, m.y)) &&
          !s.foes.some((f) => f.hp > 0 && f.x === m.x && f.y === m.y));
      if (safe) { act(s, { type: "move", dx: safe.dx, dy: safe.dy }); continue; }
      act(s, { type: "stance", stance: "brace" });
      act(s, { type: "wait" });
      continue;
    }
    if (adjacent.length) {
      act(s, { type: "stance", stance: "bold" });
      const f = adjacent[0];
      act(s, { type: "move", dx: Math.sign(f.x - p.x), dy: Math.sign(f.y - p.y) });
      continue;
    }
    const target = targets()[0];
    if (!target) break;
    if (p.x === target.x && p.y === target.y) { act(s, { type: "wait" }); continue; }
    const path = bfsPath(s, target);
    if (!path || !path.length) { act(s, { type: "wait" }); continue; }
    // path[0] is where we stand; step toward the target along the BFS tree
    // by re-deriving: move to the neighbour that starts the shortest route.
    const next = bfsNext(s, target);
    if (!next) { act(s, { type: "wait" }); continue; }
    act(s, { type: "stance", stance: "swift" });
    act(s, { type: "move", dx: next.x - p.x, dy: next.y - p.y });
  }
  return s;
}

function bfsNext(s, target) {
  // BFS from target back to player; return the first step.
  const prev = new Map([[key(target.x, target.y), null]]);
  const queue = [{ x: target.x, y: target.y }];
  const foeTiles = new Set(s.foes.filter((f) => f.hp > 0 && f.state !== "burrowed").map((f) => key(f.x, f.y)));
  while (queue.length) {
    const cur = queue.shift();
    if (cur.x === s.player.x && cur.y === s.player.y) {
      let node = cur, parent = prev.get(key(node.x, node.y));
      if (!parent) return null;
      return parent;
    }
    for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]) {
      const nx = cur.x + dx, ny = cur.y + dy, k = key(nx, ny);
      if (nx < 1 || ny < 1 || nx >= W - 1 || ny >= H - 1 || prev.has(k)) continue;
      if (isSolid(tileAt(s.world, nx, ny))) continue;
      if (foeTiles.has(k) && !(nx === s.player.x && ny === s.player.y)) continue;
      prev.set(k, cur);
      queue.push({ x: nx, y: ny });
    }
  }
  return null;
}

let wins = 0, deaths = 0, unfinished = 0;
for (const seed of ["1210", "7", "42", "alpha", "9999", "storm", "ember", "2026"]) {
  const s = botPlay(seed);
  const { grade } = gradeRun(s);
  console.log(`  bot seed ${seed}: quest=${s.world.quest.kind} outcome=${s.outcome || "unfinished"}` +
    ` turns=${s.turn} hp=${Math.max(0, s.player.hp)} foes=${s.stats.foesFelled} grade=${grade}`);
  if (s.outcome === "won") wins++;
  else if (s.outcome === "died") deaths++;
  else unfinished++;
}
check("bot wins at least 3 of 8 seeds (game is beatable, not trivial)", wins >= 3,
  `wins=${wins} deaths=${deaths} unfinished=${unfinished}`);

// --- determinism: same seed + same actions = same state hash -----------------
function stateHash(s) {
  const text = JSON.stringify({
    p: [s.player.x, s.player.y, s.player.hp, s.player.momentum],
    foes: s.foes.map((f) => [f.kind, f.x, f.y, f.hp, f.state]),
    tiles: s.world.tiles.map((r) => r.join("")).join("/"),
    turn: s.turn, stats: s.stats,
  });
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (Math.imul(h, 31) + text.charCodeAt(i)) | 0;
  return h;
}
{
  const run = () => {
    const s = botPlay("1210");
    return stateHash(s);
  };
  check("deterministic replay hash identical", run() === run());
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
