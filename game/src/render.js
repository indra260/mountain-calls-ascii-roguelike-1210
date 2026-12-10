// render.js — ASCII map + legible panels: seed, region 1-9, quest, true clue,
// gear, enemy intents with marked target tiles, stance choice, log, credits.
import { W, H, REGION_NAMES, regionOf, GEAR } from "./world.js";
import { STANCES, intentText } from "./combat.js";
import { nearbyFoes } from "./game.js";

const TILE_CLASS = {
  "#": "rock", "^": "peak", "T": "pine", ".": "path", ",": "snow",
  "%": "scree", '"': "grass", "~": "ice", "&": "bramble", "=": "shortcut",
  "*": "fire", "?": "clue", "X": "exit", "$": "quest", "O": "quest", "B": "quest",
};
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function mapHtml(state) {
  const { world, player } = state;
  const foeAt = new Map(state.foes.filter((f) => f.alive).map((f) => [f.x + "," + f.y, f]));
  const itemAt = new Map(world.items.filter((i) => !i.taken).map((i) => [i.x + "," + i.y, i]));
  const marked = new Map();
  for (const f of state.foes)
    if (f.alive && f.state === "windup" && f.target) marked.set(f.target.x + "," + f.target.y, f);
  const rows = [];
  for (let y = 0; y < H; y++) {
    let row = "";
    for (let x = 0; x < W; x++) {
      const k = x + "," + y;
      const region = regionOf(x, y);
      const dim = state.visited.has(region) ? "" : " dim";
      let glyph = world.tiles[y][x];
      let cls = TILE_CLASS[glyph] || "path";
      if (itemAt.has(k)) { glyph = itemAt.get(k).glyph; cls = "item"; }
      if (marked.has(k) && !(player.x === x && player.y === y)) { glyph = "x"; cls = "marked"; }
      if (foeAt.has(k)) {
        const f = foeAt.get(k);
        glyph = f.glyph;
        cls = f.state === "windup" ? "foe windup" : f.state === "recover" ? "foe exposed" : "foe";
      }
      if (player.x === x && player.y === y) { glyph = "@"; cls = marked.has(k) ? "player targeted" : "player"; }
      row += `<span class="${cls}${dim}">${esc(glyph)}</span>`;
    }
    rows.push(row);
  }
  return rows.join("\n");
}

function regionGrid(state) {
  const here = regionOf(state.player.x, state.player.y);
  let out = "";
  for (let r = 0; r < 9; r++) {
    const cls = r === here ? "reg here" : state.visited.has(r) ? "reg seen" : "reg";
    out += `<span class="${cls}">${r + 1}</span>`;
    if (r % 3 === 2 && r < 8) out += "<br>";
  }
  return out;
}

function hpBar(player) {
  const filled = Math.round((player.hp / player.maxHp) * 16);
  return "█".repeat(Math.max(0, filled)) + "░".repeat(16 - Math.max(0, filled));
}

export function render(state, els) {
  const { world, player } = state;
  const region = regionOf(player.x, player.y);
  els.map.innerHTML = mapHtml(state);
  const foes = nearbyFoes(state).slice(0, 4);
  const gearList = Object.entries(GEAR).map(([id, g]) =>
    player.gear.has(id)
      ? `<li class="have">${g.glyph} ${g.name} — ${g.text}</li>`
      : `<li class="lack">${g.glyph} ${g.name} — not found yet</li>`).join("");
  const stanceList = Object.entries(STANCES).map(([id, s]) =>
    `<li class="${player.stance === id ? "have" : ""}">[${s.key}] ${s.name}: ${s.text}</li>`).join("");
  const intentList = foes.length
    ? foes.map((f) => `<li class="${f.state === "windup" ? "danger" : f.state === "recover" ? "good" : ""}">${esc(intentText(f, player))} · HP ${f.hp}/${f.maxHp}</li>`).join("")
    : "<li>No foe in sight. The pass is quiet — for now.</li>";
  const phaseText = state.phase === "return"
    ? "RETURN: the pass has changed — reach X"
    : state.phase === "out" ? "OUTWARD: cross the 9 regions" : state.phase.toUpperCase();

  els.panel.innerHTML = `
    <div class="seedline">SEED <b>${esc(state.seed)}</b> · TURN <b>${state.turn}</b> · ${phaseText}</div>
    <div class="regionline"><span class="reggrid">${regionGrid(state)}</span>
      <span>REGION <b>${region + 1}/9</b><br>${REGION_NAMES[region]}<br>
      <span class="dimtext">visited ${state.visited.size}/9</span></span></div>
    <h2>QUEST — ${esc(world.quest.name)}</h2>
    <p>${esc(world.quest.objective)}</p>
    <p class="clue">${state.clueRead ? "TRUE CLUE READ: " + esc(world.quest.clue)
      : "True clue (?) waits in Region 2, Pine Shelf. It never lies."}</p>
    <h2>@ ADVENTURER · HP ${Math.max(0, player.hp)}/${player.maxHp}</h2>
    <p class="hp">${hpBar(player)} · tonics ${player.tonics} [Q] · flares ${player.flares} [F] · kills ${state.kills}</p>
    <h2>TACTICAL CHOICE — STANCE</h2>
    <ul>${stanceList}</ul>
    <p class="choice">Ordinary foe winding up (!)? <b>Sidestep</b> off the red x, <b>[2]+wait</b> to brace &amp; counter,
    <b>[1]</b> strike it exposed, <b>[3]</b> swift-dodge, or spend a <b>flare [F]</b>. Terrain counts: scree %, grass ", ice ~.</p>
    <h2>ENEMY INTENTS</h2>
    <ul>${intentList}</ul>
    <h2>GEAR — IT GATES THE DANGER</h2>
    <ul>${gearList}</ul>`;
  els.log.innerHTML = state.log.slice(-4).map((l) => `<div>${esc(l)}</div>`).join("");
  if (state.outcome) {
    els.overlay.hidden = false;
    els.overlay.innerHTML = `<div class="card"><h1>${esc(state.outcome.title)}</h1>` +
      state.outcome.lines.map((l) => `<p>${esc(l)}</p>`).join("") + "</div>";
  } else els.overlay.hidden = true;
  els.status.textContent =
    `Region ${region + 1} of 9, ${REGION_NAMES[region]}. HP ${player.hp}. Quest ${world.quest.name}.`;
}
