# When the Mountain Calls: The ASCII Roguelike — 9 regions, one @, every foe telegraphs its blow

[![make.fun](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890.svg)](https://make.fun/competitions/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![rank](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/indra260/mountain-calls-ascii-roguelike-1210/rank.svg)](https://make.fun/competitions/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![reward](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/indra260/mountain-calls-ascii-roguelike-1210/reward.svg)](https://make.fun/competitions/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)

An original desktop-browser ASCII roguelike for the make.fun bounty
[When the Mountain Calls](https://make.fun/competitions/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890).
One adventurer (`@`) crosses a seeded mountain pass of **nine connected regions**,
one keyboard turn at a time. Each seed sets exactly one quest — recover the Sun
Relic (`$`), break the Curse Stone (`O`), or drive out the Pass Beast (`B`) — a
true clue (`?`) points the way, gear gates the danger, and the pass is changed
when you turn back through it. Death ends the run, and the run reports its outcome.

## The tactical choice in an ordinary encounter

Every ordinary foe — Pass Wolf, Toll Bandit, Crag Goat, Storm Vulture — telegraphs:
it stalks, **winds up (`!`) on a marked tile**, strikes that tile, then stands
**exposed in recovery** (+3 damage taken). So each turn against even a wolf is a
real choice that changes how the fight ends:

- **Sidestep** off the marked tile and let it hit empty ground;
- **[2] BRACE** and wait — block the blow (all of it with the Kite Shield) and counter;
- **[1] BOLD** strike for +2, accepting +1 damage taken;
- **[3] SWIFT** move 2 tiles or dodge the aimed blow;
- spend a **flare [F]** to stun, or a **tonic [Q]** to outlast it;
- use terrain: scree (`%`) stops goats, tall grass (`"`) breaks aim, ice (`~`) hurts foes too.

## Gear gates the danger

Crampons (`c`) make ice safe, the ice axe (`a`) cuts bramble (`&`) and breaks the
Curse Stone, the storm lantern (`l`) shows every intent, the kite shield (`s`)
makes Brace a counter-weapon, and climbing rope (`r`) steadies Swift dodges.
Campfires (`*`) heal once. On the way back the pass changes: storm ice spreads,
bramble creeps, rockfall blocks ways — and tears a shortcut (`=`) open — while new
foes hunt you to the exit (`X`).

## Play

Open `game/index.html` in desktop Chrome (offline, no network), or serve it:

```sh
node serve.ts        # http://localhost:8080/?seed=1210
```

Move/bump-attack with arrows, WASD or vi-keys. `1/2/3` stance, `.` wait/brace,
`Q` tonic, `F` flare, `R` retry seed, `N` new seed. The seed box crosses a named pass.

## Structure

- `game/src/world.js` — seeded 9-region pass, quest, true clue, gear gates, changed return
- `game/src/combat.js` — telegraphed enemy intents, stances, terrain in fights
- `game/src/game.js` — run state and turn rules, outcomes
- `game/src/render.js` — ASCII map and legible panels (seed, region, quest, clue, gear, intents)
- `game/src/shots.js` — deterministic screenshot staging through real game state
- `game/src/main.js` — keyboard turns and seed handling
- `main.ts` — hand-in: copies `game/` + `screenshots/` to `/output`, writes `dossier.json`

Credits: original ASCII glyphs drawn in code by the maker; no external art pack
and no library used. MIT licensed (see `LICENSE`).
