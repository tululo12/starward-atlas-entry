// worlds.js — the sixteen worlds of the Silent Reef, the Heart Star, and the
// route graph between them. Pure data plus small lookups; rendering lives in
// starmap.js and surface generation in surface.js.
var SA = SA || {};
(function () {
  'use strict';

  // Ring ids: 0 home anchorage, 1 inner, 2 middle, 3 outer, 4 heart star.
  // danger: 'SAFE' | 'STORMY' | 'PERILOUS'. beacon: a silent reef beacon sleeps
  // here. fragment: the ruins of this world hold an atlas fragment.
  // labelDx/labelDy nudge a world's name clear of its neighbours on the
  // chart; positions and offsets are presentation only — lane costs live
  // in EDGES and never depend on where a disc is drawn.
  var WORLDS = [
    { id: 'home', name: 'HOME ANCHORAGE', ring: 0, x: 640, y: 408, r: 17, label: 'left',
      color: '#ffd98a', color2: '#ff9d5c', danger: 'SAFE', beacon: false, fragment: false,
      kind: 'anchorage', ground: '#f2c879', ground2: '#e0a558', sky: '#ffe3a8' },
    // Inner ring — gentle worlds, crystal rich, no travel hazards.
    { id: 'verdance', name: 'VERDANCE', ring: 1, x: 500, y: 298, r: 26, label: 'above',
      color: '#3fd97e', color2: '#0f9d63', danger: 'SAFE', beacon: false, fragment: false,
      kind: 'crystal', ground: '#7fe6a4', ground2: '#4cc47a', sky: '#c8ffe0' },
    { id: 'kestrel', name: 'KESTREL', ring: 1, x: 702, y: 268, r: 24, label: 'above', labelDy: -6,
      color: '#ffb347', color2: '#e07b2a', danger: 'SAFE', beacon: false, fragment: true,
      kind: 'wreck', ground: '#f6c97b', ground2: '#e0a558', sky: '#ffe9bd' },
    { id: 'mira', name: 'MIRA', ring: 1, x: 802, y: 402, r: 27, labelDx: -44, labelDy: 10,
      color: '#2fd4c4', color2: '#1287a8', danger: 'SAFE', beacon: true, fragment: true,
      kind: 'beacon', ground: '#8fe8dd', ground2: '#4fb8c9', sky: '#d2fff6' },
    { id: 'pell', name: 'PELL', ring: 1, x: 690, y: 520, r: 23, label: 'above', labelDx: -16,
      color: '#ff9db1', color2: '#e05c7e', danger: 'SAFE', beacon: false, fragment: true,
      kind: 'ruins', ground: '#ffc2cf', ground2: '#f08ba3', sky: '#ffe6ec' },
    { id: 'ondine', name: 'ONDINE', ring: 1, x: 468, y: 500, r: 24, label: 'above',
      color: '#6fc3ff', color2: '#2f6fd0', danger: 'SAFE', beacon: false, fragment: true,
      kind: 'crystal', ground: '#bfe4ff', ground2: '#7fb8ea', sky: '#e6f6ff' },
    // Middle ring — solar storms begin; Halcyon is the calm harbour.
    { id: 'halcyon', name: 'HALCYON', ring: 2, x: 338, y: 300, r: 26,
      color: '#7ef0c1', color2: '#2fae7d', danger: 'SAFE', beacon: false, fragment: false,
      kind: 'mixed', ground: '#a9f2cd', ground2: '#63cf9c', sky: '#dcfff0' },
    { id: 'tern', name: 'TERN', ring: 2, x: 862, y: 248, r: 25, label: 'left',
      color: '#cfd8e6', color2: '#7d8aa5', danger: 'STORMY', beacon: false, fragment: true,
      kind: 'wreck', ground: '#d7dee9', ground2: '#a7b4c8', sky: '#eef3fb' },
    { id: 'lumen', name: 'LUMEN', ring: 2, x: 962, y: 432, r: 26, label: 'left',
      color: '#ffe066', color2: '#e8a91c', danger: 'STORMY', beacon: false, fragment: true,
      kind: 'crystal', ground: '#ffe98f', ground2: '#eec95c', sky: '#fff6cf' },
    { id: 'sable', name: 'SABLE', ring: 2, x: 822, y: 588, r: 27, label: 'above', labelDx: 30,
      color: '#b388ff', color2: '#6a3fd4', danger: 'STORMY', beacon: true, fragment: true,
      kind: 'beacon', ground: '#cdb0ff', ground2: '#9a76e8', sky: '#efe4ff' },
    { id: 'vesper', name: 'VESPER', ring: 2, x: 566, y: 646, r: 27, label: 'left', labelDy: -6,
      color: '#8f7bff', color2: '#4b3bb8', danger: 'STORMY', beacon: true, fragment: true,
      kind: 'beacon', ground: '#bdaaff', ground2: '#8c74e8', sky: '#ffd9ec' },
    { id: 'cinder', name: 'CINDER', ring: 2, x: 338, y: 540, r: 25, label: 'above',
      color: '#ff7a59', color2: '#c73e1d', danger: 'STORMY', beacon: false, fragment: true,
      kind: 'ruins', ground: '#ffb08a', ground2: '#e07a4e', sky: '#ffe3cf' }
  ];

  // Outer ring — rich and perilous. Gloam glows with its own living light.
  WORLDS.push(
    { id: 'threnos', name: 'THRENOS', ring: 3, x: 158, y: 238, r: 26,
      color: '#f4ead2', color2: '#b8a67e', danger: 'PERILOUS', beacon: false, fragment: true,
      kind: 'ruins', ground: '#f7efdb', ground2: '#ddd0ac', sky: '#fffbe9' },
    { id: 'emberfall', name: 'EMBERFALL', ring: 3, x: 1064, y: 224, r: 25, label: 'left',
      color: '#ffa53c', color2: '#d45d12', danger: 'PERILOUS', beacon: false, fragment: true,
      kind: 'wreck', ground: '#ffc27d', ground2: '#e88f45', sky: '#ffe8c9' },
    { id: 'aurora', name: 'AURORA PRIME', ring: 3, x: 1122, y: 432, r: 29, label: 'above', labelDx: -100,
      color: '#5cf2a0', color2: '#7a5cff', danger: 'PERILOUS', beacon: true, fragment: true,
      kind: 'beacon', ground: '#a5f7c9', ground2: '#6fd8a4', sky: '#e2ffe9' },
    { id: 'lastlight', name: 'LAST LIGHT', ring: 3, x: 824, y: 672, r: 27, label: 'left', labelDy: 2,
      color: '#ffd94d', color2: '#e08a1e', danger: 'PERILOUS', beacon: true, fragment: false,
      kind: 'beacon', ground: '#ffe98f', ground2: '#eec95c', sky: '#fff6cf' },
    { id: 'gloam', name: 'GLOAM', ring: 3, x: 300, y: 600, r: 26, label: 'left',
      color: '#4de8d8', color2: '#1d7a9e', danger: 'PERILOUS', beacon: false, fragment: false,
      kind: 'mixed', ground: '#8ff2e2', ground2: '#4fc4b8', sky: '#d9fff8' },
    // The destination: locked until every fragment is charted and every
    // beacon burns. Shown from the start so the goal is never hidden.
    { id: 'heart', name: 'HEART STAR', ring: 4, x: 1162, y: 298, r: 30,
      color: '#ffe9a3', color2: '#ffb347', danger: 'SAFE', beacon: false, fragment: false,
      kind: 'heart', ground: '#ffe9a3', ground2: '#ffb347', sky: '#fff3cf' }
  );

  // Route graph: [worldA, worldB, fuelCost]. Travel follows these lanes only,
  // so route choice — not reflexes — is the decision the map asks for.
  var EDGES = [
    ['home', 'verdance', 6], ['home', 'kestrel', 7], ['home', 'mira', 8],
    ['home', 'pell', 7], ['home', 'ondine', 6],
    ['verdance', 'kestrel', 8], ['kestrel', 'mira', 7], ['mira', 'pell', 8],
    ['pell', 'ondine', 7], ['ondine', 'verdance', 9],
    ['verdance', 'halcyon', 12], ['kestrel', 'tern', 13], ['mira', 'lumen', 12],
    ['pell', 'sable', 13], ['ondine', 'cinder', 12], ['pell', 'vesper', 15],
    ['halcyon', 'tern', 18], ['tern', 'lumen', 15], ['lumen', 'sable', 16],
    ['sable', 'vesper', 16], ['vesper', 'cinder', 14], ['cinder', 'halcyon', 15],
    ['halcyon', 'threnos', 21], ['tern', 'emberfall', 22], ['lumen', 'aurora', 24],
    ['sable', 'lastlight', 24], ['vesper', 'gloam', 22], ['cinder', 'gloam', 23],
    ['threnos', 'emberfall', 28], ['emberfall', 'aurora', 24],
    ['aurora', 'lastlight', 26], ['lastlight', 'gloam', 28], ['gloam', 'threnos', 26],
    ['emberfall', 'heart', 25], ['aurora', 'heart', 25], ['lastlight', 'heart', 25]
  ];

  var BY_ID = {};
  WORLDS.forEach(function (w) { BY_ID[w.id] = w; });

  function worldById(id) { return BY_ID[id]; }

  // Neighbours of a world with their base (undiscounted) lane costs.
  function neighbours(id) {
    var out = [];
    EDGES.forEach(function (e) {
      if (e[0] === id) out.push({ id: e[1], cost: e[2] });
      else if (e[1] === id) out.push({ id: e[0], cost: e[2] });
    });
    return out;
  }

  // Base cost of one lane, or null when no lane joins the two worlds.
  function laneCost(a, b) {
    for (var i = 0; i < EDGES.length; i++) {
      var e = EDGES[i];
      if ((e[0] === a && e[1] === b) || (e[0] === b && e[1] === a)) return e[2];
    }
    return null;
  }

  function ringName(ring) {
    return ['HOME', 'INNER RING', 'MIDDLE RING', 'OUTER RING', 'HEART STAR'][ring] || '';
  }

  // Worlds that count toward the atlas: the sixteen chartable worlds.
  function chartableWorlds() {
    return WORLDS.filter(function (w) { return w.ring >= 1 && w.ring <= 3; });
  }

  SA.worlds = {
    WORLDS: WORLDS,
    EDGES: EDGES,
    worldById: worldById,
    neighbours: neighbours,
    laneCost: laneCost,
    ringName: ringName,
    chartableWorlds: chartableWorlds
  };
})();
