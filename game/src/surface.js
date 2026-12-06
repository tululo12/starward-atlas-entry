// surface.js — rover exploration: a 24 by 16 tile daylight surface per world
// with crystal fields, wrecks, ruins, geysers, beacons and dust storms.
// Generation and rover logic are pure; the drawing half renders the same
// state the autopilot drives.
var SA = SA || {};
(function () {
  'use strict';
  var W = SA.worlds;
  var GRID_W = 24, GRID_H = 16;
  var LANDER = { x: 2, y: 8 };
  var MAX_CHARGE = 40;

  function key(x, y) { return x + ',' + y; }

  // Breadth-first reachability over open tiles, used to prove every site can
  // be reached from the lander before a surface is accepted.
  function reachable(surface, tx, ty) {
    var seen = {};
    var queue = [[LANDER.x, LANDER.y]];
    seen[key(LANDER.x, LANDER.y)] = true;
    while (queue.length) {
      var cur = queue.shift();
      if (cur[0] === tx && cur[1] === ty) return true;
      var dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      for (var i = 0; i < dirs.length; i++) {
        var nx = cur[0] + dirs[i][0], ny = cur[1] + dirs[i][1];
        if (nx < 0 || ny < 0 || nx >= GRID_W || ny >= GRID_H) continue;
        if (surface.rocks[key(nx, ny)] || seen[key(nx, ny)]) continue;
        seen[key(nx, ny)] = true;
        queue.push([nx, ny]);
      }
    }
    return false;
  }

  // Build one world's surface from its own seeded stream: the same world in
  // the same run always has the same layout.
  function generate(state, worldId) {
    var world = W.worldById(worldId);
    var rng = SA.rng.streamRng(state.seed, 'surface-' + worldId);
    var surface = { worldId: worldId, rocks: {}, sites: [], storm: null };
    var taken = {};
    taken[key(LANDER.x, LANDER.y)] = true;

    function freeTile(minDist) {
      for (var tries = 0; tries < 200; tries++) {
        var x = rng.int(0, GRID_W - 1), y = rng.int(0, GRID_H - 1);
        if (taken[key(x, y)]) continue;
        var d = Math.abs(x - LANDER.x) + Math.abs(y - LANDER.y);
        if (d < minDist) continue;
        taken[key(x, y)] = true;
        return { x: x, y: y };
      }
      return { x: GRID_W - 1, y: GRID_H - 1 };
    }

    function addSite(type, minDist) {
      var t = freeTile(minDist);
      var site = { type: type, x: t.x, y: t.y, done: false, revealed: false };
      if (type === 'wreck') site.amount = rng.int(8, 14);
      surface.sites.push(site);
      return site;
    }

    addSite('crystal', 5);
    addSite('crystal', 8);
    addSite('wreck', 6);
    if (world.kind === 'wreck') addSite('wreck', 9);
    addSite('ruins', 9);
    if (world.ring >= 2) addSite('geyser', 7);
    if (world.beacon) addSite('beacon', 10);

    // Scattered rocks give the driving texture; any rock that would seal a
    // site away from the lander is removed again.
    for (var i = 0; i < 30; i++) {
      var rx = rng.int(0, GRID_W - 1), ry = rng.int(0, GRID_H - 1);
      if (taken[key(rx, ry)]) continue;
      surface.rocks[key(rx, ry)] = true;
    }
    surface.sites.forEach(function (s) {
      if (!reachable(surface, s.x, s.y)) {
        // Clear a straight corridor rather than regenerate the world.
        var x = LANDER.x, y = LANDER.y;
        while (x !== s.x) { x += Math.sign(s.x - x); delete surface.rocks[key(x, y)]; }
        while (y !== s.y) { y += Math.sign(s.y - y); delete surface.rocks[key(x, y)]; }
      }
    });

    if (world.danger !== 'SAFE') {
      var st = freeTile(10);
      surface.storm = { x: st.x, y: st.y, phase: 0 };
    }
    return surface;
  }

  // Start a visit: rover on the lander pad, battery full, trail empty.
  function beginVisit(state, surface) {
    return {
      surface: surface,
      rover: { x: LANDER.x, y: LANDER.y, px: LANDER.x, py: LANDER.y, dir: 1 },
      charge: MAX_CHARGE,
      trail: [],
      floaters: [],
      moves: 0,
      inStorm: false,
      queue: []
    };
  }

  function siteAt(surface, x, y) {
    for (var i = 0; i < surface.sites.length; i++) {
      var s = surface.sites[i];
      if (s.x === x && s.y === y) return s;
    }
    return null;
  }

  function inStorm(surface, x, y) {
    if (!surface.storm) return false;
    return Math.abs(x - surface.storm.x) <= 1 && Math.abs(y - surface.storm.y) <= 1;
  }

  function addFloater(visit, text, color) {
    visit.floaters.push({ text: text, color: color, age: 0,
      x: visit.rover.x, y: visit.rover.y });
  }

  // What happens when the rover rolls onto a site tile.
  function activateSite(state, visit, site) {
    var world = W.worldById(visit.surface.worldId);
    if (site.type === 'crystal' && !site.done) {
      site.done = true; site.revealed = true;
      var gain = SA.upgrades.crystalYield(state, world.ring);
      state.fuel = Math.min(state.fuelMax, state.fuel + gain);
      addFloater(visit, '+' + gain + ' FUEL', '#0b7ea8');
      SA.log.add(state, world.name + ' — Crystal field harvested. FUEL +' + gain + '.');
    } else if (site.type === 'wreck' && !site.done) {
      site.done = true; site.revealed = true;
      var alloy = SA.upgrades.wreckYield(state, site.amount);
      state.alloy += alloy;
      addFloater(visit, '+' + alloy + ' ALLOY', '#b35c00');
      SA.log.add(state, world.name + ' — Wreck salvaged. ALLOY +' + alloy + '.');
    } else if (site.type === 'ruins' && !site.done) {
      site.done = true; site.revealed = true;
      if (world.fragment) {
        state.fragments++;
        SA.log.add(state, SA.log.fragmentNote(world.id, state.fragments));
        SA.log.toast(state, 'DISCOVERY — ' + world.name + ' RUINS · FRAGMENT ' + state.fragments + '/12');
        addFloater(visit, 'FRAGMENT ' + state.fragments + '/12', '#d98a00');
      } else {
        state.data += 8;
        SA.log.add(state, SA.log.ruinsDataNote(world.id));
        SA.log.toast(state, 'DISCOVERY — ' + world.name + ' RUINS · DATA +8');
        addFloater(visit, '+8 DATA', '#5b3fd4');
      }
    } else if (site.type === 'geyser' && !site.done) {
      site.done = true; site.revealed = true;
      state.data += 6;
      addFloater(visit, '+6 DATA', '#5b3fd4');
      SA.log.add(state, world.name + ' — Geyser sampled. DATA +6.');
      if (state.eventRng.chance(0.3)) {
        visit.charge = Math.max(0, visit.charge - 8);
        var nx = Math.max(0, Math.min(GRID_W - 1, visit.rover.x - 2));
        visit.rover.x = nx; visit.rover.px = nx;
        SA.log.add(state, world.name + ' — The geyser erupted. CHARGE -8, rover pushed back.');
        addFloater(visit, 'GEYSER! CHARGE -8', '#c73e1d');
      }
    } else if (site.type === 'beacon' && !site.done) {
      site.revealed = true;
      if (state.alloy >= SA.resources.BEACON_COST) {
        state.alloy -= SA.resources.BEACON_COST;
        site.done = true;
        state.worlds[world.id].beaconLit = true;
        state.beacons++;
        W.neighbours(world.id).forEach(function (n) {
          state.worlds[n.id].scanned = true;
        });
        SA.log.add(state, SA.log.beaconNote(world.id));
        SA.log.toast(state, 'BEACON LIT — ' + world.name + ' · ' + state.beacons + '/5');
        addFloater(visit, 'BEACON LIT ' + state.beacons + '/5', '#d98a00');
      } else {
        state.message = 'BEACON NEEDS ' + SA.resources.BEACON_COST + ' ALLOY TO REPAIR';
      }
    }
    SA.resources.checkEnd(state);
  }

  // One rover step. Returns '' or why the step failed.
  function moveRover(state, dx, dy) {
    var visit = state.surface;
    if (!visit || state.outcome) return 'NO ROVER';
    if (visit.charge <= 0) return 'CHARGE EMPTY — RECALL THE ROVER';
    var nx = visit.rover.x + dx, ny = visit.rover.y + dy;
    if (nx < 0 || ny < 0 || nx >= GRID_W || ny >= GRID_H) return 'EDGE OF THE CHARTED GROUND';
    if (visit.surface.rocks[key(nx, ny)]) return 'ROCKS BLOCK THE WAY';
    visit.trail.push({ x: visit.rover.x, y: visit.rover.y });
    if (visit.trail.length > 60) visit.trail.shift();
    visit.rover.x = nx; visit.rover.y = ny;
    if (dx !== 0) visit.rover.dir = dx;
    visit.charge--;
    visit.moves++;
    state.steps++;
    visit.inStorm = inStorm(visit.surface, nx, ny);
    if (visit.inStorm) visit.charge = Math.max(0, visit.charge - 3);
    if (nx === LANDER.x && ny === LANDER.y) visit.charge = MAX_CHARGE;
    // The dust storm drifts one tile every four rover steps.
    var storm = visit.surface.storm;
    if (storm && visit.moves % 4 === 0) {
      var rng = SA.rng.streamRng(state.seed + visit.moves, 'storm-drift');
      storm.x = Math.max(1, Math.min(GRID_W - 2, storm.x + rng.int(-1, 1)));
      storm.y = Math.max(1, Math.min(GRID_H - 2, storm.y + rng.int(-1, 1)));
    }
    var site = siteAt(visit.surface, nx, ny);
    if (site) activateSite(state, visit, site);
    return '';
  }

  // Reveal every site inside scanner radius. Costs 2 CHARGE.
  function scanSurface(state) {
    var visit = state.surface;
    if (!visit) return 'NO ROVER';
    if (visit.charge < 2) return 'NOT ENOUGH CHARGE TO SCAN';
    visit.charge -= 2;
    state.steps++;
    var radius = SA.upgrades.scanRadius(state);
    var found = 0;
    visit.surface.sites.forEach(function (s) {
      var d = Math.hypot(s.x - visit.rover.x, s.y - visit.rover.y);
      if (d <= radius && !s.revealed) { s.revealed = true; found++; }
    });
    state.message = found > 0 ? 'SCAN — ' + found + ' SITE' + (found > 1 ? 'S' : '') + ' REVEALED' : 'SCAN — NOTHING NEW IN RANGE';
    return '';
  }

  // Winch the rover home when its battery dies: 2 FUEL, charge refilled.
  function recall(state) {
    var visit = state.surface;
    if (!visit) return 'NO ROVER';
    if (state.fuel < SA.resources.RECALL_COST) return 'NOT ENOUGH FUEL TO RECALL';
    state.fuel -= SA.resources.RECALL_COST;
    visit.rover.x = LANDER.x; visit.rover.y = LANDER.y;
    visit.rover.px = LANDER.x; visit.rover.py = LANDER.y;
    visit.charge = MAX_CHARGE;
    visit.queue = [];
    state.steps++;
    SA.resources.checkEnd(state);
    return '';
  }

  // Shortest open path between two tiles, for click-to-drive and autopilot.
  function findPath(surface, from, to) {
    var prev = {};
    var queue = [[from.x, from.y]];
    prev[key(from.x, from.y)] = null;
    while (queue.length) {
      var cur = queue.shift();
      if (cur[0] === to.x && cur[1] === to.y) {
        var path = [];
        var k = key(cur[0], cur[1]);
        while (k) {
          var parts = k.split(',');
          path.unshift({ x: +parts[0], y: +parts[1] });
          k = prev[k];
        }
        return path.slice(1);
      }
      var dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      for (var i = 0; i < dirs.length; i++) {
        var nx = cur[0] + dirs[i][0], ny = cur[1] + dirs[i][1];
        if (nx < 0 || ny < 0 || nx >= GRID_W || ny >= GRID_H) continue;
        if (surface.rocks[key(nx, ny)] || prev[key(nx, ny)] !== undefined) continue;
        prev[key(nx, ny)] = key(cur[0], cur[1]);
        queue.push([nx, ny]);
      }
    }
    return null;
  }

  // ---- drawing -------------------------------------------------------------
  var GX = 24, GY = 150, TW = 1232 / GRID_W, TH = 492 / GRID_H;

  function tileCenter(x, y) {
    return { x: GX + (x + 0.5) * TW, y: GY + (y + 0.5) * TH };
  }

  function drawSite(g, state, site, tick) {
    var c = tileCenter(site.x, site.y);
    var world = W.worldById(state.surface.surface.worldId);
    if (!site.revealed) {
      SA.hud.haloText(g, '?', c.x, c.y, 30, 'rgba(22,38,77,0.55)');
      return;
    }
    if (site.type === 'crystal') {
      // A harvested field keeps a soft cyan breath and bright shard tips:
      // the fuel is gone, but the place still glitters where it grew.
      var glow = g.createRadialGradient(c.x, c.y, 2, c.x, c.y, 72);
      glow.addColorStop(0, site.done ? 'rgba(140,225,245,0.42)' : 'rgba(120,240,255,0.6)');
      glow.addColorStop(1, 'rgba(120,240,255,0)');
      g.fillStyle = glow;
      g.beginPath(); g.arc(c.x, c.y, 72, 0, Math.PI * 2); g.fill();
      var shards = [[-24, 12, 42], [0, -10, 62], [24, 12, 38], [-10, 16, 28], [13, 18, 24], [-32, 16, 22], [33, 18, 20]];
      shards.forEach(function (s, i) {
        g.fillStyle = site.done ? (i % 2 ? '#a8cede' : '#c4e6f2') : (i % 2 ? '#35c8ec' : '#8ff2ff');
        g.beginPath();
        g.moveTo(c.x + s[0] - 10, c.y + s[1] + 12);
        g.lineTo(c.x + s[0], c.y + s[1] - s[2] + 12);
        g.lineTo(c.x + s[0] + 10, c.y + s[1] + 12);
        g.closePath(); g.fill();
        g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 2; g.stroke();
        g.fillStyle = site.done ? 'rgba(255,255,255,0.55)' : 'rgba(255,255,255,0.75)';
        g.beginPath();
        g.moveTo(c.x + s[0], c.y + s[1] - s[2] + 12);
        g.lineTo(c.x + s[0] + 5, c.y + s[1] + 12);
        g.lineTo(c.x + s[0] - 2, c.y + s[1] + 12);
        g.closePath(); g.fill();
      });
      var yld = SA.upgrades.crystalYield(state, world.ring);
      if (site.done) {
        SA.hud.haloText(g, 'HARVESTED', c.x, c.y + 34, 30, '#5a6b82');
      } else {
        SA.hud.haloText(g, 'CRYSTAL FIELD +' + yld + ' FUEL', c.x, c.y - 36, 30, '#0b4d7a');
      }
    } else if (site.type === 'wreck') {
      g.save(); g.translate(c.x, c.y); g.rotate(-0.18); g.scale(1.55, 1.55);
      g.fillStyle = site.done ? '#b8a894' : '#e07b2a';
      g.beginPath();
      g.moveTo(-30, 10); g.lineTo(-12, -12); g.lineTo(18, -8); g.lineTo(30, 8); g.lineTo(10, 14); g.lineTo(-16, 14);
      g.closePath(); g.fill();
      g.strokeStyle = '#8a4d1d'; g.lineWidth = 2; g.stroke();
      g.fillStyle = '#ffd98a'; g.fillRect(-18, 2, 34, 5);
      g.fillStyle = '#7a4d2a'; g.beginPath(); g.arc(2, -4, 6, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#cfe8ff'; g.beginPath(); g.ellipse(12, -3, 6, 3.5, -0.2, 0, Math.PI * 2); g.fill();
      g.restore();
      SA.hud.haloText(g, site.done ? 'ALLOY WRECK — SALVAGED' : 'ALLOY WRECK', c.x, c.y - 44, 30, '#8a4d00');
    } else if (site.type === 'ruins') {
      // A ruin you can see across the cell: tall pillars, a lintel arch,
      // glyphs burning gold, and — while its fragment waits — the
      // fragment crystal hovering above the arch.
      g.fillStyle = 'rgba(20,40,80,0.18)';
      g.beginPath(); g.ellipse(c.x, c.y + 30, 86, 14, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#e8ddc4';
      [[-52, 62], [-18, 92], [16, 74], [50, 46]].forEach(function (p) {
        g.fillRect(c.x + p[0] - 10, c.y + 28 - p[1], 20, p[1]);
        g.strokeStyle = '#a08c5a'; g.lineWidth = 2;
        g.strokeRect(c.x + p[0] - 10, c.y + 28 - p[1], 20, p[1]);
        g.fillStyle = '#f4ecd8';
        g.fillRect(c.x + p[0] - 10, c.y + 28 - p[1], 7, p[1]);
        g.fillStyle = '#e8ddc4';
      });
      g.fillStyle = '#d8c9a3';
      g.fillRect(c.x - 68, c.y - 72, 138, 14);
      g.strokeStyle = '#a08c5a'; g.lineWidth = 2;
      g.strokeRect(c.x - 68, c.y - 72, 138, 14);
      // Glyphs glow until the fragment is taken.
      g.fillStyle = site.done ? '#a08c5a' : '#ffb84d';
      for (var i = 0; i < 5; i++) {
        var gx = c.x - 38 + i * 20;
        g.fillRect(gx, c.y - 34 + (i % 2) * 10, 9, 18);
      }
      if (!site.done) {
        var fg = g.createRadialGradient(c.x, c.y - 92, 2, c.x, c.y - 92, 34);
        fg.addColorStop(0, 'rgba(255,200,80,0.7)');
        fg.addColorStop(1, 'rgba(255,200,80,0)');
        g.fillStyle = fg;
        g.beginPath(); g.arc(c.x, c.y - 92, 34, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#ffb84d';
        g.beginPath();
        g.moveTo(c.x, c.y - 106); g.lineTo(c.x + 10, c.y - 92);
        g.lineTo(c.x, c.y - 78); g.lineTo(c.x - 10, c.y - 92);
        g.closePath(); g.fill();
      }
      SA.hud.haloText(g, site.done ? 'RUINS — CHARTED' : 'ANCIENT RUINS', c.x, c.y - 92, 30, '#7a4d00');
    } else if (site.type === 'geyser') {
      // An erupting vent: mineral cone, a tall steam plume and spray, so
      // the geyser system is visible wherever its site is revealed.
      g.fillStyle = '#c9b8a3';
      g.beginPath();
      g.moveTo(c.x - 34, c.y + 20); g.lineTo(c.x - 10, c.y - 14); g.lineTo(c.x + 10, c.y - 14); g.lineTo(c.x + 34, c.y + 20);
      g.closePath(); g.fill();
      g.strokeStyle = '#a08c7a'; g.lineWidth = 2; g.stroke();
      g.fillStyle = '#8ff2ff';
      g.beginPath(); g.ellipse(c.x, c.y - 12, 12, 5, 0, 0, Math.PI * 2); g.fill();
      for (var p = 0; p < 7; p++) {
        var ph = (tick / 12 + p * 1.1) % 6;
        g.fillStyle = 'rgba(205,245,255,' + (0.92 - ph * 0.12) + ')';
        g.beginPath();
        g.arc(c.x + Math.sin(tick / 9 + p * 1.6) * 6, c.y - 24 - ph * 16, 8 + ph * 3.6, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = 'rgba(120,200,240,0.5)';
        g.lineWidth = 1.5;
        g.stroke();
      }
      g.fillStyle = 'rgba(140,230,255,0.8)';
      for (var sp = 0; sp < 5; sp++) {
        var sa = -0.9 + sp * 0.45;
        g.beginPath();
        g.arc(c.x + Math.sin(sa) * 30, c.y - 26 - Math.cos(sa) * 16, 3.4, 0, Math.PI * 2);
        g.fill();
      }
      SA.hud.haloText(g, 'GEYSER', c.x, c.y + 46, 30, '#5b3fd4');
    } else if (site.type === 'beacon') {
      var lit = state.worlds[world.id].beaconLit;
      // A sleeping beacon still breathes a faint beam; a lit one throws
      // a bright column skyward. Either way the tower reads from afar.
      var beam = g.createLinearGradient(c.x, c.y - 150, c.x, c.y);
      beam.addColorStop(0, 'rgba(255,220,120,0)');
      beam.addColorStop(1, lit ? 'rgba(255,220,120,0.7)' : 'rgba(255,220,120,0.3)');
      g.fillStyle = beam;
      g.fillRect(c.x - 8, c.y - 150, 16, 150);
      g.fillStyle = '#eef6ff';
      g.fillRect(c.x - 7, c.y - 52, 14, 66);
      g.strokeStyle = '#5a7aa8'; g.lineWidth = 2;
      g.strokeRect(c.x - 7, c.y - 52, 14, 66);
      g.fillStyle = lit ? '#ffb84d' : '#c8d8ea';
      g.beginPath(); g.arc(c.x, c.y - 62, 13, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#7a4d00'; g.lineWidth = 2; g.stroke();
      g.strokeStyle = '#5a7aa8'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(c.x - 24, c.y + 16); g.lineTo(c.x, c.y - 18); g.lineTo(c.x + 24, c.y + 16); g.stroke();
      SA.hud.haloText(g, lit ? 'BEACON LIT' : 'BEACON — 10 ALLOY', c.x, c.y - 92, 30, '#7a4d00');
    }
  }

  function drawRover(g, visit, tick) {
    var c = tileCenter(visit.rover.px, visit.rover.py);
    var dir = visit.rover.dir;
    g.fillStyle = 'rgba(20,40,80,0.25)';
    g.beginPath(); g.ellipse(c.x, c.y + 32, 72, 15, 0, 0, Math.PI * 2); g.fill();
    // Dust kicked up behind the wheels: the rover is driving, not parked.
    for (var dp = 0; dp < 4; dp++) {
      g.fillStyle = 'rgba(255,240,210,' + (0.5 - dp * 0.1) + ')';
      g.beginPath();
      g.ellipse(c.x - dir * (58 + dp * 17), c.y + 24 - dp * 4, 11 - dp * 1.6, 7 - dp, 0, 0, Math.PI * 2);
      g.fill();
    }
    // Headlight cone ahead of the mast: the rover is working the ground
    // in front of it, not posing on it.
    var cone = g.createLinearGradient(c.x, c.y, c.x + dir * 150, c.y);
    cone.addColorStop(0, 'rgba(255,242,190,0.35)');
    cone.addColorStop(1, 'rgba(255,242,190,0)');
    g.fillStyle = cone;
    g.beginPath();
    g.moveTo(c.x + dir * 30, c.y - 14);
    g.lineTo(c.x + dir * 150, c.y - 44);
    g.lineTo(c.x + dir * 150, c.y + 30);
    g.closePath(); g.fill();
    g.save(); g.translate(c.x, c.y); g.scale(dir * 2.35, 2.35);
    // Wheels.
    g.fillStyle = '#33415e';
    [-24, -8, 8, 24].forEach(function (wx) {
      g.beginPath(); g.arc(wx, 12, 7, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#8fa8c8';
      g.beginPath(); g.arc(wx, 12, 3, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#33415e';
    });
    // Body.
    var body = g.createLinearGradient(0, -16, 0, 10);
    body.addColorStop(0, '#ffffff'); body.addColorStop(1, '#bfe0f5');
    g.fillStyle = body;
    SA.hud.roundRect(g, -30, -14, 60, 24, 7); g.fill();
    g.strokeStyle = '#2f5f9e'; g.lineWidth = 2; g.stroke();
    g.fillStyle = '#ffb84d'; g.fillRect(-30, 2, 60, 5);
    // Mast, camera eye and blinking beacon.
    g.strokeStyle = '#2f5f9e'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(14, -14); g.lineTo(14, -30); g.stroke();
    g.fillStyle = '#2fd4c4';
    g.beginPath(); g.arc(19, -30, 5, 0, Math.PI * 2); g.fill();
    if (Math.floor(tick / 20) % 2 === 0) {
      g.fillStyle = '#ff5c5c';
      g.beginPath(); g.arc(-16, -20, 3.5, 0, Math.PI * 2); g.fill();
    }
    g.restore();
  }

  function drawSurface(g, state, tick) {
    var visit = state.surface;
    var surface = visit.surface;
    var world = W.worldById(surface.worldId);
    // Daylight sky wash behind the grid, then the tiles themselves.
    var sky = g.createLinearGradient(0, 0, 0, 720);
    sky.addColorStop(0, world.sky);
    sky.addColorStop(1, world.ground2);
    g.fillStyle = sky;
    g.fillRect(0, 0, 1280, 720);
    var speck = SA.rng.streamRng(state.seed, 'speckle-' + world.id);
    var speckles = [];
    for (var si = 0; si < 240; si++) speckles.push([speck.range(GX, GX + 1232), speck.range(GY, GY + 492), speck.range(1, 3)]);
    // The ground is a place, not a board: one base tone washed with large
    // seeded dune patches in the world's two ground colours, a whisper of
    // tile grid for driving readability, and soft strata bands so the
    // surface reads as terrain at any size.
    g.fillStyle = world.ground2;
    g.fillRect(GX, GY, 1232, 492);
    var dune = SA.rng.streamRng(state.seed, 'dunes-' + world.id);
    // Patch tones stay saturated — the world's own colour leads, ground
    // and sky wash in smaller shares — so the terrain glows with the
    // world's hue instead of washing out to pastel.
    var tones = [world.color, world.color, world.ground, world.sky];
    for (var di = 0; di < 38; di++) {
      var ddx = GX + dune.range(0, 1232), ddy = GY + dune.range(0, 492);
      var dr = dune.range(90, 260);
      var dgrad = g.createRadialGradient(ddx, ddy, 0, ddx, ddy, dr);
      var tone = tones[di % tones.length];
      dgrad.addColorStop(0, tone + 'd4');
      dgrad.addColorStop(1, tone + '00');
      g.fillStyle = dgrad;
      g.beginPath(); g.ellipse(ddx, ddy, dr, dr * 0.55, 0, 0, Math.PI * 2); g.fill();
    }
    g.strokeStyle = 'rgba(255,255,255,0.20)';
    g.lineWidth = 1.5;
    for (var gx2 = 1; gx2 < GRID_W; gx2++) {
      g.beginPath(); g.moveTo(GX + gx2 * TW, GY); g.lineTo(GX + gx2 * TW, GY + 492); g.stroke();
    }
    for (var gy2 = 1; gy2 < GRID_H; gy2++) {
      g.beginPath(); g.moveTo(GX, GY + gy2 * TH); g.lineTo(GX + 1232, GY + gy2 * TH); g.stroke();
    }
    g.strokeStyle = 'rgba(255,255,255,0.28)';
    g.lineWidth = 2.5;
    g.strokeRect(GX + 1, GY + 1, 1230, 490);
    g.fillStyle = 'rgba(255,255,255,0.35)';
    speckles.forEach(function (s) {
      g.beginPath(); g.arc(s[0], s[1], s[2], 0, Math.PI * 2); g.fill();
    });
    // Alien ground tufts: small bright fans scattered by the same stream.
    var tuftRng = SA.rng.streamRng(state.seed, 'tufts-' + world.id);
    g.strokeStyle = 'rgba(255,255,255,0.55)';
    g.lineWidth = 2;
    for (var ti = 0; ti < 46; ti++) {
      var tx = GX + tuftRng.range(6, 1226), ty = GY + tuftRng.range(8, 486);
      g.beginPath();
      g.moveTo(tx, ty); g.lineTo(tx - 4, ty - 9);
      g.moveTo(tx, ty); g.lineTo(tx, ty - 11);
      g.moveTo(tx, ty); g.lineTo(tx + 4, ty - 9);
      g.stroke();
    }
    // Rocks.
    Object.keys(surface.rocks).forEach(function (k) {
      var p = k.split(',');
      var c = tileCenter(+p[0], +p[1]);
      g.fillStyle = '#8fa3bd';
      g.beginPath(); g.ellipse(c.x, c.y + 3, 15, 9, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#c3d4e8';
      g.beginPath(); g.ellipse(c.x - 4, c.y, 9, 5, 0, 0, Math.PI * 2); g.fill();
    });
    // Rover trail.
    visit.trail.forEach(function (t, i) {
      var c = tileCenter(t.x, t.y);
      g.fillStyle = 'rgba(51,65,94,' + (0.16 + 0.3 * (i / Math.max(1, visit.trail.length))) + ')';
      g.beginPath(); g.ellipse(c.x, c.y + 6, 13, 5, 0, 0, Math.PI * 2); g.fill();
    });
    // Scanner reach around the rover: a swept disc of light with a firm
    // ticked outer ring at full radius and a brighter pulse ring inside
    // it, so the scan visibly answers at any size.
    var rc = tileCenter(visit.rover.px, visit.rover.py);
    var radius = SA.upgrades.scanRadius(state);
    g.fillStyle = 'rgba(47,212,196,0.07)';
    g.beginPath(); g.ellipse(rc.x, rc.y, radius * TW, radius * TH, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(14,165,150,0.8)';
    g.lineWidth = 6;
    g.beginPath(); g.ellipse(rc.x, rc.y, radius * TW, radius * TH, 0, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = 'rgba(14,165,150,0.85)';
    g.lineWidth = 5; g.lineCap = 'round';
    for (var tk = 0; tk < 8; tk++) {
      var ta = tk * Math.PI / 4 + Math.PI / 8;
      var tx1 = rc.x + Math.cos(ta) * radius * TW * 0.94;
      var ty1 = rc.y + Math.sin(ta) * radius * TH * 0.94;
      var tx2 = rc.x + Math.cos(ta) * radius * TW * 1.06;
      var ty2 = rc.y + Math.sin(ta) * radius * TH * 1.06;
      g.beginPath(); g.moveTo(tx1, ty1); g.lineTo(tx2, ty2); g.stroke();
    }
    var pulseR = 0.55 + 0.2 * Math.sin(tick / 10);
    g.strokeStyle = 'rgba(47,212,196,0.9)';
    g.lineWidth = 4;
    g.beginPath(); g.ellipse(rc.x, rc.y, radius * TW * pulseR, radius * TH * pulseR, 0, 0, Math.PI * 2); g.stroke();
    // Lander pad and ship.
    var lc = tileCenter(LANDER.x, LANDER.y);
    g.strokeStyle = '#ffffff'; g.lineWidth = 3;
    g.beginPath(); g.ellipse(lc.x, lc.y + 6, 34, 12, 0, 0, Math.PI * 2); g.stroke();
    SA.starmap.drawShip(g, lc.x, lc.y - 12, 0.9, tick);
    SA.hud.haloText(g, 'LANDER', lc.x, lc.y - 46, 30, '#0b4d7a');
    surface.sites.forEach(function (s) { drawSite(g, state, s, tick); });
    // Dust storm: a bright swirling cell, never a dark one — big enough
    // that the threat registers before its label is even read.
    if (surface.storm) {
      var sc = tileCenter(surface.storm.x, surface.storm.y);
      g.fillStyle = 'rgba(255,214,150,0.45)';
      g.beginPath(); g.ellipse(sc.x, sc.y, TW * 2.1, TH * 2.1, 0, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(224,123,42,0.8)';
      g.lineWidth = 5;
      for (var a = 0; a < 4; a++) {
        g.beginPath();
        g.arc(sc.x, sc.y, 16 + a * 17, tick / 8 + a, tick / 8 + a + 3.6);
        g.stroke();
      }
      SA.hud.haloText(g, 'DUST STORM', sc.x, sc.y - TH * 2.5, 32, '#8a3d00');
    }
    drawRover(g, visit, tick);
    // Floating harvest numbers, lifted toward the find that earned them
    // and clear of site labels and storm art, so the number and the
    // place it came from never print over each other.
    visit.floaters.forEach(function (f) {
      var c = tileCenter(f.x, f.y);
      SA.hud.haloText(g, f.text, c.x + 30, c.y - 96 - f.age * 0.5, 40, f.color);
    });
    // Bottom bar: world name, actions, controls hint. Buttons are wide
    // enough that their labels sit inside their own borders.
    SA.hud.plainText(g, world.name + ' — ' + W.ringName(world.ring) + ' · ' + world.danger,
      24, 676, 26, '#16264d', 'left', 800);
    SA.hud.button(g, 'scan', 532, 658, 228, 46, 'SCAN — 2 CHARGE', { primary: true, size: 23 });
    SA.hud.button(g, 'liftoff', 768, 658, 228, 46, 'LIFT OFF — 3 FUEL', { size: 23 });
    SA.hud.button(g, 'recall', 1004, 658, 228, 46, 'RECALL — 2 FUEL', { size: 23 });
    SA.hud.plainText(g, 'WASD / Arrows — drive · SPACE — scan',
      24, 712, 22, '#16264d', 'left', 700);
    if (visit.showLog) drawSurfaceLog(g, state);
    else drawMinimap(g, state);
    // Last log entry strip (the full log panel replaces it when open).
    var last = state.log[state.log.length - 1];
    if (last && !visit.showLog) {
      SA.hud.panel(g, 24, 598, 660, 44);
      SA.hud.plainText(g, last.text, 38, 621, 25, '#16264d', 'left', 700);
    }
  }

  function drawMinimap(g, state) {
    var visit = state.surface;
    var x = 1056, y = 492, w = 200, h = 148;
    SA.hud.panel(g, x, y, w, h);
    SA.hud.plainText(g, 'SURFACE MAP', x + 12, y + 20, 22, '#3d5a8a', 'left', 800);
    var cw = (w - 24) / GRID_W, ch = (h - 44) / GRID_H;
    visit.surface.sites.forEach(function (s) {
      if (!s.revealed) return;
      g.fillStyle = s.done ? '#b8c4d4' : s.type === 'crystal' ? '#0b9dc4' : s.type === 'beacon' ? '#d98a00' : '#e07b2a';
      g.fillRect(x + 12 + s.x * cw, y + 36 + s.y * ch, cw - 1, ch - 1);
    });
    g.fillStyle = '#d98a00';
    g.fillRect(x + 12 + LANDER.x * cw - 2, y + 36 + LANDER.y * ch - 2, 6, 6);
    g.fillStyle = '#16264d';
    g.beginPath();
    g.arc(x + 12 + visit.rover.x * cw + cw / 2, y + 36 + visit.rover.y * ch + ch / 2, 4.5, 0, Math.PI * 2);
    g.fill();
  }

  // The discovery log panel: three newest entries in big type, each entry
  // a gold world name and its find in navy, inside a panel under 30% of
  // the frame width so the world keeps the rest. Entries wrap to at most
  // two lines; the panel grows down, never wider.
  function drawSurfaceLog(g, state) {
    var x = 896, y = 236, w = 368, h = 336;
    SA.hud.panel(g, x, y, w, h);
    SA.hud.plainText(g, 'DISCOVERY LOG', x + 18, y + 30, 30, '#7a4d00', 'left', 800);
    var entries = SA.log.recent(state, 3);
    var ly = y + 70;
    entries.forEach(function (e) {
      logEntryLines(g, e.text, w - 44).forEach(function (line) {
        if (ly > y + h - 16) return;
        drawLogLine(g, line, x + 18, ly);
        ly += 37;
      });
      ly += 8;
    });
  }

  // Wrap one entry for the panel; entry texts are kept short enough to
  // land on two lines at this size (see log.js notes).
  function logEntryLines(g, text, maxW) {
    return wrapLines(g, text, maxW, 33);
  }

  // One log line: a leading "WORLD —" name in dark gold, the rest navy.
  function drawLogLine(g, line, x, y) {
    var cut = line.indexOf(' — ');
    if (cut < 0) {
      SA.hud.plainText(g, line, x, y, 33, '#16264d', 'left', 800);
      return;
    }
    var name = line.slice(0, cut + 3);
    SA.hud.plainText(g, name, x, y, 33, '#7a4d00', 'left', 800);
    g.font = '800 33px "Segoe UI", Arial, sans-serif';
    var nameW = g.measureText(name).width;
    SA.hud.plainText(g, line.slice(cut + 3), x + nameW, y, 33, '#16264d', 'left', 800);
  }

  function wrapLines(g, text, maxW, size) {
    g.font = '700 ' + size + 'px "Segoe UI", Arial, sans-serif';
    var words = text.split(' ');
    var lines = [], cur = '';
    words.forEach(function (word) {
      var trial = cur ? cur + ' ' + word : word;
      if (g.measureText(trial).width > maxW && cur) { lines.push(cur); cur = word; }
      else cur = trial;
    });
    if (cur) lines.push(cur);
    return lines;
  }

  SA.surface = {
    GRID_W: GRID_W, GRID_H: GRID_H, LANDER: LANDER, MAX_CHARGE: MAX_CHARGE,
    generate: generate, beginVisit: beginVisit,
    moveRover: moveRover, scanSurface: scanSurface, recall: recall,
    findPath: findPath, siteAt: siteAt, tileCenter: tileCenter,
    drawSurface: drawSurface, GX: GX, GY: GY, TW: TW, TH: TH
  };
})();
