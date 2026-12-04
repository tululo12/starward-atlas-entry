// autopilot.js — deterministic playtest policies. These drive the pure game
// logic through whole runs to prove the economy works: a careful cartographer
// wins, a reckless rush loses, and both endings can really happen.
var SA = SA || {};
(function () {
  'use strict';
  var W = SA.worlds;
  var R = SA.resources;
  var S = SA.surface;

  // Cheapest route between two worlds as a list of hops, priced with the
  // refits the run currently owns.
  function routeTo(state, targetId) {
    var dist = {}, prev = {}, done = {};
    dist[state.at] = 0;
    while (true) {
      var cur = null, best = Infinity;
      Object.keys(dist).forEach(function (id) {
        if (!done[id] && dist[id] < best) { best = dist[id]; cur = id; }
      });
      if (cur === null) break;
      if (cur === targetId) break;
      done[cur] = true;
      W.neighbours(cur).forEach(function (n) {
        var c = R.jumpCost(state, cur, n.id);
        if (c === null) return;
        var nd = dist[cur] + c;
        if (dist[n.id] === undefined || nd < dist[n.id]) {
          dist[n.id] = nd; prev[n.id] = cur;
        }
      });
    }
    if (dist[targetId] === undefined) return null;
    var hops = [];
    var at = targetId;
    while (at !== state.at) { hops.unshift(at); at = prev[at]; }
    return { hops: hops, cost: dist[targetId] };
  }

  function surfaceOf(state, worldId) {
    var rec = state.worlds[worldId];
    if (!rec.surface) rec.surface = S.generate(state, worldId);
    return rec.surface;
  }

  // What a world still offers the run: fuel, alloy, a fragment, a beacon.
  function worldOffers(state, worldId) {
    var surface = surfaceOf(state, worldId);
    var world = W.worldById(worldId);
    var offers = { crystal: false, wreck: false, fragment: false, beacon: false, ruins: false };
    surface.sites.forEach(function (s) {
      if (s.done) return;
      if (s.type === 'crystal') offers.crystal = true;
      if (s.type === 'wreck') offers.wreck = true;
      if (s.type === 'ruins') { offers.ruins = true; if (world.fragment) offers.fragment = true; }
      if (s.type === 'beacon') offers.beacon = true;
    });
    return offers;
  }

  // Drive the rover to a tile. If the target is beyond the remaining
  // battery, head home for a free recharge first; if it is reachable,
  // go — the recall winch (2 FUEL) covers the trip back from a far site.
  function driveTo(state, tx, ty) {
    var visit = state.surface;
    var guard = 0;
    while ((visit.rover.x !== tx || visit.rover.y !== ty) && guard++ < 900) {
      if (visit.charge <= 0) {
        if (S.recall(state)) return false;
        if (state.outcome) return false;
        continue;
      }
      var path = S.findPath(visit.surface, visit.rover, { x: tx, y: ty });
      if (!path || !path.length) return false;
      var step = path[0];
      if (path.length > visit.charge) {
        var home = S.findPath(visit.surface, visit.rover, S.LANDER);
        if (home && home.length) step = home[0];
      }
      if (S.moveRover(state, step.x - visit.rover.x, step.y - visit.rover.y)) return false;
      if (state.outcome) return false;
    }
    return visit.rover.x === tx && visit.rover.y === ty;
  }

  // Work one surface visit: scan, then visit sites in the policy's order.
  function workSurface(state, wanted) {
    var visit = state.surface;
    var guard = 0;
    while (guard++ < 60 && !state.outcome) {
      var radius = SA.upgrades.scanRadius(state);
      var hidden = visit.surface.sites.some(function (s) { return !s.revealed && !s.done; });
      if (hidden && visit.charge > 12) S.scanSurface(state);
      var targets = visit.surface.sites.filter(function (s) {
        return !s.done && wanted(s, state);
      });
      if (!targets.length) break;
      targets.sort(function (a, b) {
        var pa = S.findPath(visit.surface, visit.rover, a);
        var pb = S.findPath(visit.surface, visit.rover, b);
        return (pa ? pa.length : 999) - (pb ? pb.length : 999);
      });
      var t = targets[0];
      if (!t.revealed) {
        // Walk toward it and scan again closer in.
        if (!driveTo(state, t.x, t.y)) break;
      } else if (!driveTo(state, t.x, t.y)) break;
      void radius;
    }
    driveTo(state, S.LANDER.x, S.LANDER.y);
  }

  // Resolve a travel event the careful way: spend fuel before hull when the
  // tank allows it.
  function resolveCareful(state) {
    var ev = state.pendingEvent;
    if (!ev) return;
    if (ev.type === 'storm') {
      R.resolveEvent(state, state.fuel >= 22 ? 'burn' : 'ride');
    } else {
      R.resolveEvent(state, state.fuel >= 20 ? 'round' : 'thread');
    }
  }

  function resolveReckless(state) {
    var ev = state.pendingEvent;
    if (!ev) return;
    R.resolveEvent(state, ev.type === 'storm' ? 'ride' : 'thread');
  }

  // Jump one hop toward a target, landing to refuel when the tank cannot
  // cover the next hop. Returns false when the run cannot proceed.
  function travelTo(state, targetId, resolve, refuel) {
    var guard = 0;
    while (state.at !== targetId && guard++ < 60 && !state.outcome) {
      if (state.pendingEvent) { resolve(state); continue; }
      var route = routeTo(state, targetId);
      if (!route || !route.hops.length) return false;
      var hop = route.hops[0];
      var cost = R.jumpCost(state, state.at, hop);
      if (state.fuel < cost) {
        if (!refuel) { R.checkEnd(state); return false; }
        if (!harvestHere(state)) { R.checkEnd(state); return false; }
        continue;
      }
      var err = R.doJump(state, hop);
      if (err) return false;
    }
    if (state.pendingEvent) resolve(state);
    return state.at === targetId;
  }

  // Land and take every crystal (and wreck) the current world offers.
  function harvestHere(state) {
    var offers = worldOffers(state, state.at);
    if (!offers.crystal && !offers.wreck) return false;
    R.land(state);
    workSurface(state, function (s) { return s.type === 'crystal' || s.type === 'wreck'; });
    R.liftOff(state);
    return !state.outcome;
  }

  // The careful cartographer: repair early, buy refits in a fixed order,
  // chase fragments and beacons nearest-first, and finish at the Heart Star.
  function greedyRun(seed) {
    var state = R.newGame(seed);
    state.screen = 'map';
    var buyOrder = ['ion', 'scan1', 'tanks', 'rig', 'sails', 'hullplate', 'scan2'];
    var guard = 0;
    while (!state.outcome && guard++ < 400) {
      if (state.pendingEvent) { resolveCareful(state); continue; }
      if (state.hull < 40 && state.alloy > 0) {
        R.repair(state, Math.ceil((80 - state.hull) / 4));
        continue;
      }
      var bought = false;
      for (var i = 0; i < buyOrder.length; i++) {
        if (!SA.upgrades.buyBlocker(state, SA.upgrades.defById(buyOrder[i]))) {
          SA.upgrades.buy(state, buyOrder[i]); bought = true; break;
        }
      }
      if (bought) continue;
      if (R.heartUnlocked(state)) {
        if (travelTo(state, 'heart', resolveCareful, true)) break;
        if (!harvestHere(state)) break;
        continue;
      }
      // Pick the nearest world that still holds something the atlas needs.
      var best = null, bestCost = Infinity;
      W.chartableWorlds().forEach(function (w) {
        var offers = worldOffers(state, w.id);
        var needs = offers.fragment || offers.ruins ||
          (offers.beacon && state.alloy >= R.BEACON_COST) ||
          (offers.crystal && state.fuel < 45) ||
          (offers.wreck && state.alloy < 12);
        if (!needs) return;
        var route = routeTo(state, w.id);
        if (route && route.cost < bestCost) { best = w.id; bestCost = route.cost; }
      });
      if (!best) {
        // Nothing needed is reachable: gather alloy, then look again.
        var wreckWorld = null;
        W.chartableWorlds().forEach(function (w) {
          if (worldOffers(state, w.id).wreck && !wreckWorld) wreckWorld = w.id;
        });
        if (!wreckWorld) break;
        best = wreckWorld;
      }
      if (state.at !== best) {
        if (!travelTo(state, best, resolveCareful, true)) break;
        continue;
      }
      R.land(state);
      workSurface(state, function (s, st) {
        if (s.type === 'beacon') return st.alloy >= R.BEACON_COST;
        return true;
      });
      if (state.outcome) break;
      var liftErr = R.liftOff(state);
      if (liftErr) break;
    }
    return summarize('greedy', state);
  }

  function summarize(policy, state) {
    return {
      policy: policy,
      outcome: state.outcome || 'unfinished',
      fuel: state.fuel, hull: state.hull, alloy: state.alloy, data: state.data,
      fragments: state.fragments, beacons: state.beacons,
      mapped: R.mappedCount(state), missionTime: state.missionTime,
      steps: state.steps
    };
  }

  // The reckless rush: straight for the outer ring, no repairs, no refits,
  // every storm ridden out. The Reef should punish this.
  function rushRun(seed) {
    var state = R.newGame(seed);
    state.screen = 'map';
    var targets = ['aurora', 'lastlight', 'gloam', 'threnos', 'emberfall'];
    var guard = 0;
    while (!state.outcome && guard++ < 300) {
      if (state.pendingEvent) { resolveReckless(state); continue; }
      var target = targets[0];
      if (state.at === target) {
        targets.push(targets.shift());
        R.land(state);
        workSurface(state, function (s) { return s.type === 'crystal'; });
        if (state.outcome) break;
        if (R.liftOff(state)) break;
        continue;
      }
      var route = routeTo(state, target);
      if (!route) break;
      var hop = route.hops[0];
      if (state.fuel < R.jumpCost(state, state.at, hop)) {
        if (!harvestHere(state)) break;
        continue;
      }
      if (R.doJump(state, hop)) break;
    }
    return summarize('rush-outer', state);
  }

  // The stranded proof: strip every crystal from the inner and middle rings,
  // then shuttle between two dry worlds until the tank can no longer pay
  // for a lane.
  function strandedRun(seed) {
    var state = R.newGame(seed);
    state.screen = 'map';
    var guard = 0;
    while (!state.outcome && guard++ < 300) {
      if (state.pendingEvent) { resolveCareful(state); continue; }
      var dry = null;
      W.chartableWorlds().forEach(function (w) {
        if (w.ring <= 2 && worldOffers(state, w.id).crystal && !dry) dry = w.id;
      });
      if (dry) {
        if (state.at !== dry) {
          if (!travelTo(state, dry, resolveCareful, true)) break;
          continue;
        }
        R.land(state);
        workSurface(state, function (s) { return s.type === 'crystal'; });
        if (R.liftOff(state)) break;
        continue;
      }
      // All inner and middle crystals are gone: burn the tank on the
      // Vesper–Sable lane until no lane is affordable.
      if (state.at !== 'vesper' && state.at !== 'sable') {
        if (!travelTo(state, 'vesper', resolveCareful, false)) break;
        continue;
      }
      var other = state.at === 'vesper' ? 'sable' : 'vesper';
      if (R.doJump(state, other)) break;
    }
    return summarize('stranded', state);
  }

  // Travel that harvests crystals at every world it passes through, so a
  // long refill trip never strands itself on a dry intermediate world.
  function travelHarvesting(state, targetId, resolve) {
    var guard = 0;
    while (state.at !== targetId && guard++ < 80 && !state.outcome) {
      if (state.pendingEvent) { resolve(state); continue; }
      if (worldOffers(state, state.at).crystal) { harvestHere(state); continue; }
      var route = routeTo(state, targetId);
      if (!route || !route.hops.length) return false;
      var hop = route.hops[0];
      if (state.fuel < R.jumpCost(state, state.at, hop)) {
        R.checkEnd(state);
        return false;
      }
      if (R.doJump(state, hop)) return false;
    }
    if (state.pendingEvent) resolve(state);
    return state.at === targetId;
  }

  // The hull-breach proof: first refit for cheap, self-refilling, rich
  // jumps (ion drive, solar sails and survey rig multiply storm exposure),
  // then shuttle the outer Emberfall–Aurora lane riding every storm and
  // threading every asteroid field, never repairing, until the hull gives
  // out. Refills prefer stormy routes and keep a deep reserve.
  function hullRun(seed) {
    var state = R.newGame(seed);
    state.screen = 'map';
    var gather = ['verdance', 'kestrel', 'mira', 'pell', 'ondine', 'halcyon', 'cinder', 'vesper'];
    var guard = 0;
    while (!state.outcome && guard++ < 200) {
      if (state.pendingEvent) { resolveReckless(state); continue; }
      if (!state.upgrades.ion && !SA.upgrades.buyBlocker(state, SA.upgrades.defById('ion'))) {
        SA.upgrades.buy(state, 'ion'); continue;
      }
      if (!state.upgrades.sails && !SA.upgrades.buyBlocker(state, SA.upgrades.defById('sails'))) {
        SA.upgrades.buy(state, 'sails'); continue;
      }
      if (!state.upgrades.rig && !SA.upgrades.buyBlocker(state, SA.upgrades.defById('rig'))) {
        SA.upgrades.buy(state, 'rig'); continue;
      }
      if (state.upgrades.ion && state.upgrades.sails && state.upgrades.rig) break;
      var next = gather.find(function (id) { return !state.worlds[id].mapped; });
      if (!next) break;
      if (state.at !== next) {
        if (!travelHarvesting(state, next, resolveReckless)) break;
        continue;
      }
      R.land(state);
      workSurface(state, function (s) { return s.type !== 'beacon' && s.type !== 'geyser'; });
      if (state.outcome) break;
      if (R.liftOff(state)) break;
    }
    guard = 0;
    while (!state.outcome && guard++ < 400) {
      if (state.pendingEvent) { resolveReckless(state); continue; }
      if (state.fuel < 60) {
        if (worldOffers(state, state.at).crystal) { harvestHere(state); continue; }
        // Pick a reachable crystal world, preferring stormy routes: every
        // refill trip should also be storm exposure.
        var target = null, bestScore = null;
        W.chartableWorlds().forEach(function (w) {
          if (!worldOffers(state, w.id).crystal) return;
          var route = routeTo(state, w.id);
          if (!route) return;
          var f = state.fuel, cur = state.at, ok = true, stormy = 0;
          route.hops.forEach(function (hop) {
            var surf = surfaceOf(state, cur);
            var crystals = surf.sites.filter(function (s) { return s.type === 'crystal' && !s.done; }).length;
            if (crystals) f = Math.min(state.fuelMax, f + crystals * SA.upgrades.crystalYield(state, W.worldById(cur).ring) - R.LIFTOFF_COST - 6);
            var hopCost = R.jumpCost(state, cur, hop);
            if (f < hopCost) ok = false;
            f -= hopCost;
            if (state.upgrades.sails) f = Math.min(state.fuelMax, f + 2);
            if (W.worldById(hop).danger !== 'SAFE') stormy++;
            cur = hop;
          });
          if (!ok) return;
          var score = (w.ring >= 2 ? 100 : 0) + stormy * 10 - route.cost;
          if (bestScore === null || score > bestScore) { target = w.id; bestScore = score; }
        });
        if (!target) {
          // No refill route pays for itself: move toward the nearest
          // crystal world if that hop is affordable, else burn what is
          // left on a stormy lane, else give up.
          var toward = null, towardCost = Infinity;
          W.chartableWorlds().forEach(function (w) {
            if (!worldOffers(state, w.id).crystal) return;
            var route = routeTo(state, w.id);
            if (route && route.cost < towardCost) { toward = route.hops[0]; towardCost = route.cost; }
          });
          var burn = null;
          W.neighbours(state.at).forEach(function (n) {
            var w = W.worldById(n.id);
            if (w.danger !== 'SAFE' && state.fuel >= R.jumpCost(state, state.at, n.id)) burn = n.id;
          });
          var hopTo = (toward && state.fuel >= R.jumpCost(state, state.at, toward)) ? toward : burn;
          if (!hopTo) break;
          if (R.doJump(state, hopTo)) break;
          continue;
        }
        travelHarvesting(state, target, resolveReckless);
        continue;
      }
      if (state.at !== 'emberfall' && state.at !== 'aurora') {
        if (!travelHarvesting(state, 'emberfall', resolveReckless)) break;
        continue;
      }
      var other = state.at === 'emberfall' ? 'aurora' : 'emberfall';
      if (R.doJump(state, other)) break;
    }
    return summarize('hull-breach', state);
  }

  function runAll(seed) {
    return {
      greedy: greedyRun(seed),
      rush: rushRun(seed),
      stranded: strandedRun(seed),
      hull: hullRun(seed)
    };
  }

  SA.autopilot = {
    runAll: runAll,
    greedyRun: greedyRun,
    rushRun: rushRun,
    strandedRun: strandedRun,
    hullRun: hullRun,
    routeTo: routeTo
  };
})();
