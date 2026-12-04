# STARWARD ATLAS — Chart the Silent Reef

![make.fun](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)
![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/tululo12/starward-atlas-entry/rank.svg)
![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/tululo12/starward-atlas-entry/reward.svg)

Entry for the make.fun bounty [Make the best space exploration game](https://make.fun/c/best-space-exploration-game-20261204-1200).

You are the last cartographer, flying the little ship *Wayfarer* through the
Silent Reef. Sixteen worlds wait in three rings around Home Anchorage. Jump
between them on lanes that cost FUEL, ride out solar storms and asteroid
lanes, land and drive a rover over bright alien ground, harvest crystal
fields for fuel and wrecks for alloy, recover twelve atlas fragments from
ancient ruins, and relight five silent beacons. Chart everything, then make
the final 25-FUEL jump to the Heart Star — before your hull breaches or
your tank runs dry above a harvested world.

## How to play

- **Star map:** click a world to select it, then JUMP (lanes show their FUEL
  cost first), LAND to explore the world you orbit, SCAN a neighbour for
  2 FUEL, or REPAIR the hull with alloy (1 ALLOY = +4% HULL).
- **Surface:** drive the rover with WASD or arrow keys (or click a tile),
  SPACE to scan for hidden sites, roll onto a site to harvest or discover
  it, and return to the lander to lift off. Dust storms drain CHARGE;
  geysers pay DATA but can erupt.
- **Progression:** every find writes a named entry in the discovery log.
  DATA and ALLOY buy seven refits — ion drive, deep tanks, long scanners,
  reinforced hull, solar sails, survey rig — and the atlas fills in world
  by world.
- **Endings:** ATLAS COMPLETE when 12 fragments and 5 beacons unlock the
  Heart Star jump; HULL BREACH at 0% hull; STRANDED when the tank cannot
  pay for any lane and the world below has no crystals left.

Keyboard: arrows choose a world, Enter jumps or lands, L land, R repair,
U upgrades, A atlas, G log, S far-scan; on the surface WASD/arrows drive,
Space scans, E lifts off, C recalls the rover.

## Running locally

The game is plain static files with no build step and no network requests:
serve `game/` with any static server, or run `node serve.ts` and open
http://localhost:8080 in a desktop browser. Screenshot presets are
deterministic: `?shot=cover&seed=1`, `?shot=surface&seed=1`,
`?shot=discovery&seed=1`, `?shot=victory&seed=1`.

Source layout (one job per file): `rng.js` seeded randomness, `worlds.js`
the sixteen worlds and lanes, `resources.js` run state and economy,
`upgrades.js` refits, `log.js` discovery log, `surface.js` rover
exploration, `starmap.js` the star map, `hud.js` interface chrome,
`atlas.js` progression screens, `shots.js` screenshot presets,
`autopilot.js` playtest policies, `main.js` input and routing.

MIT licensed. Built for make.fun.
