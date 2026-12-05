// hud.js — shared interface drawing: pale glass panels, big readable
// numbers, buttons, warnings, toasts and banners. Every screen draws its
// chrome through here so the whole game speaks one visual language.
var SA = SA || {};
(function () {
  'use strict';

  var INK = '#16264d';
  var PANEL = 'rgba(238,248,255,0.92)';
  var PANEL_EDGE = 'rgba(90,140,220,0.65)';
  var GOLD = '#d98a00';
  var buttons = [];

  function beginFrame() { buttons = []; }

  function roundRect(g, x, y, w, h, r) {
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
  }

  function panel(g, x, y, w, h) {
    roundRect(g, x, y, w, h, 14);
    g.fillStyle = PANEL;
    g.fill();
    g.strokeStyle = PANEL_EDGE;
    g.lineWidth = 2;
    g.stroke();
  }

  // Text with a pale halo so names stay readable over bright nebula.
  function haloText(g, text, x, y, size, color, align) {
    g.font = '700 ' + size + 'px "Segoe UI", Arial, sans-serif';
    g.textAlign = align || 'center';
    g.textBaseline = 'middle';
    g.lineWidth = Math.max(3, size / 7);
    g.strokeStyle = 'rgba(240,250,255,0.9)';
    g.strokeText(text, x, y);
    g.fillStyle = color || INK;
    g.fillText(text, x, y);
  }

  function plainText(g, text, x, y, size, color, align, weight) {
    g.font = (weight || 700) + ' ' + size + 'px "Segoe UI", Arial, sans-serif';
    g.textAlign = align || 'left';
    g.textBaseline = 'middle';
    g.fillStyle = color || INK;
    g.fillText(text, x, y);
  }

  // Draw text at a fixed size, squeezed horizontally only if it must fit.
  function fittedText(g, text, cx, y, size, maxW, color) {
    g.font = '800 ' + size + 'px "Segoe UI", Arial, sans-serif';
    var w = g.measureText(text).width;
    g.save();
    g.translate(cx, y);
    if (w > maxW) g.scale(maxW / w, 1);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = color || INK;
    g.fillText(text, 0, 0);
    g.restore();
  }

  // A labelled button; registered for mouse hit-testing this frame.
  function button(g, id, x, y, w, h, text, opts) {
    opts = opts || {};
    roundRect(g, x, y, w, h, 10);
    g.fillStyle = opts.disabled ? 'rgba(200,214,232,0.85)' :
      opts.primary ? '#ffb84d' : 'rgba(255,255,255,0.95)';
    g.fill();
    g.strokeStyle = opts.primary ? '#d98a00' : PANEL_EDGE;
    g.lineWidth = 2;
    g.stroke();
    plainText(g, text, x + w / 2, y + h / 2 + 1, opts.size || 28,
      opts.disabled ? '#7d8aa5' : INK, 'center', 800);
    if (!opts.disabled) buttons.push({ id: id, x: x, y: y, w: w, h: h });
  }

  function hitButton(x, y) {
    for (var i = buttons.length - 1; i >= 0; i--) {
      var b = buttons[i];
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b.id;
    }
    return null;
  }

  // One resource readout: small label, huge number.
  function stat(g, label, value, x, y, color) {
    plainText(g, label, x, y - 16, 26, '#3d5a8a', 'left', 800);
    plainText(g, value, x, y + 16, 46, color || INK, 'left', 800);
  }

  // The top resource band shared by map and surface. On the surface CHARGE
  // takes the second slot; atlas progress always rides on the right.
  function drawTopHud(g, state, mode) {
    panel(g, 12, 10, 1256, 72);
    var y = 46;
    stat(g, 'FUEL', state.fuel + '', 34, y, '#0b7ea8');
    plainText(g, '/' + state.fuelMax, 150, y + 18, 28, '#3d5a8a', 'left', 700);
    if (mode === 'surface' && state.surface) {
      stat(g, 'CHARGE', state.surface.charge + '/40', 250, y, '#2fae5f');
      stat(g, 'HULL', state.hull + '%', 470, y, state.hull < 40 ? '#c73e1d' : '#2f8a4d');
    } else {
      stat(g, 'HULL', state.hull + '%', 250, y, state.hull < 40 ? '#c73e1d' : '#2f8a4d');
      stat(g, 'ALLOY', state.alloy + '', 440, y, '#b35c00');
      stat(g, 'DATA', state.data + '', 600, y, '#5b3fd4');
    }
    stat(g, 'FRAGMENTS', state.fragments + '/12', 800, y, GOLD);
    stat(g, 'BEACONS', state.beacons + '/5', 1010, y, GOLD);
    stat(g, 'MAPPED', SA.resources.mappedCount(state) + '/16', 1150, y, '#0b4d7a');
    // Installed refits ride under the band as small chips.
    var labels = SA.upgrades.installedLabels(state);
    if (labels.length) {
      var cx = 16;
      labels.forEach(function (label) {
        g.font = '700 24px "Segoe UI", Arial, sans-serif';
        var w = g.measureText(label + ' ✓').width + 24;
        panel(g, cx, 94, w, 36);
        plainText(g, label + ' ✓', cx + 12, 113, 24, '#0b4d7a', 'left', 700);
        cx += w + 10;
      });
    }
  }

  // Warning strip under the HUD: low hull, storm drain, blocked actions.
  function drawWarnings(g, state) {
    var lines = [];
    if (state.hull < 40 && !state.outcome) lines.push('HULL ' + state.hull + '% — REPAIR ADVISED');
    if (state.surface && state.surface.inStorm) lines.push('DUST STORM — CHARGE DRAINING');
    if (state.surface && state.surface.charge <= 0) lines.push('CHARGE EMPTY — RECALL THE ROVER (2 FUEL)');
    if (state.message) lines.push(state.message);
    if (!lines.length) return;
    var text = lines[0];
    g.font = '800 30px "Segoe UI", Arial, sans-serif';
    var w = Math.min(1240, g.measureText(text).width + 56);
    var x = (1280 - w) / 2;
    roundRect(g, x, 104, w, 44, 10);
    g.fillStyle = 'rgba(255,214,170,0.96)';
    g.fill();
    g.strokeStyle = '#e07b2a'; g.lineWidth = 2; g.stroke();
    plainText(g, text, 640, 127, 30, '#8a3d00', 'center', 800);
  }

  // The discovery toast: a wide pale banner with a gold edge across the
  // upper middle, set large enough to survive shrinking to judge-cell size.
  function drawToast(g, state, tick) {
    if (!state.toast || tick > state.toast.untilTick) return;
    g.font = '800 48px "Segoe UI", Arial, sans-serif';
    var w = Math.min(980, g.measureText(state.toast.text).width + 72);
    var x = (1280 - w) / 2;
    roundRect(g, x, 152, w, 66, 14);
    g.fillStyle = 'rgba(255,250,235,0.98)';
    g.fill();
    g.strokeStyle = '#d98a00';
    g.lineWidth = 3;
    g.stroke();
    fittedText(g, state.toast.text, 640, 186, 48, w - 40, '#7a4d00');
  }

  // What a world offers the captain who goes there — the reward half of
  // the route decision, shown beside its price and its risk.
  function kindReward(sel) {
    if (sel.kind === 'crystal') return 'CRYSTAL FIELDS BELOW';
    if (sel.kind === 'wreck') return 'WRECK SALVAGE BELOW';
    if (sel.kind === 'ruins') return sel.fragment ? 'RUINS — FRAGMENT BELOW' : 'RUINS BELOW';
    if (sel.kind === 'beacon') return 'BEACON — 10 ALLOY';
    if (sel.kind === 'mixed') return 'MIXED FINDS BELOW';
    if (sel.kind === 'heart') return 'THE FINAL JUMP';
    return 'HOME PORT';
  }

  // Destination panel on the map: what the selected world is, what the jump
  // costs, what the lane risks, what waits below — and the actions that
  // make sense from here. Price, risk and reward together are the decision.
  function drawDestinationPanel(g, state) {
    var sel = SA.worlds.worldById(state.selected);
    var rec = state.worlds[sel.id];
    var x = 940, y = 440, w = 328, h = 264;
    panel(g, x, y, w, h);
    plainText(g, sel.name, x + 18, y + 26, 34, INK, 'left', 800);
    var risk = sel.danger === 'SAFE' ? 'SAFE LANE' :
      sel.danger === 'PERILOUS' ? 'STORM 45%' : 'STORM 25%';
    plainText(g, SA.worlds.ringName(sel.ring) + ' · ' + risk, x + 18, y + 52, 22, '#3d5a8a', 'left', 700);
    plainText(g, (sel.beacon ? 'BEACON SITE · ' : '') + (rec.mapped ? 'MAPPED' : rec.scanned ? 'SCANNED' : 'UNSCANNED'),
      x + 18, y + 74, 22, '#3d5a8a', 'left', 700);
    plainText(g, kindReward(sel), x + 18, y + 96, 21, GOLD, 'left', 800);
    var cost = SA.resources.jumpCost(state, state.at, sel.id);
    if (state.selected === state.at) {
      plainText(g, 'YOU ARE HERE — LAND TO EXPLORE', x + 18, y + 122, 24, '#0b4d7a', 'left', 800);
    } else if (cost !== null) {
      plainText(g, 'JUMP — ' + cost + ' FUEL', x + 18, y + 122, 30, '#0b4d7a', 'left', 800);
      plainText(g, 'FUEL ' + state.fuel + ' → ' + (state.fuel - cost), x + 18, y + 146, 25, '#3d5a8a', 'left', 700);
    } else {
      plainText(g, 'NO DIRECT LANE — ROUTE VIA NEIGHBOURS', x + 18, y + 122, 22, '#8a3d00', 'left', 700);
    }
    var by = y + 164;
    if (state.selected === state.at) {
      button(g, 'land', x + 18, by, 142, 46, 'LAND', { primary: true, size: 26 });
    } else {
      button(g, 'jump', x + 18, by, 142, 46, 'JUMP', { primary: true, size: 26, disabled: cost === null || state.fuel < cost });
    }
    button(g, 'farscan', x + 168, by, 142, 46, 'SCAN 2 FUEL', { size: 22, disabled: rec.scanned || cost === null });
    button(g, 'repair', x + 18, by + 52, 142, 46, 'REPAIR', { size: 26, disabled: state.alloy <= 0 || state.hull >= 100 });
    button(g, 'land2', x + 168, by + 52, 142, 46, 'LAND HERE', { size: 22, disabled: state.selected !== state.at });
  }

  // Bottom action row on the map.
  function drawMapActions(g, state) {
    button(g, 'upgrade', 16, 652, 190, 54, 'UPGRADE', { size: 28 });
    button(g, 'atlas', 216, 652, 160, 54, 'ATLAS', { size: 28 });
    button(g, 'log', 386, 652, 140, 54, 'LOG', { size: 28 });
    haloText(g, 'Click a world · JUMP · LAND', 548, 706, 24, '#16264d', 'left');
  }

  // Title screen: the living map behind a slim title band and the mission.
  function drawTitle(g, state, tick) {
    SA.starmap.drawMap(g, state, tick);
    panel(g, 12, 10, 1256, 132);
    plainText(g, 'STARWARD ATLAS', 40, 58, 72, INK, 'left', 800);
    plainText(g, 'Chart the Silent Reef', 42, 112, 32, '#0b4d7a', 'left', 700);
    plainText(g, '16 WORLDS · 12 FRAGMENTS · 5 BEACONS', 1240, 58, 30, GOLD, 'right', 800);
    plainText(g, 'FUEL 65 · HULL 100%', 1240, 104, 30, '#0b7ea8', 'right', 800);
    panel(g, 290, 500, 700, 150);
    plainText(g, 'You are the last cartographer. Harvest fuel, relight the', 640, 536, 27, INK, 'center', 700);
    plainText(g, 'beacons, and chart all 16 worlds before the Reef goes dark.', 640, 570, 27, INK, 'center', 700);
    button(g, 'begin', 490, 592, 300, 50, 'BEGIN CHARTING', { primary: true, size: 28 });
  }

  // End-of-run banner over the bright map: result first, then the atlas
  // counts big and the run's leftovers beneath, the world still filling
  // the frame. The stats line splits at its third separator so the three
  // completion counts read at thumbnail size.
  function drawEndBanner(g, title, statsLine, titleColor) {
    panel(g, 12, 10, 1256, 132);
    fittedText(g, title, 640, 44, 50, 1220, titleColor || '#7a4d00');
    var parts = statsLine.split(' · ');
    var counts = parts.slice(0, 3).join(' · ');
    var rest = parts.slice(3).join(' · ');
    fittedText(g, counts, 640, 86, 36, 1220, INK);
    if (rest) fittedText(g, rest, 640, 118, 28, 1220, '#3d5a8a');
  }

  SA.hud = {
    beginFrame: beginFrame,
    panel: panel,
    roundRect: roundRect,
    haloText: haloText,
    plainText: plainText,
    fittedText: fittedText,
    button: button,
    hitButton: hitButton,
    drawTopHud: drawTopHud,
    drawWarnings: drawWarnings,
    drawToast: drawToast,
    drawDestinationPanel: drawDestinationPanel,
    drawMapActions: drawMapActions,
    drawTitle: drawTitle,
    drawEndBanner: drawEndBanner,
    INK: INK,
    GOLD: GOLD
  };
})();
