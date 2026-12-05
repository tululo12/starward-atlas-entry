// starmap.js — the luminous star map: nebula, sixteen named worlds, route
// lanes with fuel costs, the Wayfarer, and the locked Heart Star. Also the
// travel-event modal that interrupts a jump with a decision.
var SA = SA || {};
(function () {
  'use strict';
  var W = SA.worlds;
  var nebulaCache = null;

  // The space backdrop is painted once: layered nebula clouds in teal,
  // violet and rose over a luminous blue, with a dense star field. Space in
  // the Silent Reef is never black.
  function makeNebula(seed) {
    var c = document.createElement('canvas');
    c.width = 1280; c.height = 720;
    var g = c.getContext('2d');
    var base = g.createLinearGradient(0, 0, 1280, 720);
    base.addColorStop(0, '#5a8ef0');
    base.addColorStop(0.45, '#7a68e8');
    base.addColorStop(1, '#9a6ad4');
    g.fillStyle = base;
    g.fillRect(0, 0, 1280, 720);
    var rng = SA.rng.streamRng(seed, 'nebula');
    var tints = ['#6fe9da', '#ffa4c2', '#ac96ff', '#74c4ff', '#ffd98a', '#84eebd'];
    for (var i = 0; i < 30; i++) {
      var x = rng.range(-80, 1360), y = rng.range(-40, 760);
      var r = rng.range(90, 300);
      var grad = g.createRadialGradient(x, y, 0, x, y, r);
      var tint = tints[i % tints.length];
      grad.addColorStop(0, tint + 'd9');
      grad.addColorStop(1, tint + '00');
      g.fillStyle = grad;
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
    // Star field: many small bright points, a few with cross sparkle.
    for (var s = 0; s < 550; s++) {
      var sx = rng.range(0, 1280), sy = rng.range(0, 720);
      var sr = rng.range(0.7, 2.2);
      g.fillStyle = 'rgba(255,255,255,' + rng.range(0.5, 1).toFixed(2) + ')';
      g.beginPath(); g.arc(sx, sy, sr, 0, Math.PI * 2); g.fill();
      if (s % 37 === 0) {
        g.strokeStyle = 'rgba(255,255,255,0.55)';
        g.lineWidth = 1.4;
        g.beginPath();
        g.moveTo(sx - 7, sy); g.lineTo(sx + 7, sy);
        g.moveTo(sx, sy - 7); g.lineTo(sx, sy + 7);
        g.stroke();
      }
    }
    // Faint ring guides around the anchorage.
    g.strokeStyle = 'rgba(255,255,255,0.16)';
    g.lineWidth = 2;
    [150, 265, 380].forEach(function (r) {
      g.beginPath(); g.ellipse(640, 408, r * 1.28, r * 0.82, 0, 0, Math.PI * 2); g.stroke();
    });
    return c;
  }

  function nebula(seed) {
    if (!nebulaCache) nebulaCache = makeNebula(seed);
    return nebulaCache;
  }

  // Drawn radius: outer worlds swell most so the far chart reads first;
  // every map element (disc, halo, labels, rings, ship offset, hit test)
  // shares this one scale so nothing drifts out of register.
  function radiusOf(w) {
    return w.r * (w.ring >= 3 ? 1.15 : 1.1);
  }

  // One world: a saturated sphere with a lit side, banding, and — once its
  // beacon burns — a gold halo. Unscanned worlds stay muted with a "?".
  function drawPlanet(g, state, w, tick) {
    var rec = state.worlds[w.id];
    var known = rec.mapped || rec.scanned || w.id === 'home';
    var r = radiusOf(w);
    if (rec.beaconLit) {
      var halo = g.createRadialGradient(w.x, w.y, r, w.x, w.y, r * 2.4);
      halo.addColorStop(0, 'rgba(255,205,80,0.75)');
      halo.addColorStop(1, 'rgba(255,205,80,0)');
      g.fillStyle = halo;
      g.beginPath(); g.arc(w.x, w.y, r * 2.4, 0, Math.PI * 2); g.fill();
    }
    var grad = g.createRadialGradient(w.x - r * 0.4, w.y - r * 0.4, r * 0.2, w.x, w.y, r);
    grad.addColorStop(0, known ? '#ffffff' : '#dfe9f5');
    grad.addColorStop(0.45, w.color);
    grad.addColorStop(1, w.color2);
    g.fillStyle = grad;
    g.beginPath(); g.arc(w.x, w.y, r, 0, Math.PI * 2); g.fill();
    g.save();
    g.beginPath(); g.arc(w.x, w.y, r, 0, Math.PI * 2); g.clip();
    g.fillStyle = 'rgba(255,255,255,0.28)';
    g.beginPath(); g.ellipse(w.x, w.y - r * 0.25, r, r * 0.22, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(20,30,80,0.12)';
    g.beginPath(); g.ellipse(w.x, w.y + r * 0.4, r, r * 0.2, 0, 0, Math.PI * 2); g.fill();
    g.restore();
    g.strokeStyle = 'rgba(255,255,255,0.75)';
    g.lineWidth = 2;
    g.beginPath(); g.arc(w.x, w.y, r, 0, Math.PI * 2); g.stroke();
    if (w.id === 'heart') drawHeartStar(g, state, w, tick);
    // Name beside the world, flipped above it where the frame edge or the
    // destination panel would swallow it; unscanned worlds keep their mystery.
    var label = w.id === 'heart' ? '' : (known ? w.name : '? ? ?');
    var nameAbove = false;
    if (label) {
      var side = w.label || 'below';
      nameAbove = side === 'above';
      if (side === 'left') {
        SA.hud.haloText(g, label, w.x - r - 10, w.y, 34, '#16264d', 'right');
      } else {
        SA.hud.haloText(g, label, w.x, nameAbove ? w.y - r - 24 : w.y + r + 24, 34, '#16264d');
      }
    }
    if (rec.beaconLit && state.at !== w.id) {
      SA.hud.haloText(g, 'BEACON LIT', w.x, nameAbove ? w.y - r - 60 : w.y - r - 18, 26, '#b35c00');
    }
  }

  // The Heart Star: dim and labelled with its price until the atlas is
  // complete, then a great gold star with rays.
  function drawHeartStar(g, state, w, tick) {
    var lit = SA.resources.heartUnlocked(state) || state.outcome === 'win';
    var pulse = 1 + Math.sin(tick / 18) * 0.06;
    if (lit) {
      var halo = g.createRadialGradient(w.x, w.y, 10, w.x, w.y, 150 * pulse);
      halo.addColorStop(0, 'rgba(255,230,150,0.95)');
      halo.addColorStop(0.5, 'rgba(255,190,80,0.5)');
      halo.addColorStop(1, 'rgba(255,190,80,0)');
      g.fillStyle = halo;
      g.beginPath(); g.arc(w.x, w.y, 150 * pulse, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(255,220,120,0.8)';
      g.lineWidth = 4;
      for (var i = 0; i < 8; i++) {
        var a = (i / 8) * Math.PI * 2 + tick / 240;
        g.beginPath();
        g.moveTo(w.x + Math.cos(a) * 34, w.y + Math.sin(a) * 34);
        g.lineTo(w.x + Math.cos(a) * 78 * pulse, w.y + Math.sin(a) * 78 * pulse);
        g.stroke();
      }
    }
    SA.hud.haloText(g, 'HEART STAR', w.x - w.r - 12, w.y - 16, 28, '#7a4d00', 'right');
    if (!lit) SA.hud.haloText(g, '12 FRAGMENTS + 5 BEACONS', w.x - w.r - 12, w.y + 28, 24, '#7a4d00', 'right');
  }

  // The Wayfarer: a bright dart with fins, a canopy glint and a drifting
  // engine trail, drawn large enough to read at thumbnail size.
  function drawShip(g, x, y, scale, tick) {
    g.save();
    g.translate(x, y);
    g.scale(scale, scale);
    var bob = Math.sin(tick / 22) * 2;
    g.translate(0, bob);
    // Engine trail: three fading puffs behind the hull.
    for (var i = 0; i < 3; i++) {
      g.fillStyle = 'rgba(140,230,255,' + (0.5 - i * 0.13) + ')';
      g.beginPath();
      g.ellipse(-26 - i * 12, 2 + Math.sin(tick / 9 + i) * 2, 9 - i * 2, 5 - i, 0, 0, Math.PI * 2);
      g.fill();
    }
    // Fins.
    g.fillStyle = '#ff8a5c';
    g.beginPath(); g.moveTo(-6, -4); g.lineTo(-20, -18); g.lineTo(-12, 0); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(-6, 6); g.lineTo(-20, 20); g.lineTo(-12, 2); g.closePath(); g.fill();
    // Hull.
    var hull = g.createLinearGradient(0, -12, 0, 12);
    hull.addColorStop(0, '#ffffff');
    hull.addColorStop(0.5, '#cfe8ff');
    hull.addColorStop(1, '#7fb8ea');
    g.fillStyle = hull;
    g.beginPath();
    g.moveTo(26, 1); g.lineTo(6, -11); g.lineTo(-16, -8); g.lineTo(-20, 1);
    g.lineTo(-16, 10); g.lineTo(6, 12); g.closePath(); g.fill();
    g.strokeStyle = '#2f5f9e'; g.lineWidth = 2; g.stroke();
    // Canopy and stripe.
    g.fillStyle = '#2fd4c4';
    g.beginPath(); g.ellipse(10, -2, 7, 4.5, -0.2, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ffb84d';
    g.fillRect(-14, 3, 22, 3.5);
    g.restore();
  }

  // Storm-flare remnants along the lane that killed the ship: bright
  // streaks and a cooling glow, so the cause reads without a word of UI.
  function drawStormRemnants(g, state, tick) {
    if (!state.stormFrom) return;
    var a = W.worldById(state.stormFrom), b = W.worldById(state.at);
    var mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    var glow = g.createRadialGradient(mx, my, 4, mx, my, 120);
    glow.addColorStop(0, 'rgba(255,214,120,0.55)');
    glow.addColorStop(0.55, 'rgba(255,150,80,0.28)');
    glow.addColorStop(1, 'rgba(255,150,80,0)');
    g.fillStyle = glow;
    g.beginPath(); g.arc(mx, my, 120, 0, Math.PI * 2); g.fill();
    var rng = SA.rng.streamRng(state.seed, 'flare');
    g.lineCap = 'round';
    for (var i = 0; i < 7; i++) {
      var t = 0.18 + i * 0.11;
      var px = a.x + (b.x - a.x) * t + rng.range(-26, 26);
      var py = a.y + (b.y - a.y) * t + rng.range(-20, 20);
      var len = rng.range(26, 54);
      var ang = Math.atan2(b.y - a.y, b.x - a.x) + rng.range(-0.5, 0.5);
      g.strokeStyle = i % 2 ? 'rgba(255,170,80,0.85)' : 'rgba(255,220,140,0.9)';
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(px, py);
      g.lineTo(px + Math.cos(ang) * len, py + Math.sin(ang) * len);
      g.stroke();
    }
    SA.hud.haloText(g, 'SOLAR STORM', mx, my - 104, 28, '#a83d00');
  }

  // The lost Wayfarer: the same dart, listing, its hull split by a glowing
  // crack, bright shards drifting clear, inside a warning ring. Luminous
  // wreckage on a bright chart — never a dark overlay.
  function drawBreachShip(g, x, y, scale, tick, seed) {
    // Warning ring: twin orange-red circles with tick marks.
    g.strokeStyle = '#ff5a2a'; g.lineWidth = 5;
    g.beginPath(); g.arc(x, y, 60, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = 'rgba(255,150,60,0.75)'; g.lineWidth = 3;
    g.beginPath(); g.arc(x, y, 72, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = '#ff5a2a'; g.lineWidth = 5;
    for (var k = 0; k < 4; k++) {
      var ka = k * Math.PI / 2 + Math.PI / 4;
      g.beginPath();
      g.moveTo(x + Math.cos(ka) * 54, y + Math.sin(ka) * 54);
      g.lineTo(x + Math.cos(ka) * 66, y + Math.sin(ka) * 66);
      g.stroke();
    }
    // Drifting shards, seeded so every capture matches byte for byte.
    var rng = SA.rng.streamRng(seed, 'breach');
    for (var i = 0; i < 11; i++) {
      var ang = rng.range(0, Math.PI * 2);
      var dist = rng.range(34, 62);
      var drift = Math.sin(tick / 16 + i * 1.7) * 3;
      var sx = x + Math.cos(ang) * (dist + drift);
      var sy = y + Math.sin(ang) * (dist + drift);
      var s = rng.range(3, 7);
      g.save();
      g.translate(sx, sy);
      g.rotate(rng.range(0, Math.PI));
      g.fillStyle = i % 3 ? '#ffd98a' : '#ff9d5c';
      g.beginPath();
      g.moveTo(-s, s * 0.6); g.lineTo(0, -s); g.lineTo(s, s * 0.6);
      g.closePath(); g.fill();
      g.restore();
    }
    // The ship itself, listing to port, engines dark.
    g.save();
    g.translate(x, y);
    g.rotate(-0.42);
    g.scale(scale, scale);
    g.fillStyle = '#e07b4e';
    g.beginPath(); g.moveTo(-6, -4); g.lineTo(-20, -18); g.lineTo(-12, 0); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(-6, 6); g.lineTo(-20, 20); g.lineTo(-12, 2); g.closePath(); g.fill();
    var hull = g.createLinearGradient(0, -12, 0, 12);
    hull.addColorStop(0, '#fff4e0');
    hull.addColorStop(0.5, '#f2d8b8');
    hull.addColorStop(1, '#d9a06a');
    g.fillStyle = hull;
    g.beginPath();
    g.moveTo(26, 1); g.lineTo(6, -11); g.lineTo(-16, -8); g.lineTo(-20, 1);
    g.lineTo(-16, 10); g.lineTo(6, 12); g.closePath(); g.fill();
    g.strokeStyle = '#8a4d1d'; g.lineWidth = 2; g.stroke();
    g.fillStyle = '#9ad8cf';
    g.beginPath(); g.ellipse(10, -2, 7, 4.5, -0.2, 0, Math.PI * 2); g.fill();
    // The crack: a jagged glowing split across the hull, bright core,
    // orange halo, embers at the widest point.
    g.strokeStyle = 'rgba(255,140,50,0.55)'; g.lineWidth = 7; g.lineCap = 'round';
    g.beginPath();
    g.moveTo(14, -9); g.lineTo(6, -2); g.lineTo(10, 3); g.lineTo(2, 10);
    g.stroke();
    g.strokeStyle = '#fff3c4'; g.lineWidth = 3;
    g.beginPath();
    g.moveTo(14, -9); g.lineTo(6, -2); g.lineTo(10, 3); g.lineTo(2, 10);
    g.stroke();
    g.fillStyle = '#ffb84d';
    g.beginPath(); g.arc(8, 0, 3.4, 0, Math.PI * 2); g.fill();
    g.restore();
  }

  // The full map: lanes, worlds, the ship and its marker ring.
  function drawMap(g, state, tick) {
    g.drawImage(nebula(state.seed), 0, 0);
    // Lanes: faint everywhere, bright from the ship's world with cost labels.
    W.EDGES.forEach(function (e) {
      var a = W.worldById(e[0]), b = W.worldById(e[1]);
      var mine = e[0] === state.at || e[1] === state.at;
      var heartLane = (e[0] === 'heart' || e[1] === 'heart') && SA.resources.heartUnlocked(state);
      g.strokeStyle = heartLane ? 'rgba(255,205,80,0.95)' :
        mine ? 'rgba(255,255,255,0.9)' : 'rgba(255,255,255,0.30)';
      g.lineWidth = mine || heartLane ? 6 : 3;
      g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
      if (mine && !state.outcome) {
        var destId = e[0] === state.at ? e[1] : e[0];
        var dest = W.worldById(destId);
        // Label the outward lanes: the routes that push the chart further.
        if (dest.ring >= W.worldById(state.at).ring) {
          var cost = SA.resources.jumpCost(state, state.at, destId);
          var hereW = W.worldById(state.at);
          var frac = dest.id === 'sable' ? 0.66 : dest.id === 'gloam' ? 0.6 : 0.55;
          var lx = hereW.x + (dest.x - hereW.x) * frac;
          var ly = hereW.y + (dest.y - hereW.y) * frac - (dest.id === 'sable' ? 44 : dest.id === 'cinder' ? 30 : 24);
          costPill(g, cost + ' FUEL', lx, ly);
        }
      }
    });
    W.WORLDS.forEach(function (w) { drawPlanet(g, state, w, tick); });
    // Selection ring.
    var sel = W.worldById(state.selected);
    if (sel && state.selected !== state.at) {
      g.strokeStyle = '#ffb84d'; g.lineWidth = 4;
      g.beginPath(); g.arc(sel.x, sel.y, radiusOf(sel) + 10 + Math.sin(tick / 10) * 2, 0, Math.PI * 2); g.stroke();
    }
    // Ship and marker. The marker rides in a pale chip clear of the ship
    // and of world names; end screens skip the chip. A breached hull
    // turns the ring into a warning and the dart into wreckage.
    var here = W.worldById(state.at);
    var hr = radiusOf(here);
    var breached = state.outcome === 'hull';
    g.strokeStyle = breached ? '#ff5a2a' : '#ffffff'; g.lineWidth = 4;
    g.beginPath(); g.arc(here.x, here.y, hr * 1.3 + 16, 0, Math.PI * 2); g.stroke();
    var shipX = here.x > 1000 ? here.x - hr - 44 : here.x + hr + 40;
    var shipY = here.y - hr - 16;
    if (breached) {
      drawStormRemnants(g, state, tick);
      drawBreachShip(g, shipX + 34, shipY - 34, 2.3, tick, state.seed);
    } else {
      drawShip(g, shipX, shipY, 2.05, tick);
    }
    if (!state.outcome) {
      var chipX = shipX + (here.x > 1000 ? -300 : 110);
      var chipY = shipY + 16;
      chipX = Math.max(8, Math.min(1280 - 202, chipX));
      chipY = Math.max(140, Math.min(720 - 44, chipY));
      SA.hud.panel(g, chipX, chipY, 190, 34);
      SA.hud.plainText(g, 'YOU ARE HERE', chipX + 95, chipY + 18, 24, '#0b4d7a', 'center', 800);
    }
  }

  // A route cost on a pale pill, big enough to read at thumbnail size.
  function costPill(g, text, x, y) {
    g.font = '800 32px "Segoe UI", Arial, sans-serif';
    var w = g.measureText(text).width + 24;
    SA.hud.roundRect(g, x - w / 2, y - 20, w, 40, 20);
    g.fillStyle = 'rgba(240,250,255,0.94)';
    g.fill();
    g.strokeStyle = 'rgba(90,140,220,0.65)';
    g.lineWidth = 2;
    g.stroke();
    SA.hud.plainText(g, text, x, y + 1, 32, '#0b4d7a', 'center', 800);
  }

  function hitWorld(x, y) {
    var best = null, bestD = 1e9;
    W.WORLDS.forEach(function (w) {
      var d = Math.hypot(x - w.x, y - w.y);
      if (d < radiusOf(w) + 16 && d < bestD) { best = w.id; bestD = d; }
    });
    return best;
  }

  // The travel-event decision, drawn over the still-visible map: a pale
  // panel with two priced choices. The route is a decision, not a dice roll
  // the player merely watches.
  function drawJumpEvent(g, state) {
    var ev = state.pendingEvent;
    if (!ev) return;
    var x = 340, y = 196, w = 600, h = 316;
    SA.hud.panel(g, x, y, w, h);
    var dest = W.worldById(ev.dest);
    if (ev.type === 'storm') {
      SA.hud.plainText(g, 'SOLAR STORM', x + w / 2, y + 44, 42, '#8a3d00', 'center', 800);
      SA.hud.plainText(g, 'A flare front blocks the lane to ' + dest.name + '.', x + w / 2, y + 92, 27, '#16264d', 'center', 700);
      var dmg = Math.floor(12 * (state.upgrades.hullplate ? 0.5 : 1));
      SA.hud.button(g, 'ev-ride', x + 36, y + 140, 248, 96, 'RIDE IT OUT', { size: 28 });
      SA.hud.plainText(g, 'HULL -' + dmg, x + 160, y + 262, 28, '#c73e1d', 'center', 800);
      SA.hud.button(g, 'ev-burn', x + 316, y + 140, 248, 96, 'BURN AROUND', { size: 28, disabled: state.fuel < 8 });
      SA.hud.plainText(g, 'FUEL -8', x + 440, y + 262, 28, '#0b7ea8', 'center', 800);
    } else {
      SA.hud.plainText(g, 'ASTEROID LANE', x + w / 2, y + 44, 42, '#8a3d00', 'center', 800);
      SA.hud.plainText(g, 'Tumbling rocks crowd the lane to ' + dest.name + '.', x + w / 2, y + 92, 27, '#16264d', 'center', 700);
      var hit = Math.floor(10 * (state.upgrades.hullplate ? 0.5 : 1));
      SA.hud.button(g, 'ev-thread', x + 36, y + 140, 248, 96, 'THREAD IT', { size: 28 });
      SA.hud.plainText(g, 'HULL -' + hit + ' OR ALLOY +6', x + 160, y + 262, 26, '#c73e1d', 'center', 800);
      SA.hud.button(g, 'ev-round', x + 316, y + 140, 248, 96, 'LONG WAY ROUND', { size: 26, disabled: state.fuel < 6 });
      SA.hud.plainText(g, 'FUEL -6', x + 440, y + 262, 28, '#0b7ea8', 'center', 800);
    }
  }

  SA.starmap = {
    drawMap: drawMap,
    drawShip: drawShip,
    drawJumpEvent: drawJumpEvent,
    hitWorld: hitWorld,
    nebula: nebula,
    radiusOf: radiusOf
  };
})();
