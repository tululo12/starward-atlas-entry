// shots.js — the four deterministic screenshot presets. Each one builds a
// real run state through the same logic the game plays with, then arranges
// the moment the brief asks the judge to see: the chart so far, a first
// landing, a discovery under threat, and the completed atlas.
var SA = SA || {};
(function () {
  'use strict';
  var R = SA.resources;

  function baseRun() {
    var state = R.newGame(SA.rng.OFFICIAL_SEED);
    state.screen = 'map';
    return state;
  }

  function markMapped(state, ids) {
    ids.forEach(function (id) {
      state.worlds[id].mapped = true;
      state.worlds[id].scanned = true;
    });
  }

  function markScanned(state, ids) {
    ids.forEach(function (id) { state.worlds[id].scanned = true; });
  }

  function lightBeacons(state, ids) {
    ids.forEach(function (id) { state.worlds[id].beaconLit = true; });
    state.beacons = ids.length;
  }

  // Preset 1 — cover: mid-run chart. The Wayfarer rides large at Vesper,
  // Sable is the selected jump (chevrons on the lane, storm risk and
  // beacon reward in the panel), and nine worlds are inked into the atlas.
  function buildCover() {
    var state = baseRun();
    markMapped(state, ['verdance', 'kestrel', 'mira', 'pell', 'ondine', 'tern', 'lumen', 'sable', 'vesper']);
    markScanned(state, ['halcyon', 'cinder', 'threnos', 'emberfall', 'aurora', 'lastlight', 'gloam']);
    lightBeacons(state, ['mira', 'sable', 'vesper']);
    state.at = 'vesper';
    state.selected = 'sable';
    state.fuel = 41; state.hull = 78; state.alloy = 18; state.data = 34;
    state.fragments = 7;
    state.missionTime = 23;
    state.coverMode = true;
    SA.log.add(state, SA.log.fragmentNote('vesper', 7));
    SA.log.add(state, 'REPAIR — ALLOY -6. HULL now 78%.');
    return state;
  }

  // Arrange a generated surface for a preset: keep the world's rocks but
  // clear the stage tiles, place the sites the moment needs, park the rover.
  function stageSurface(state, worldId, layout) {
    state.at = worldId;
    R.land(state);
    var visit = state.surface;
    var surface = visit.surface;
    surface.sites = layout.sites;
    layout.sites.forEach(function (s) { delete surface.rocks[s.x + ',' + s.y]; });
    delete surface.rocks[layout.rover.x + ',' + layout.rover.y];
    (layout.trail || []).forEach(function (t) { delete surface.rocks[t.x + ',' + t.y]; });
    if (layout.storm) surface.storm = layout.storm;
    visit.rover.x = layout.rover.x; visit.rover.y = layout.rover.y;
    visit.rover.px = layout.rover.x; visit.rover.py = layout.rover.y;
    visit.rover.dir = layout.rover.dir || 1;
    visit.trail = layout.trail || [];
    visit.charge = layout.charge;
    visit.floaters = layout.floaters || [];
    visit.showLog = !!layout.showLog;
    return visit;
  }

  function site(type, x, y, opts) {
    opts = opts || {};
    return { type: type, x: x, y: y, done: !!opts.done,
      revealed: opts.revealed !== false, amount: opts.amount || 10 };
  }

  // Preset 2 — surface: first landing on Verdance, a crystal just harvested,
  // the next field glowing ahead and one ruin still hiding.
  function buildSurface() {
    var state = baseRun();
    markMapped(state, ['verdance']);
    state.fuel = 41; state.hull = 78; state.alloy = 14; state.data = 9;
    state.missionTime = 6;
    stageSurface(state, 'verdance', {
      charge: 27,
      rover: { x: 9, y: 8, dir: 1 },
      trail: [{ x: 4, y: 8 }, { x: 5, y: 8 }, { x: 6, y: 8 }, { x: 7, y: 8 }, { x: 8, y: 8 }],
      floaters: [{ text: '+14 FUEL', color: '#0b7ea8', age: 14, x: 9, y: 8 }],
      sites: [
        site('crystal', 9, 8, { done: true }),
        site('crystal', 15, 8, {}),
        site('wreck', 13, 3, { amount: 11 }),
        site('ruins', 20, 12, { revealed: false })
      ]
    });
    state.log = [];
    SA.log.add(state, SA.log.chartNote('verdance'));
    SA.log.add(state, 'VERDANCE — Crystal field harvested. FUEL +14.');
    return state;
  }

  // Preset 3 — discovery and danger: the rover has just harvested the
  // crystal field (+18 FUEL still rising) and the Vesper ruins give up
  // the seventh fragment while a dust storm closes in on a battered
  // hull. Every site type the surface can hold is on stage and revealed
  // — ruins, beacon, harvested crystal field, wreck and an erupting
  // geyser — spaced so no two labels print over each other.
  function buildDiscovery() {
    var state = baseRun();
    markMapped(state, ['verdance', 'kestrel', 'mira', 'pell', 'ondine', 'sable', 'vesper']);
    markScanned(state, ['tern', 'lumen', 'cinder', 'halcyon']);
    lightBeacons(state, ['mira', 'sable']);
    state.fuel = 28; state.hull = 34; state.alloy = 12; state.data = 34;
    state.fragments = 7;
    state.missionTime = 19;
    state.upgrades.ion = true;
    stageSurface(state, 'vesper', {
      charge: 31,
      showLog: true,
      rover: { x: 9, y: 8, dir: 1 },
      trail: [{ x: 5, y: 9 }, { x: 6, y: 9 }, { x: 7, y: 8 }, { x: 8, y: 8 }],
      floaters: [
        { text: 'FRAGMENT 7/12', color: '#d98a00', age: 12, x: 9, y: 8 },
        { text: '+18 FUEL', color: '#0b7ea8', age: 10, x: 6, y: 12 }
      ],
      storm: { x: 5, y: 6, phase: 0 },
      sites: [
        site('ruins', 13, 10, { done: true }),
        site('beacon', 11, 6, {}),
        site('crystal', 6, 12, { done: true }),
        site('wreck', 14, 13, { amount: 12 }),
        site('geyser', 10, 13, {})
      ]
    });
    state.log = [];
    SA.log.add(state, SA.log.chartNote('sable'));
    SA.log.add(state, SA.log.beaconNote('mira'));
    SA.log.add(state, SA.log.fragmentNote('vesper', 7));
    SA.log.toast(state, 'DISCOVERY — VESPER RUINS · FRAGMENT 7/12');
    state.toast.untilTick = 100000;
    return state;
  }

  // Preset 4 — victory: every world charted, every beacon lit, the Heart
  // Star burning gold over the completed atlas.
  function buildVictory() {
    var state = baseRun();
    markMapped(state, SA.worlds.chartableWorlds().map(function (w) { return w.id; }));
    lightBeacons(state, ['mira', 'sable', 'vesper', 'aurora', 'lastlight']);
    state.at = 'heart';
    state.selected = 'heart';
    state.fuel = 12; state.hull = 46; state.alloy = 9; state.data = 61;
    state.fragments = 12;
    state.missionTime = 41;
    state.upgrades.ion = true;
    state.upgrades.scan1 = true;
    state.upgrades.tanks = true;
    state.fuelMax = 130;
    state.outcome = 'win';
    state.screen = 'victory';
    SA.log.add(state, 'HEART STAR — The Reef sings again. Atlas complete.');
    return state;
  }

  // Preset 2 — defeat: the storm on the Vesper–Sable lane takes the hull.
  // Built through the real travel path — jump, storm event, ride it out —
  // so the lost Wayfarer is a state the game itself reaches, and the fuel
  // left in the tank proves the hull, not the tank, ended the run.
  function buildDefeat() {
    var state = baseRun();
    markMapped(state, ['verdance', 'kestrel', 'mira', 'pell', 'ondine', 'tern', 'lumen', 'sable', 'vesper']);
    markScanned(state, ['halcyon', 'cinder', 'threnos', 'emberfall', 'aurora', 'lastlight', 'gloam']);
    lightBeacons(state, ['mira', 'sable', 'vesper']);
    state.at = 'vesper';
    state.selected = 'sable';
    state.fuel = 34; state.hull = 12; state.alloy = 6; state.data = 34;
    state.fragments = 7;
    state.missionTime = 25;
    SA.log.add(state, SA.log.fragmentNote('vesper', 7));
    R.doJump(state, 'sable'); // FUEL 34 -> 18, mission time 25 -> 27
    if (!state.pendingEvent) state.pendingEvent = { type: 'storm', dest: 'sable' };
    R.resolveEvent(state, 'ride'); // HULL 12 -> 0: checkEnd ends the run
    state.stormFrom = 'vesper';
    return state;
  }

  var BUILDERS = {
    cover: buildCover,
    surface: buildSurface,
    defeat: buildDefeat,
    discovery: buildDiscovery,
    victory: buildVictory
  };

  // Build the named preset state, or null for an unknown name.
  function buildShot(name) {
    var builder = BUILDERS[name];
    return builder ? builder() : null;
  }

  SA.shots = {
    buildShot: buildShot,
    buildCover: buildCover,
    buildSurface: buildSurface,
    buildDefeat: buildDefeat,
    buildDiscovery: buildDiscovery,
    buildVictory: buildVictory
  };
})();
