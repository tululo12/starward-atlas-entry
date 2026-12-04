// log.js — the discovery log: the cartographer's record of the run. Every
// find writes a named entry, and the big finds also raise a toast so the
// moment lands on screen. The log is the game's memory; the atlas counts it.
var SA = SA || {};
(function () {
  'use strict';

  // One charting note per world, written the first time the rover touches it.
  var CHART_NOTES = {
    home: 'HOME ANCHORAGE — Wayfarer casts off. The Reef is silent.',
    verdance: 'VERDANCE — Crystal field charted. Green light everywhere.',
    kestrel: 'KESTREL — Empty wreck, long looted. Someone was here first.',
    mira: 'MIRA — Shallow seas over a sleeping beacon.',
    pell: 'PELL — Salt flats ring like glass under the wheels.',
    ondine: 'ONDINE — Thin ice sings at dawn. Crystals below.',
    halcyon: 'HALCYON — No storms here. A harbour worth remembering.',
    tern: 'TERN — Grey storm plains. The wind never quite stops.',
    lumen: 'LUMEN — Crystal spires catch the sun and throw it back.',
    sable: 'SABLE — Singing dunes recorded. DATA +8.',
    vesper: 'VESPER — Twilight ruins under a violet sky.',
    cinder: 'CINDER — Ember fields still warm from some old fire.',
    threnos: 'THRENOS — Bone-white plains. No wind. No sound. Mapped anyway.',
    emberfall: 'EMBERFALL — Ash falls like slow orange snow.',
    aurora: 'AURORA PRIME — Sky-fire above the wreck fields.',
    lastlight: 'LAST LIGHT — The fifth beacon wakes. Heart Star course plotted.',
    gloam: 'GLOAM — Living light in the dark. The ground itself glows.'
  };

  // Beacon relighting entries, one per beacon world.
  var BEACON_NOTES = {
    mira: 'MIRA — Beacon relit. The Reef answers.',
    sable: 'SABLE — The dune beacon wakes and hums in tune.',
    vesper: 'VESPER — Twilight beacon lit. The glyphs point heartward.',
    aurora: 'AURORA PRIME — Beacon fire joins the aurora. Brighter still.',
    lastlight: 'LAST LIGHT — The last beacon burns. The Reef is whole.'
  };

  // Find-specific entries. Fragments count up in the text so the log itself
  // shows the atlas filling.
  function fragmentNote(worldId, count) {
    var lines = {
      kestrel: 'KESTREL — A chart shard in the old wreck. FRAGMENT ',
      mira: 'MIRA — Tide-worn glyphs under the shallows. FRAGMENT ',
      pell: 'PELL — Salt-carved star map. FRAGMENT ',
      ondine: 'ONDINE — A shard frozen in singing ice. FRAGMENT ',
      tern: 'TERN — Storm-scoured marker stone. FRAGMENT ',
      lumen: 'LUMEN — Light bends through the spire glyphs. FRAGMENT ',
      sable: 'SABLE — Dune-buried chart stone. FRAGMENT ',
      vesper: 'VESPER — Ruin glyphs match. FRAGMENT ',
      cinder: 'CINDER — Ember-glass tablet, still legible. FRAGMENT ',
      threnos: 'THRENOS — A silent monument holds one shard. FRAGMENT ',
      emberfall: 'EMBERFALL — Ash-caked chart plate. FRAGMENT ',
      aurora: 'AURORA PRIME — The sky-fire marks the last shard. FRAGMENT '
    };
    return (lines[worldId] || 'RUINS — A chart shard recovered. FRAGMENT ') + count + '/12.';
  }

  function ruinsDataNote(worldId) {
    var lines = {
      verdance: 'VERDANCE — Moss-grown survey stones. DATA +8.',
      halcyon: 'HALCYON — A calm harbour log, centuries old. DATA +8.',
      gloam: 'GLOAM — Glow-script on living stone. DATA +8.',
      lastlight: 'LAST LIGHT — Keepers\u2019 records by the beacon. DATA +8.'
    };
    return lines[worldId] || 'RUINS — Survey records recovered. DATA +8.';
  }

  // Append one entry, stamped with mission time.
  function add(state, text) {
    state.log.push({ t: state.missionTime, text: text });
  }

  // Raise the big on-screen discovery banner for a few seconds of ticks.
  function toast(state, text) {
    state.toast = { text: text, untilTick: state.steps + 240 };
  }

  function recent(state, n) {
    return state.log.slice(-n).reverse();
  }

  function chartNote(worldId) {
    return CHART_NOTES[worldId] || 'A new world charted.';
  }

  function beaconNote(worldId) {
    return BEACON_NOTES[worldId] || 'A beacon wakes.';
  }

  SA.log = {
    add: add,
    toast: toast,
    recent: recent,
    chartNote: chartNote,
    beaconNote: beaconNote,
    fragmentNote: fragmentNote,
    ruinsDataNote: ruinsDataNote
  };
})();
