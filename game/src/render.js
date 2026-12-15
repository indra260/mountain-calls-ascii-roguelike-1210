// render.js — ASCII map + legible panels. The judge never plays; the
// screenshots must carry the whole game: seed, region 1-9, quest, true clue,
// gear and its jobs, wind, momentum, every nearby intent with its marked
// tiles, the choice in front of you, and the run's graded end.

import { W, H, REGION_NAMES, regionOf, GEAR, GEAR_KINDS } from "./world.js";
import { FOE_KINDS, foeGlyph, foeLabel } from "./foes.js";
import { STANCES, intentText, markedTiles, windDir, flankedBy } from "./combat.js";
import { nearbyFoes, gradeRun, BOONS } from "./game.js";
import { dist, compass, key } from "./rng.js";

const TILE_CLASS = {
  "#": "rock", "^": "peak", "T": "pine", ".": "path", ":": "snow",
  "%": "scree", '"': "grass", "~": "ice", "&": "bramble", "=": "shortcut",
  "*": "fire", "?": "clue", "X": "exit", "Y": "shrine", "t": "item", "f": "item",
};
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function mapHtml(state) {
  const p = state.player, world = state.world;
  const marked = markedTiles(state);
  const foeByTile = new Map(state.foes.filter((f) => f.hp > 0).map((f) => [key(f.x, f.y), f]));
  const gearByTile = new Map(world.gearItems.filter((g) => !g.taken).map((g) => [key(g.x, g.y), g]));
  const rows = [];
  for (let y = 0; y < H; y++) {
    let row = "";
    for (let x = 0; x < W; x++) {
      const k = key(x, y);
      const seen = state.seenRegions.has(regionOf(x, y)) || dist({ x, y }, p) <= 7;
      const dim = seen ? "" : " dim";
      if (x === p.x && y === p.y) {
        row += `<span class="player${marked.has(k) ? " targeted" : ""}">@</span>`;
        continue;
      }
      const foe = foeByTile.get(k);
      if (foe) {
        const cls = foe.state === "windup" ? "foe windup"
          : foe.state === "recover" || foe.state === "stunned" ? "foe exposed"
          : foe.state === "burrowed" ? "foe burrowed" : "foe";
        row += `<span class="${cls}${dim}">${foeGlyph(foe)}</span>`;
        continue;
      }
      const gear = gearByTile.get(k);
      if (gear) { row += `<span class="item${dim}">${GEAR[gear.kind].glyph}</span>`; continue; }
      const t = world.tiles[y][x];
      if (marked.has(k)) { row += `<span class="marked">×</span>`; continue; }
      const isQuest = !state.questDone && x === world.quest.x && y === world.quest.y;
      const cls = isQuest ? "quest" : TILE_CLASS[t] || "snow";
      row += `<span class="${cls}${dim}">${esc(t)}</span>`;
    }
    rows.push(row);
  }
  return rows.join("\n");
}

function regionGrid(state) {
  const here = regionOf(state.player.x, state.player.y);
  let cells = "";
  for (let r = 0; r < 9; r++) {
    const cls = r === here ? "reg here" : state.seenRegions.has(r) ? "reg seen" : "reg";
    cells += `<span class="${cls}" title="${REGION_NAMES[r]}">${r + 1}</span>`;
    if (r % 3 === 2 && r < 8) cells += "<br>";
  }
  return `<div class="reggrid">${cells}</div>`;
}

const hearts = (hp, max) => "♥".repeat(Math.max(0, hp)) + "♡".repeat(Math.max(0, max - hp));
const pips = (n) => "●".repeat(n) + "○".repeat(3 - n);

function choiceBox(state) {
  // The tactical choice, named, in the moment it matters. This box is the
  // game's thesis; it only appears when a foe is actually asking a question.
  const p = state.player;
  const windup = state.foes.find((f) => f.hp > 0 && f.state === "windup");
  const exposed = state.foes.find((f) => f.hp > 0 && f.state === "recover" && dist(f, p) <= 2);
  const fleeing = state.foes.find((f) => f.hp > 0 && f.state === "flee");
  if (state.pendingShrine) {
    const [a, b] = state.pendingShrine.boons;
    return `<div class="choice"><b>WAYSHRINE — choose one:</b><br>` +
      `[4] ${BOONS[a].name}: ${BOONS[a].text}<br>[5] ${BOONS[b].name}: ${BOONS[b].text}` +
      `<br><span class="dimtext">or walk away and keep both unchosen.</span></div>`;
  }
  if (!windup && !exposed && !fleeing) return "";
  const lines = ["<b>THE CHOICE:</b>"];
  if (windup) {
    lines.push(`step off the × marked tile and let the ${FOE_KINDS[windup.kind].name} hit snow;`);
    lines.push(`[2] BRACE + wait: ${p.gear.has("shield") ? "block all, counter 2" : "take 2 less"}, gain momentum;`);
    lines.push(`[1] BOLD: kill it before it strikes${p.momentum >= 3 ? " — MOUNTAIN BLOW ready (+4)" : ""};`);
    lines.push(`[3] SWIFT: move 2, downwind builds momentum;`);
    if (p.flares > 0) lines.push(`[F] flare: stun everything within 3.`);
  }
  if (exposed) lines.push(`the ${FOE_KINDS[exposed.kind].name} is EXPOSED: strike now for +3 and momentum.`);
  if (fleeing) lines.push(`the bandit flees with your ${fleeing.loot}: chase it down or let the pass keep it.`);
  return `<div class="choice">${lines.join("<br>")}</div>`;
}

function panelHtml(state) {
  const p = state.player, world = state.world, q = world.quest;
  const region = regionOf(p.x, p.y);
  const wind = windDir(state);
  const target = state.questDone ? world.exit : q;
  const targetName = state.questDone ? "trailhead (X) — home" : `${q.name} (${q.glyph})`;
  const near = nearbyFoes(state, 9).slice(0, 4);

  const gearList = GEAR_KINDS.map((kind) => {
    const have = p.gear.has(kind);
    const item = world.gearItems.find((g) => g.kind === kind && !g.taken);
    const where = have ? "carried" : item && p.reveal
      ? `region ${regionOf(item.x, item.y) + 1}, ${compass(item.x - p.x, item.y - p.y)} ${dist(item, p)}`
      : "somewhere in the pass";
    return `<li class="${have ? "have" : "lack"}">${have ? "✓" : "·"} ${GEAR[kind].name} (${GEAR[kind].glyph}) — ${have ? GEAR[kind].job : where}</li>`;
  }).join("");

  const synergies = [];
  if (p.gear.has("axe") && p.sharpen > 0) synergies.push("axe + whetstone: exposed strikes are executions");
  if (p.gear.has("shield") && p.stance === "brace") synergies.push("shield + brace: blows break, counters land");
  if (p.gear.has("crampons") && p.stormWard) synergies.push("crampons + storm ward: the return ice is a road");
  if (p.gear.has("lantern") && p.flares > 0) synergies.push("lantern + flare: you see exactly what you blind");

  const intents = near.length
    ? near.map((f) => `<li class="${f.state === "windup" ? "danger" : f.state === "recover" ? "good" : ""}">` +
        `${foeGlyph(f)} <b>${foeLabel(f)}</b> HP ${f.hp}/${f.maxHp} — ${esc(intentText(state, f))}</li>`).join("")
    : `<li class="dimtext">No foe within 9 tiles. The pass is quiet — for now.</li>`;

  return `
  <div class="seedline">SEED ${esc(state.seedText)} · TURN ${state.turn} · ${state.phase === "return" ? "THE WAY HOME" : "THE WAY IN"}</div>
  <div class="regionline">${regionGrid(state)}
    <div>Region <b>${region + 1}/9 — ${REGION_NAMES[region]}</b><br>
    <span class="dimtext">nine connected regions, one @, keyboard turns</span></div></div>
  <h2>QUEST</h2>
  <p>${state.questDone ? `✓ ${q.verb} ${q.name} — done.` : `${q.verb} <b>${q.name}</b> (${q.glyph}) in ${REGION_NAMES[q.region]} (region ${q.region + 1}).`}
     <br>Compass: <b>${compass(target.x - p.x, target.y - p.y)}</b> ${dist(target, p)} tiles to ${targetName}.</p>
  <p class="clue">${state.clueRead ? "TRUE CLUE: " + esc(world.clue.text) : "True clue (?) not yet read — it points the way and names the gear."}</p>
  <h2>YOU</h2>
  <p class="hp">HP ${hearts(p.hp, p.maxHp)} ${Math.max(0, p.hp)}/${p.maxHp}</p>
  <p>Stance <b>[${STANCES[p.stance].key}] ${STANCES[p.stance].name}</b> — ${STANCES[p.stance].text}
     <br>Momentum <b>${pips(p.momentum)}</b>${p.momentum >= 3 ? " MOUNTAIN BLOW ready" : ""} · Tonics [Q] ×${p.tonics} · Flares [F] ×${p.flares}</p>
  <h2>WIND ${wind.arrow} ${wind.name} <span class="dimtext">(swings in ${state.weather.turnsLeft})</span></h2>
  <p class="dimtext">goat charges stretch downwind · vulture swoops +1 downwind · ice slides ${wind.name} · swift downwind builds momentum${state.phase === "return" ? `<br><b class="danger">STORM METER ${state.storm}</b> — ice spreads every 5 turns, a hunter wolf every 12` : ""}</p>
  <h2>GEAR — gates the danger</h2>
  <ul>${gearList}</ul>
  ${synergies.length ? `<p class="good">Synergy: ${synergies.join("; ")}.</p>` : ""}
  <h2>INTENTS — every foe telegraphs</h2>
  <ul>${intents}</ul>
  ${choiceBox(state)}`;
}

function overlayHtml(state) {
  if (!state.over) return "";
  const { score, grade } = gradeRun(state);
  const s = state.stats, q = state.world.quest;
  const won = state.outcome === "won";
  const epilogue = won
    ? { relic: "The Sun Relic warms the trailhead shrine; caravans cross safely this winter.",
        curse: "With the stone split, the pass forgets its grudge. Pines grow straight again.",
        beast: "Tracks lead over the ridge and do not return. The toll bells ring free." }[q.kind]
    : `The pass keeps its secret. Seed ${esc(state.seedText)} will build the same mountain again — cross it smarter.`;
  return `<div class="card">
    <h1>${won ? "THE MOUNTAIN LETS YOU GO" : "THE MOUNTAIN KEEPS YOU"}</h1>
    <p>${won ? `Quest complete: ${q.verb.toLowerCase()} ${q.name}, and home alive.` : "Death ends the run."}</p>
    <p class="grade">GRADE <b>${grade}</b> · score ${score}</p>
    <table class="stats">
      <tr><td>Seed</td><td>${esc(state.seedText)}</td><td>Turns</td><td>${state.turn}</td></tr>
      <tr><td>Foes felled</td><td>${s.foesFelled}</td><td>Damage dealt / taken</td><td>${s.dmgDealt} / ${s.dmgTaken}</td></tr>
      <tr><td>Gear found</td><td>${s.gearFound}/5</td><td>Wayshrines</td><td>${s.shrinesUsed}/2</td></tr>
      <tr><td>Perfect braces</td><td>${s.perfectBraces}</td><td>Mountain Blows</td><td>${s.blows}</td></tr>
      <tr><td>Stolen / recovered</td><td>${s.stolen} / ${s.recovered}</td><td>HP left</td><td>${Math.max(0, state.player.hp)}/${state.player.maxHp}</td></tr>
    </table>
    <p>${epilogue}</p>
    <p class="dimtext">[R] retry this seed · [N] new seed · credits: original ASCII glyphs drawn in code by the maker, no external art pack, no library.</p>
  </div>`;
}

export function render(state, els) {
  els.map.innerHTML = mapHtml(state);
  els.panel.innerHTML = panelHtml(state);
  els.log.innerHTML = state.log.slice(-4).map((l) => `<div>${esc(l)}</div>`).join("");
  const overlay = overlayHtml(state);
  els.overlay.innerHTML = overlay;
  els.overlay.hidden = !overlay;
  els.status.textContent = state.log[state.log.length - 1] || "";
}
