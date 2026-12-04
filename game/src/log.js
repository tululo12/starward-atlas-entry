// log.js — the discovery log: the cartographer's record of the run. Every
// find writes a named entry, and the big finds also raise a toast so the
// moment lands on screen. The log is the game's memory; the atlas counts it.
var SA = SA || {};
(function () {
  'use strict';

  // One charting note per world, written the first time the rover touches
  // it. Notes stay short enough to read at 32px in the surface log panel:
  // a gold world name, then the find in one breath.
  var CHART_NOTES = {
    home: 'HOME ANCHORAGE — Casts off. The Reef is silent.',
    verdance: 'VERDANCE — Crystal field charted. Green light everywhere.',
    kestrel: 'KESTREL — Empty wreck. Looted long ago.',
    mira: 'MIRA — Shallow seas over a sleeping beacon.',
    pell: 'PELL — Salt flats ring like glass under the wheels.',
    ondine: 'ONDINE — Singing ice. Crystals below.',
    halcyon: 'HALCYON — No storms. A calm harbour.',
    tern: 'TERN — Grey storm plains. The wind never quite stops.',
    lumen: 'LUMEN — Crystal spires. Sunlight thrown back.',
    sable: 'SABLE — Singing dunes. DATA +8.',
    vesper: 'VESPER — Twilight ruins under a violet sky.',
    cinder: 'CINDER — Ember fields still warm from some old fire.',
    threnos: 'THRENOS — Bone-white plains. Mapped anyway.',
    emberfall: 'EMBERFALL — Ash falls like orange snow.',
    aurora: 'AURORA PRIME — Sky-fire above the wreck fields.',
    lastlight: 'LAST LIGHT — Fifth beacon wakes. Course plotted.',
    gloam: 'GLOAM — Living light. The ground glows.'
  };

  // Beacon relighting entries, one per beacon world.
  var BEACON_NOTES = {
    mira: 'MIRA — Beacon relit. The Reef answers.',
    sable: 'SABLE — Dune beacon wakes. It hums.',
    vesper: 'VESPER — Beacon lit. Glyphs point heartward.',
    aurora: 'AURORA PRIME — Beacon fire. Brighter still.',
    lastlight: 'LAST LIGHT — Last beacon burns. Reef whole.'
  };

  // Find-specific entries. Fragments count up in the text so the log itself
  // shows the atlas filling.
  function fragmentNote(worldId, count) {
    var lines = {
      kestrel: 'KESTREL — Chart shard. FRAGMENT ',
      mira: 'MIRA — Tide glyphs. FRAGMENT ',
      pell: 'PELL — Star map. FRAGMENT ',
      ondine: 'ONDINE — Ice shard. FRAGMENT ',
      tern: 'TERN — Marker stone. FRAGMENT ',
      lumen: 'LUMEN — Spire glyphs. FRAGMENT ',
      sable: 'SABLE — Chart stone. FRAGMENT ',
      vesper: 'VESPER — Glyphs. FRAGMENT ',
      cinder: 'CINDER — Ember tablet. FRAGMENT ',
      threnos: 'THRENOS — Monument shard. FRAGMENT ',
      emberfall: 'EMBERFALL — Plate. FRAGMENT ',
      aurora: 'AURORA PRIME — Sky-fire shard. FRAGMENT '
    };
    return (lines[worldId] || 'RUINS — A chart shard recovered. FRAGMENT ') + count + '/12.';
  }

  function ruinsDataNote(worldId) {
    var lines = {
      verdance: 'VERDANCE — Survey stones. DATA +8.',
      halcyon: 'HALCYON — Harbour log. DATA +8.',
      gloam: 'GLOAM — Glow-script. DATA +8.',
      lastlight: 'LAST LIGHT — Keepers’ records. DATA +8.'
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
