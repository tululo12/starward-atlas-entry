// main.js — bootstrap and routing: reads the URL, builds the run (or a
// screenshot preset), routes keyboard and mouse to the right screen, and
// renders at a fixed logical tick so motion is smooth but state is exact.
var SA = SA || {};
(function () {
  'use strict';
  var R = SA.resources;

  var canvas = document.getElementById('game');
  var g = canvas.getContext('2d');

  var params = new URLSearchParams(window.location.search);
  var shotName = params.get('shot');
  var seed = parseInt(params.get('seed') || '', 10);
  if (!isFinite(seed)) seed = SA.rng.OFFICIAL_SEED;

  var state = null;
  var tick = 0;
  var messageTick = -999;

  if (shotName && SA.shots.buildShot(shotName)) {
    state = SA.shots.buildShot(shotName);
    tick = 42; // a fixed frame: screenshots never depend on wall time
  } else {
    state = R.newGame(seed);
    SA.log.add(state, SA.log.chartNote('home'));
  }

  function setMessage(text) {
    state.message = text || '';
    messageTick = tick;
  }

  function act(err) {
    setMessage(err || '');
  }

  // Cover-mode HUD: title and numbers share one slim band so the chart
  // itself keeps the frame.
  function drawCoverHud() {
    SA.hud.panel(g, 12, 10, 1256, 112);
    SA.hud.plainText(g, 'STARWARD ATLAS', 36, 54, 72, '#16264d', 'left', 800);
    SA.hud.plainText(g, 'Chart the Silent Reef', 38, 106, 26, '#0b4d7a', 'left', 700);
    function pair(label, value, x, y, color) {
      SA.hud.plainText(g, label, x, y, 24, '#3d5a8a', 'left', 800);
      g.font = '800 24px "Segoe UI", Arial, sans-serif';
      var lw = g.measureText(label + ' ').width;
      SA.hud.plainText(g, value, x + lw, y, 44, color, 'left', 800);
    }
    pair('FUEL', state.fuel + '', 715, 42, '#0b7ea8');
    pair('HULL', state.hull + '%', 850, 42, '#2f8a4d');
    pair('FRAGMENTS', state.fragments + '/12', 1025, 42, '#d98a00');
    pair('ALLOY', state.alloy + '', 720, 94, '#b35c00');
    pair('DATA', state.data + '', 880, 94, '#5b3fd4');
    pair('BEACONS', state.beacons + '/5', 1010, 94, '#d98a00');
    pair('MAPPED', R.mappedCount(state) + '/16', 360, 106, '#0b4d7a');
  }

  // One place where every button id becomes a game action.
  function onButton(id) {
    if (id === 'begin') { state.screen = 'map'; return; }
    if (id === 'chart-again') {
      state = R.newGame(seed);
      SA.log.add(state, SA.log.chartNote('home'));
      state.screen = 'map';
      return;
    }
    if (id === 'close') {
      state.screen = state.surface ? 'surface' : 'map';
      return;
    }
    if (id === 'jump') { act(R.doJump(state, state.selected)); return; }
    if (id === 'land' || id === 'land2') { act(R.land(state)); return; }
    if (id === 'farscan') { act(R.farScan(state, state.selected)); return; }
    if (id === 'repair') { act(R.repair(state, 99)); return; }
    if (id === 'upgrade') { state.screen = 'upgrade'; return; }
    if (id === 'atlas') { state.screen = 'atlas'; return; }
    if (id === 'log') { state.screen = 'log'; return; }
    if (id.indexOf('buy-') === 0) { act(SA.upgrades.buy(state, id.slice(4))); return; }
    if (id === 'ev-ride') { act(R.resolveEvent(state, 'ride')); return; }
    if (id === 'ev-burn') { act(R.resolveEvent(state, 'burn')); return; }
    if (id === 'ev-thread') { act(R.resolveEvent(state, 'thread')); return; }
    if (id === 'ev-round') { act(R.resolveEvent(state, 'round')); return; }
    if (id === 'scan') { act(SA.surface.scanSurface(state)); return; }
    if (id === 'recall') { act(SA.surface.recall(state)); return; }
    if (id === 'liftoff') {
      var visit = state.surface;
      if (visit && (visit.rover.x !== SA.surface.LANDER.x || visit.rover.y !== SA.surface.LANDER.y)) {
        setMessage('RETURN TO THE LANDER TO LIFT OFF');
        return;
      }
      act(R.liftOff(state));
    }
  }

  function canvasPoint(evt) {
    var rect = canvas.getBoundingClientRect();
    return {
      x: (evt.clientX - rect.left) * (1280 / rect.width),
      y: (evt.clientY - rect.top) * (720 / rect.height)
    };
  }

  canvas.addEventListener('click', function (evt) {
    var p = canvasPoint(evt);
    var id = SA.hud.hitButton(p.x, p.y);
    if (id) { onButton(id); return; }
    if (state.screen === 'map' && !state.pendingEvent) {
      var worldId = SA.starmap.hitWorld(p.x, p.y);
      if (worldId) { state.selected = worldId; setMessage(''); }
    } else if (state.screen === 'surface' && state.surface) {
      var tx = Math.floor((p.x - SA.surface.GX) / SA.surface.TW);
      var ty = Math.floor((p.y - SA.surface.GY) / SA.surface.TH);
      if (tx >= 0 && ty >= 0 && tx < SA.surface.GRID_W && ty < SA.surface.GRID_H) {
        var path = SA.surface.findPath(state.surface.surface, state.surface.rover, { x: tx, y: ty });
        if (path) state.surface.queue = path;
      }
    }
  });

  // Keyboard mirrors every mouse action: arrows choose, Enter confirms.
  document.addEventListener('keydown', function (evt) {
    var key = evt.key;
    if (state.screen === 'title') {
      if (key === 'Enter' || key === ' ') onButton('begin');
      return;
    }
    if (state.pendingEvent) {
      if (key === '1') onButton(state.pendingEvent.type === 'storm' ? 'ev-ride' : 'ev-thread');
      if (key === '2') onButton(state.pendingEvent.type === 'storm' ? 'ev-burn' : 'ev-round');
      return;
    }
    if (state.screen === 'map') {
      var order = SA.worlds.WORLDS.map(function (w) { return w.id; });
      var idx = order.indexOf(state.selected);
      if (key === 'ArrowRight' || key === 'ArrowDown') state.selected = order[(idx + 1) % order.length];
      else if (key === 'ArrowLeft' || key === 'ArrowUp') state.selected = order[(idx + order.length - 1) % order.length];
      else if (key === 'Enter') onButton(state.selected === state.at ? 'land' : 'jump');
      else if (key === 'l' || key === 'L') onButton('land');
      else if (key === 'r' || key === 'R') onButton('repair');
      else if (key === 'u' || key === 'U') onButton('upgrade');
      else if (key === 'a' || key === 'A') onButton('atlas');
      else if (key === 'g' || key === 'G') onButton('log');
      else if (key === 's' || key === 'S') onButton('farscan');
      return;
    }
    if (state.screen === 'surface') {
      var moves = {
        ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
        w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0],
        W: [0, -1], S: [0, 1], A: [-1, 0], D: [1, 0]
      };
      if (moves[key]) {
        state.surface.queue = [];
        act(SA.surface.moveRover(state, moves[key][0], moves[key][1]));
      } else if (key === ' ') { evt.preventDefault(); onButton('scan'); }
      else if (key === 'e' || key === 'E') onButton('liftoff');
      else if (key === 'c' || key === 'C') onButton('recall');
      else if (key === 'g' || key === 'G') state.surface.showLog = !state.surface.showLog;
      return;
    }
    if (key === 'Escape') onButton('close');
    if ((state.screen === 'victory' || state.screen === 'defeat') && key === 'Enter') onButton('chart-again');
  });

  // Per-tick upkeep: rover glide between tiles, click-to-drive queue,
  // floating numbers ageing out, stale messages clearing.
  function update() {
    if (state.message && tick - messageTick > 300) state.message = '';
    var visit = state.surface;
    if (visit) {
      visit.rover.px += (visit.rover.x - visit.rover.px) * 0.35;
      visit.rover.py += (visit.rover.y - visit.rover.py) * 0.35;
      if (Math.abs(visit.rover.x - visit.rover.px) < 0.02) visit.rover.px = visit.rover.x;
      if (Math.abs(visit.rover.y - visit.rover.py) < 0.02) visit.rover.py = visit.rover.y;
      if (visit.queue.length && tick % 7 === 0 &&
          visit.rover.px === visit.rover.x && visit.rover.py === visit.rover.y) {
        var step = visit.queue.shift();
        act(SA.surface.moveRover(state, step.x - visit.rover.x, step.y - visit.rover.y));
      }
      visit.floaters = visit.floaters.filter(function (f) { return ++f.age < 90; });
    }
  }

  function render() {
    SA.hud.beginFrame();
    if (state.screen === 'title') {
      SA.hud.drawTitle(g, state, tick);
      return;
    }
    if (state.screen === 'surface') {
      SA.surface.drawSurface(g, state, tick);
      SA.hud.drawTopHud(g, state, 'surface');
      SA.hud.drawWarnings(g, state);
      SA.hud.drawToast(g, state, tick);
      return;
    }
    if (state.screen === 'atlas') { SA.atlas.drawAtlas(g, state); return; }
    if (state.screen === 'victory') { SA.atlas.drawVictory(g, state, tick); return; }
    if (state.screen === 'defeat') { SA.atlas.drawDefeat(g, state, tick); return; }
    // Map, upgrade and log share the chart backdrop.
    SA.starmap.drawMap(g, state, tick);
    if (state.coverMode) drawCoverHud();
    else SA.hud.drawTopHud(g, state, 'map');
    if (state.screen === 'upgrade') { SA.atlas.drawUpgradePanel(g, state); return; }
    if (state.screen === 'log') { SA.atlas.drawLogScreen(g, state); return; }
    SA.hud.drawDestinationPanel(g, state);
    SA.hud.drawMapActions(g, state);
    SA.hud.drawWarnings(g, state);
    SA.hud.drawToast(g, state, tick);
    SA.starmap.drawJumpEvent(g, state);
  }

  function frame() {
    tick++;
    update();
    render();
    requestAnimationFrame(frame);
  }

  if (shotName) {
    // Screenshot presets render one fixed frame, again and again: the
    // picture a headless browser captures is always the same bytes.
    render();
    setInterval(render, 250);
  } else {
    requestAnimationFrame(frame);
  }
})();
