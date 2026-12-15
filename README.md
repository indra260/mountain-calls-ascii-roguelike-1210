# When the Mountain Calls: The ASCII Roguelike — 9 regions, 7 telegraphing foes, wind, momentum, wayshrines, a storming way home

[![make.fun](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890.svg)](https://make.fun/competitions/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![rank](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/indra260/mountain-calls-ascii-roguelike-1210/rank.svg)](https://make.fun/competitions/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![reward](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/indra260/mountain-calls-ascii-roguelike-1210/reward.svg)](https://make.fun/competitions/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)

An original desktop-browser ASCII roguelike for the make.fun bounty
[When the Mountain Calls](https://make.fun/competitions/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890).
One adventurer (`@`) crosses a seeded mountain pass of **nine connected regions**,
one keyboard turn at a time. Each seed sets exactly one quest — recover the Sun
Relic (`$`), break the Curse Stone (`O`), or drive out the Pass Beast (`B`) — a
true clue (`?`) points the way and names the gear, gear gates the danger, and
the pass storms shut behind you on the way home. Death ends the run; the run
reports its outcome with a grade.

## The tactical choice in an ordinary encounter

Every ordinary foe telegraphs: it stalks, **winds up (`!`) on marked tiles (`×`)**,
strikes those tiles, then stands **EXPOSED** in recovery (+3 damage taken). Seven
kinds each ask a different question — pack wolves flank (+1 damage, warned as
FLANKED), the toll bandit steals a tonic or flare and flees for the pass edge
(chase it or let it go), crag goats mark a charge line that scree stops, storm
vultures swoop unless tall grass breaks their aim, burrow marmots heave the
ground under your boots, and a stone warden guards the quest with a three-tile
sweep. Against any of them, each turn is a real choice:

- **Sidestep** off the marked tile and let it hit snow;
- **[2] BRACE** and wait — take 2 less (none with the kite shield, plus a counter)
  and build **momentum**;
- **[1] BOLD** strike for +2, accepting +1 taken — at 3 momentum, a **MOUNTAIN BLOW** (+4);
- **[3] SWIFT** move 2 tiles; downwind steps build momentum;
- spend a **flare [F]** to stun (downwind foes burn longer), a **tonic [Q]** to outlast;
- use terrain: scree (`%`) stops goats, tall grass (`"`) breaks aim, ice (`~`) slides you with the wind.

The **wind** itself swings every 6 turns and is always on the panel: goat charges
stretch downwind, vulture swoops hit +1 downwind, bare boots slide on ice with it.

## Gear, shrines, and the way home

Five gear pieces each do two jobs: crampons (`c`) make ice safe, the ice axe (`a`)
cuts bramble (`&`) and breaks the Curse Stone, the storm lantern (`l`) shows exact
intent damage and marmot mounds, the kite shield (`s`) makes Brace a counter-weapon,
climbing rope (`r`) makes the shortcut safe. Two **wayshrines** (`Y`) offer a choice
of one boon from two — stone heart, signal cache, herb bundle, whetstone, storm
ward, far sight. Campfires (`*`) heal once.

On the way back the pass changes: rockfall seals trails, storm ice spreads, bramble
creeps, a scree shortcut (`=`) tears open — and a **storm meter** climbs every turn:
ice spreads every 5 turns, a hunter wolf picks up your trail every 12. Reach the
trailhead (`X`) for a graded outcome card (S–D) with the run's full ledger.

## Play

Open `game/index.html` in desktop Chrome (offline, no network), or serve it:

```sh
node serve.ts        # http://localhost:8080/?seed=1210
node tools/selftest.mjs   # mechanic assertions + bot playtests, several seeds
```

Move/bump-attack with arrows, WASD or vi-keys. `1/2/3` stance, `4/5` shrine boon,
`.` wait/brace, `Q` tonic, `F` flare, `R` retry seed, `N` new seed. The seed box
crosses a named pass.

## Structure

- `game/src/world.js` — seeded 9-region pass, quest, true clue, gear gates, shrines, changed return, storm spread
- `game/src/foes.js` — seven foe kinds, roster and hunter spawning
- `game/src/combat.js` — telegraphed intents, stances, momentum, wind, terrain in fights
- `game/src/game.js` — run state and turn rules, boons, outcomes, grading
- `game/src/render.js` — ASCII map and legible panels (seed, region, quest, clue, gear, wind, intents, the choice)
- `game/src/shots.js` — deterministic screenshot staging through real game state
- `game/src/main.js` — keyboard turns and seed handling
- `tools/selftest.mjs` — assertions for every mechanic + greedy bot playtests
- `main.ts` — hand-in: copies `game/` + `screenshots/` to `/output`, writes `dossier.json`

Credits: original ASCII glyphs drawn in code by the maker; no external art pack
and no library used. MIT licensed (see `LICENSE`).

Verified locally: `node tools/selftest.mjs` — 26 mechanic assertions pass
(telegraph/sidestep/exposed, pack flank, bandit steal-and-recover, perfect
brace momentum, Mountain Blow, marmot pop, goat charge vs scree, warden sweep,
wayshrine choice, wind rotation, storm spread, death) and a greedy bot wins
8/8 seeds (grades C–S) with a byte-identical deterministic replay hash.
