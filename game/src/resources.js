// resources.js — the run state and the economy: FUEL, HULL, ALLOY, DATA,
// fragments and beacons, plus jumps, travel events, repairs and the win /
// lose checks. Pure logic only — no drawing — so the autopilot playtest can
// drive whole runs headlessly.
var SA = SA || {};
(function () {
  'use strict';
  var W = SA.worlds;

  var START = { fuel: 65, fuelMax: 100, hull: 100, alloy: 6, data: 0 };
  var LIFTOFF_COST = 3;
  var RECALL_COST = 2;
  var FAR_SCAN_COST = 2;
  var BEACON_COST = 10;
  var HEART_COST = 25;

  // A fresh run. The event generator is its own stream so surface layout
  // draws never shift travel outcomes.
  function newGame(seed) {
    var worlds = {};
    W.WORLDS.forEach(function (w) {
      worlds[w.id] = { mapped: w.id === 'home', scanned: w.id === 'home',
        beaconLit: false, surface: null };
    });
    return {
      seed: seed,
      eventRng: SA.rng.streamRng(seed, 'travel-events'),
      screen: 'title',
      at: 'home',
      selected: 'verdance',
      fuel: START.fuel, fuelMax: START.fuelMax, hull: START.hull,
      alloy: START.alloy, data: START.data,
      fragments: 0, beacons: 0, missionTime: 0, steps: 0,
      worlds: worlds,
      upgrades: {},
      log: [],
      toast: null,
      message: '',
      pendingEvent: null,
      outcome: null,
      surface: null
    };
  }

  function mappedCount(state) {
    var n = 0;
    W.chartableWorlds().forEach(function (w) {
      if (state.worlds[w.id].mapped) n++;
    });
    return n;
  }

  function heartUnlocked(state) {
    return state.fragments >= 12 && state.beacons >= 5;
  }

  // What a jump really costs after refits. The Heart Star lane always costs
  // the full 25: the last jump is meant to be planned for.
  function jumpCost(state, from, to) {
    var base = W.laneCost(from, to);
    if (base === null) return null;
    if (to === 'heart' || from === 'heart') return HEART_COST;
    if (state.upgrades.ion) return Math.max(4, Math.floor(base * 0.8));
    return base;
  }

  function cheapestJumpFrom(state, id) {
    var best = null;
    W.neighbours(id).forEach(function (n) {
      var c = jumpCost(state, id, n.id);
      if (best === null || c < best) best = c;
    });
    return best;
  }

  // Travel hazard roll for arriving at a world. Halcyon and the inner ring
  // are safe; the middle ring storms, the outer ring storms and threads
  // asteroid lanes.
  function rollTravelEvent(state, destId) {
    var dest = W.worldById(destId);
    if (dest.ring === 2 && dest.danger === 'STORMY') {
      if (state.eventRng.chance(0.25)) return { type: 'storm', dest: destId };
    }
    if (dest.ring === 3) {
      if (state.eventRng.chance(0.20)) return { type: 'asteroid', dest: destId };
      if (state.eventRng.chance(0.45)) return { type: 'storm', dest: destId };
    }
    return null;
  }

  // Begin a jump. Returns '' on success or the reason it cannot start.
  function doJump(state, toId) {
    if (state.outcome) return 'RUN OVER';
    var cost = jumpCost(state, state.at, toId);
    if (cost === null) return 'NO LANE TO ' + W.worldById(toId).name;
    if (toId === 'heart' && !heartUnlocked(state)) {
      return 'HEART STAR LOCKED — 12 FRAGMENTS + 5 BEACONS';
    }
    if (state.fuel < cost) return 'NOT ENOUGH FUEL — HARVEST CRYSTALS BELOW';
    state.fuel -= cost;
    state.at = toId;
    state.selected = toId;
    var dest = W.worldById(toId);
    state.missionTime += dest.ring === 3 || dest.ring === 4 ? 3 : dest.ring;
    state.steps++;
    if (toId === 'heart') { state.outcome = 'win'; state.screen = 'victory'; return ''; }
    var ev = rollTravelEvent(state, toId);
    if (ev) { state.pendingEvent = ev; return ''; }
    finishArrival(state);
    return '';
  }

  // Arrival bookkeeping shared by clean jumps and resolved events.
  function finishArrival(state) {
    if (state.upgrades.sails) {
      state.fuel = Math.min(state.fuelMax, state.fuel + 2);
    }
    checkEnd(state);
  }

  // Resolve a travel event choice: 'ride'/'burn' for storms,
  // 'thread'/'round' for asteroid lanes.
  function resolveEvent(state, choice) {
    var ev = state.pendingEvent;
    if (!ev) return '';
    var plate = state.upgrades.hullplate ? 0.5 : 1;
    if (ev.type === 'storm') {
      if (choice === 'burn') {
        if (state.fuel < 8) return 'NOT ENOUGH FUEL TO BURN AROUND';
        state.fuel -= 8;
        SA.log.add(state, 'SOLAR STORM — Burned around it. FUEL -8.');
      } else {
        var dmg = Math.floor(12 * plate);
        state.hull -= dmg;
        SA.log.add(state, 'SOLAR STORM — Rode it out. HULL -' + dmg + '.');
      }
    } else {
      if (choice === 'round') {
        if (state.fuel < 6) return 'NOT ENOUGH FUEL FOR THE LONG WAY';
        state.fuel -= 6;
        SA.log.add(state, 'ASTEROID LANE — Took the long way round. FUEL -6.');
      } else if (state.eventRng.chance(0.5)) {
        var hit = Math.floor(10 * plate);
        state.hull -= hit;
        SA.log.add(state, 'ASTEROID LANE — A rock clipped the hull. HULL -' + hit + '.');
      } else {
        state.alloy += 6;
        SA.log.add(state, 'ASTEROID LANE — Clean thread. Salvage ALLOY +6.');
      }
    }
    state.pendingEvent = null;
    state.steps++;
    finishArrival(state);
    return '';
  }

  // Long-range scan of a neighbouring world: reveals what it holds and how
  // dangerous it is, never its surface finds.
  function farScan(state, worldId) {
    if (W.laneCost(state.at, worldId) === null) return 'TOO FAR TO SCAN';
    if (state.worlds[worldId].scanned) return 'ALREADY SCANNED';
    if (state.fuel < FAR_SCAN_COST) return 'NOT ENOUGH FUEL TO SCAN';
    state.fuel -= FAR_SCAN_COST;
    state.worlds[worldId].scanned = true;
    var w = W.worldById(worldId);
    SA.log.add(state, 'SCAN — ' + w.name + ': ' + w.kind.toUpperCase() + ' world, ' + w.danger + '.');
    state.steps++;
    checkEnd(state);
    return '';
  }

  // Touch down on the current world. The first landing charts it in the
  // atlas and pays the mapping DATA.
  function land(state) {
    if (state.at === 'heart') return 'THE HEART STAR HAS NO SURFACE';
    var rec = state.worlds[state.at];
    if (!rec.surface) rec.surface = SA.surface.generate(state, state.at);
    state.surface = SA.surface.beginVisit(state, rec.surface);
    state.screen = 'surface';
    if (!rec.mapped) {
      rec.mapped = true;
      rec.scanned = true;
      state.data += 5;
      SA.log.add(state, SA.log.chartNote(state.at));
    }
    state.steps++;
    return '';
  }

  function liftOff(state) {
    if (state.fuel < LIFTOFF_COST) return 'NOT ENOUGH FUEL TO LIFT OFF — HARVEST CRYSTALS';
    state.fuel -= LIFTOFF_COST;
    state.screen = 'map';
    state.surface = null;
    state.steps++;
    checkEnd(state);
    return '';
  }

  // Trade ALLOY for hull plating: 1 ALLOY restores 4% HULL.
  function repair(state, alloyToSpend) {
    var want = Math.min(alloyToSpend, state.alloy);
    var need = Math.ceil((100 - state.hull) / 4);
    var spend = Math.min(want, need);
    if (spend <= 0) return state.hull >= 100 ? 'HULL ALREADY WHOLE' : 'NO ALLOY TO REPAIR WITH';
    state.alloy -= spend;
    state.hull = Math.min(100, state.hull + spend * 4);
    SA.log.add(state, 'REPAIR — ALLOY -' + spend + '. HULL now ' + state.hull + '%.');
    state.steps++;
    return '';
  }

  // Can the current world still give fuel? The stranded check needs this:
  // a dry tank above a living crystal field is a problem, not an ending.
  function fuelRemainsHere(state) {
    var rec = state.worlds[state.at];
    if (!rec.surface) rec.surface = SA.surface.generate(state, state.at);
    return rec.surface.sites.some(function (s) {
      return s.type === 'crystal' && !s.done;
    });
  }

  // End-of-run checks, called after every action that moves a number.
  function checkEnd(state) {
    if (state.outcome) return;
    if (state.hull <= 0) {
      state.hull = 0;
      state.outcome = 'hull';
      state.screen = 'defeat';
      return;
    }
    if (state.upgrades.sails) return; // sunlight always refills a little
    var cheapest = cheapestJumpFrom(state, state.at);
    var canLeave = cheapest !== null && state.fuel >= cheapest;
    var canLift = state.screen !== 'surface' || state.fuel >= LIFTOFF_COST;
    if (!canLeave && !canLift && !fuelRemainsHere(state)) {
      state.outcome = 'stranded';
      state.screen = 'defeat';
    } else if (!canLeave && state.screen === 'map' && !fuelRemainsHere(state)) {
      state.outcome = 'stranded';
      state.screen = 'defeat';
    }
  }

  SA.resources = {
    newGame: newGame,
    mappedCount: mappedCount,
    heartUnlocked: heartUnlocked,
    jumpCost: jumpCost,
    cheapestJumpFrom: cheapestJumpFrom,
    doJump: doJump,
    resolveEvent: resolveEvent,
    farScan: farScan,
    land: land,
    liftOff: liftOff,
    repair: repair,
    fuelRemainsHere: fuelRemainsHere,
    checkEnd: checkEnd,
    LIFTOFF_COST: LIFTOFF_COST,
    RECALL_COST: RECALL_COST,
    FAR_SCAN_COST: FAR_SCAN_COST,
    BEACON_COST: BEACON_COST,
    HEART_COST: HEART_COST
  };
})();
