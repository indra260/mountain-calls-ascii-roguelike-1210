// main.js — boot, keyboard turns, seed handling. One keypress, one turn
// (stance changes are free: the choice is the game, not the button press).

import { newRun, act } from "./game.js";
import { render } from "./render.js";
import { stageShot } from "./shots.js";

const els = {
  map: document.getElementById("map"),
  panel: document.getElementById("panel"),
  log: document.getElementById("log"),
  overlay: document.getElementById("overlay"),
  status: document.getElementById("status"),
};

const params = new URLSearchParams(location.search);
let seedText = params.get("seed") || "1210";
let state = newRun(seedText);
const shot = params.get("shot");
if (shot) stageShot(state, shot);
render(state, els);

const MOVES = {
  ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
  w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0],
  k: [0, -1], j: [0, 1], h: [-1, 0], l: [1, 0],
  y: [-1, -1], u: [1, -1], b: [-1, 1], m: [1, 1], // N (shift) is new-seed
};
const STANCE_KEYS = { 1: "bold", 2: "brace", 3: "swift" };

function restart(nextSeed) {
  seedText = nextSeed;
  state = newRun(seedText);
  render(state, els);
}

document.addEventListener("keydown", (event) => {
  if (event.target.tagName === "INPUT") return;
  const k = event.key;
  if (k === "r" || k === "R") { restart(seedText); return; }
  if (k === "N") { restart(String(Math.floor(1000 + Math.random() * 9000))); return; }
  if (state.over) return;
  if (STANCE_KEYS[k]) act(state, { type: "stance", stance: STANCE_KEYS[k] });
  else if (k === "4" || k === "5") act(state, { type: "boon", idx: Number(k) - 4 });
  else if (k === "." || k === " ") act(state, { type: "wait" });
  else if (k === "q" || k === "Q") act(state, { type: "tonic" });
  else if (k === "f" || k === "F") act(state, { type: "flare" });
  else if (MOVES[k]) {
    const [dx, dy] = MOVES[k];
    act(state, { type: "move", dx, dy });
  } else return;
  event.preventDefault();
  render(state, els);
});

document.getElementById("seedform").addEventListener("submit", (event) => {
  event.preventDefault();
  const value = document.getElementById("seedinput").value.trim();
  if (value) restart(value);
});
