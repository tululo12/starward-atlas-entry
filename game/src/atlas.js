// atlas.js — the progression screens: the atlas grid of sixteen worlds, the
// refit panel, the full discovery log, and the two end-of-run banners. The
// atlas is the score the player can see filling up.
var SA = SA || {};
(function () {
  'use strict';
  var W = SA.worlds;

  function miniPlanet(g, w, x, y, r, lit) {
    var grad = g.createRadialGradient(x - r * 0.4, y - r * 0.4, r * 0.2, x, y, r);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.4, w.color);
    grad.addColorStop(1, w.color2);
    g.fillStyle = grad;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    if (lit) {
      g.strokeStyle = '#ffb84d'; g.lineWidth = 3;
      g.beginPath(); g.arc(x, y, r + 5, 0, Math.PI * 2); g.stroke();
    }
  }

  // Sixteen world cards in ring order plus the Heart Star: mapped worlds
  // burn bright, beacon worlds wear gold, the rest wait muted but named.
  function drawAtlas(g, state) {
    g.drawImage(SA.starmap.nebula(state.seed), 0, 0);
    SA.hud.panel(g, 12, 10, 1256, 84);
    SA.hud.plainText(g, 'THE ATLAS — WORLDS MAPPED ' + SA.resources.mappedCount(state) + '/16',
      36, 52, 40, '#16264d', 'left', 800);
    SA.hud.plainText(g, 'FRAGMENTS ' + state.fragments + '/12 · BEACONS ' + state.beacons + '/5',
      1244, 52, 36, '#d98a00', 'right', 800);
    var worlds = W.chartableWorlds();
    var cols = 4, cw = 304, ch = 128, x0 = 28, y0 = 112;
    worlds.forEach(function (w, i) {
      var x = x0 + (i % cols) * cw, y = y0 + Math.floor(i / cols) * ch;
      var rec = state.worlds[w.id];
      SA.hud.panel(g, x, y, cw - 14, ch - 12);
      miniPlanet(g, w, x + 52, y + 58, 30, rec.beaconLit);
      SA.hud.plainText(g, w.name, x + 96, y + 36, 27, '#16264d', 'left', 800);
      var status = rec.beaconLit ? 'BEACON LIT' : rec.mapped ? 'MAPPED' : rec.scanned ? 'SCANNED' : 'UNMAPPED';
      SA.hud.plainText(g, status, x + 96, y + 68, 24, rec.beaconLit ? '#d98a00' : '#3d5a8a', 'left', 700);
      var marks = (w.fragment ? 'FRAGMENT ' : '') + (w.beacon ? 'BEACON' : '');
      if (marks) SA.hud.plainText(g, marks, x + 96, y + 96, 22, '#5b3fd4', 'left', 700);
    });
    var hy = y0 + 4 * ch + 6;
    SA.hud.panel(g, 28, hy, 1224, 62);
    var unlocked = SA.resources.heartUnlocked(state);
    SA.hud.plainText(g, unlocked ? 'HEART STAR — COURSE PLOTTED. JUMP FROM EMBERFALL OR AURORA PRIME.'
      : 'HEART STAR — LOCKED UNTIL 12 FRAGMENTS + 5 BEACONS',
      52, hy + 32, 28, unlocked ? '#7a4d00' : '#3d5a8a', 'left', 800);
    SA.hud.button(g, 'close', 1110, 652, 150, 54, 'CLOSE', { primary: true, size: 28 });
  }

  // The refit panel: seven upgrades, two currencies, real trade-offs. The
  // run cannot afford them all, which is the point.
  function drawUpgradePanel(g, state) {
    var x = 250, y = 108, w = 780, h = 540;
    SA.hud.panel(g, x, y, w, h);
    SA.hud.plainText(g, 'WAYFARER REFITS', x + 28, y + 40, 38, '#16264d', 'left', 800);
    SA.hud.plainText(g, 'ALLOY ' + state.alloy + ' · DATA ' + state.data, x + w - 28, y + 40, 30, '#0b4d7a', 'right', 800);
    SA.upgrades.DEFS.forEach(function (def, i) {
      var ry = y + 84 + i * 62;
      var owned = SA.upgrades.owned(state, def.id);
      var blocker = SA.upgrades.buyBlocker(state, def);
      SA.hud.plainText(g, def.label, x + 28, ry + 14, 28, owned ? '#2f8a4d' : '#16264d', 'left', 800);
      SA.hud.plainText(g, def.desc, x + 28, ry + 42, 23, '#3d5a8a', 'left', 700);
      var cost = [];
      if (def.data) cost.push(def.data + ' DATA');
      if (def.alloy) cost.push(def.alloy + ' ALLOY');
      SA.hud.plainText(g, owned ? 'INSTALLED ✓' : cost.join(' + '), x + 520, ry + 26, 26,
        owned ? '#2f8a4d' : '#7a4d00', 'left', 800);
      if (!owned) {
        SA.hud.button(g, 'buy-' + def.id, x + 640, ry, 112, 48, 'BUY',
          { size: 26, primary: !blocker, disabled: !!blocker });
      }
    });
    SA.hud.button(g, 'close', x + w - 178, y + h - 66, 150, 50, 'CLOSE', { size: 26 });
    SA.hud.plainText(g, 'Refits are fitted at any mapped world. ALLOY also repairs the hull and wakes beacons.',
      x + 28, y + h - 40, 22, '#3d5a8a', 'left', 700);
  }

  // The full discovery log, newest first.
  function drawLogScreen(g, state) {
    var x = 190, y = 108, w = 900, h = 540;
    SA.hud.panel(g, x, y, w, h);
    SA.hud.plainText(g, 'DISCOVERY LOG', x + 28, y + 40, 38, '#7a4d00', 'left', 800);
    SA.hud.plainText(g, state.log.length + ' ENTRIES', x + w - 28, y + 40, 28, '#3d5a8a', 'right', 800);
    var entries = SA.log.recent(state, 13);
    entries.forEach(function (e, i) {
      var ry = y + 92 + i * 34;
      SA.hud.plainText(g, 'T+' + e.t, x + 28, ry, 24, '#3d5a8a', 'left', 700);
      SA.hud.plainText(g, e.text, x + 100, ry, 25, '#16264d', 'left', 700);
    });
    if (!entries.length) {
      SA.hud.plainText(g, 'No discoveries yet. Land somewhere and look around.', x + 28, y + 92, 26, '#16264d', 'left', 700);
    }
    SA.hud.button(g, 'close', x + w - 178, y + h - 66, 150, 50, 'CLOSE', { primary: true, size: 26 });
  }

  function statsLine(state) {
    return 'WORLDS MAPPED ' + SA.resources.mappedCount(state) + '/16 · FRAGMENTS ' + state.fragments +
      '/12 · BEACONS ' + state.beacons + '/5 · FUEL ' + state.fuel + ' · HULL ' + state.hull +
      '% · MISSION TIME ' + state.missionTime;
  }

  // Victory: the completed chart under a slim banner, the Heart Star lit.
  function drawVictory(g, state, tick) {
    SA.starmap.drawMap(g, state, tick);
    SA.hud.drawEndBanner(g, 'ATLAS COMPLETE — THE REEF SINGS AGAIN', statsLine(state), '#7a4d00');
    SA.hud.button(g, 'chart-again', 16, 640, 300, 56, 'CHART AGAIN', { primary: true, size: 28 });
  }

  // Defeat keeps the same bright chart: the run ends, the Reef remains.
  // The banner stays a slim top band; the hull readout is set largest so
  // the cause of the ending survives thumbnail size.
  function drawDefeat(g, state, tick) {
    SA.starmap.drawMap(g, state, tick);
    var hullLost = state.outcome === 'hull';
    var title = hullLost ? 'HULL BREACH — WAYFARER LOST' : 'STRANDED — NO WAY HOME';
    SA.hud.panel(g, 12, 10, 1256, 126);
    SA.hud.fittedText(g, title, 640, 42, 56, 1220, '#a8321d');
    SA.hud.fittedText(g,
      'WORLDS MAPPED ' + SA.resources.mappedCount(state) + '/16 · FRAGMENTS ' +
      state.fragments + '/12 · BEACONS ' + state.beacons + '/5',
      640, 84, 36, 1220, '#16264d');
    // Second stats line, centred as one group: fuel and time at 32px,
    // the hull verdict at 42px.
    var segs = [
      { text: 'FUEL ' + state.fuel, size: 32, color: '#0b7ea8' },
      { text: ' · ', size: 32, color: '#3d5a8a' },
      { text: 'HULL ' + state.hull + '%', size: 42, color: '#c73e1d' },
      { text: ' · ', size: 32, color: '#3d5a8a' },
      { text: 'MISSION TIME ' + state.missionTime, size: 32, color: '#3d5a8a' }
    ];
    var totalW = 0;
    segs.forEach(function (s) {
      g.font = '800 ' + s.size + 'px "Segoe UI", Arial, sans-serif';
      s.w = g.measureText(s.text).width;
      totalW += s.w;
    });
    var sx = 640 - totalW / 2;
    segs.forEach(function (s) {
      SA.hud.plainText(g, s.text, sx, 116, s.size, s.color, 'left', 800);
      sx += s.w;
    });
    var advice = hullLost
      ? 'FUEL ' + state.fuel + ' remained — the hull, not the tank, ended this run. Repair before the storms add up.'
      : 'Harvest crystals before your last jump. A dry tank above a living field is only a problem.';
    SA.hud.panel(g, 200, 140, 800, 56);
    SA.hud.fittedText(g, advice, 600, 168, 26, 770, '#16264d');
    SA.hud.button(g, 'chart-again', 16, 640, 300, 56, 'CHART AGAIN', { primary: true, size: 28 });
  }

  SA.atlas = {
    drawAtlas: drawAtlas,
    drawUpgradePanel: drawUpgradePanel,
    drawLogScreen: drawLogScreen,
    drawVictory: drawVictory,
    drawDefeat: drawDefeat,
    statsLine: statsLine
  };
})();
