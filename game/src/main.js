// main.js — boot, keyboard turns, seed handling. One keypress, one turn.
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
let seed = params.get("seed") || String(1000 + Math.floor(Math.random() * 9000));
let state = newRun(seed);
const shot = params.get("shot");
if (shot) state = stageShot(state, shot);
render(state, els);

const MOVES = {
  ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
  w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0],
  k: [0, -1], j: [0, 1], h: [-1, 0], l: [1, 0],
  y: [-1, -1], u: [1, -1], b: [-1, 1], n: [1, 1],
};

document.addEventListener("keydown", (event) => {
  const k = event.key;
  if (k === "N") { // new seed, new quest
    seed = String(1000 + Math.floor(Math.random() * 9000));
    state = newRun(seed);
  } else if (k === "R") {
    state = newRun(seed);
  } else if (k === "1") act(state, { type: "stance", stance: "bold" });
  else if (k === "2") act(state, { type: "stance", stance: "brace" });
  else if (k === "3") act(state, { type: "stance", stance: "swift" });
  else if (k === "." || k === " ") act(state, { type: "wait" });
  else if (k === "q" || k === "Q") act(state, { type: "tonic" });
  else if (k === "f" || k === "F") act(state, { type: "flare" });
  else if (MOVES[k] && !(k === "n" && state.phase !== "out" && state.phase !== "return")) {
    // plain "n" is a diagonal step; capital N starts a new seed (handled above)
    act(state, { type: "move", dx: MOVES[k][0], dy: MOVES[k][1] });
  } else return;
  event.preventDefault();
  render(state, els);
});

document.getElementById("seedform").addEventListener("submit", (event) => {
  event.preventDefault();
  const value = document.getElementById("seedinput").value.trim();
  if (value) { seed = value; state = newRun(seed); render(state, els); }
});
