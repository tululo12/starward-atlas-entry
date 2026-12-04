// upgrades.js — the seven Wayfarer refits. DATA and ALLOY buy them at any
// mapped world; each one changes a number the player can feel: jump costs,
// tank size, scanner reach, storm damage, harvest yield, or a slow solar
// trickle that makes being stranded survivable.
var SA = SA || {};
(function () {
  'use strict';

  var DEFS = [
    { id: 'ion', label: 'ION DRIVE Mk II', data: 20, alloy: 8,
      desc: 'All jump costs -20%' },
    { id: 'tanks', label: 'DEEP TANKS', data: 0, alloy: 14,
      desc: 'FUEL capacity 100 to 130' },
    { id: 'scan1', label: 'LONG SCANNER', data: 12, alloy: 0,
      desc: 'Surface SCAN radius 3 to 5' },
    { id: 'scan2', label: 'LONG SCANNER II', data: 22, alloy: 0, requires: 'scan1',
      desc: 'Surface SCAN radius 5 to 7' },
    { id: 'hullplate', label: 'REINFORCED HULL', data: 0, alloy: 16,
      desc: 'Storm and asteroid damage -50%' },
    { id: 'sails', label: 'SOLAR SAILS', data: 18, alloy: 6,
      desc: '+2 FUEL after every jump' },
    { id: 'rig', label: 'SURVEY RIG', data: 16, alloy: 0,
      desc: 'Crystal +4 FUEL, wreck +3 ALLOY' }
  ];

  function defById(id) {
    for (var i = 0; i < DEFS.length; i++) if (DEFS[i].id === id) return DEFS[i];
    return null;
  }

  function owned(state, id) { return !!state.upgrades[id]; }

  // Why a refit cannot be bought right now, or '' when it can.
  function buyBlocker(state, def) {
    if (owned(state, def.id)) return 'INSTALLED';
    if (def.requires && !owned(state, def.requires)) return 'NEEDS ' + defById(def.requires).label;
    if (state.data < def.data) return 'NEEDS ' + def.data + ' DATA';
    if (state.alloy < def.alloy) return 'NEEDS ' + def.alloy + ' ALLOY';
    return '';
  }

  // Buy a refit: pay both currencies, apply the one effect that is a state
  // change (the deep tanks), and record it in the log.
  function buy(state, id) {
    var def = defById(id);
    if (!def) return 'UNKNOWN REFIT';
    var blocker = buyBlocker(state, def);
    if (blocker) return blocker;
    state.data -= def.data;
    state.alloy -= def.alloy;
    state.upgrades[id] = true;
    if (id === 'tanks') state.fuelMax = 130;
    SA.log.add(state, 'REFIT — ' + def.label + ' installed. ' + def.desc + '.');
    state.steps++;
    return '';
  }

  // Effect lookups the rest of the game reads instead of testing flags.
  function scanRadius(state) {
    if (state.upgrades.scan2) return 7;
    if (state.upgrades.scan1) return 5;
    return 3;
  }

  function crystalYield(state, ring) {
    var base = ring === 3 ? 22 : ring === 2 ? 18 : 14;
    return base + (state.upgrades.rig ? 4 : 0);
  }

  function wreckYield(state, rolled) {
    return rolled + (state.upgrades.rig ? 3 : 0);
  }

  function installedLabels(state) {
    return DEFS.filter(function (d) { return owned(state, d.id); })
      .map(function (d) { return d.label; });
  }

  SA.upgrades = {
    DEFS: DEFS,
    defById: defById,
    owned: owned,
    buyBlocker: buyBlocker,
    buy: buy,
    scanRadius: scanRadius,
    crystalYield: crystalYield,
    wreckYield: wreckYield,
    installedLabels: installedLabels
  };
})();
