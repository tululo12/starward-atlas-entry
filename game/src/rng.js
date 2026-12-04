// rng.js — seeded pseudo-random generator: the single source of randomness.
// Every random choice in STARWARD ATLAS (surface site placement, jump events,
// star fields, decoration) draws from a generator built here, so a run with the
// same seed always unfolds the same way and screenshots are reproducible.
var SA = SA || {};
(function () {
  'use strict';

  // mulberry32: small fast 32-bit generator with good spread for game use.
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Wrap a raw generator with the helpers the game logic asks for.
  function makeRng(seed) {
    var next = mulberry32(seed);
    return {
      next: next,
      // Integer in [lo, hi], both ends included.
      int: function (lo, hi) {
        return lo + Math.floor(next() * (hi - lo + 1));
      },
      // Float in [lo, hi).
      range: function (lo, hi) {
        return lo + next() * (hi - lo);
      },
      // True with probability p.
      chance: function (p) {
        return next() < p;
      },
      // One element of a non-empty array.
      pick: function (arr) {
        return arr[Math.floor(next() * arr.length)];
      }
    };
  }

  // In-place Fisher-Yates shuffle driven by the given generator.
  function shuffle(rng, arr) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(rng.next() * (i + 1));
      var tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
    }
    return arr;
  }

  // Stable string hash (FNV-1a) so a world id can seed its own surface layout.
  function hashString(text) {
    var h = 2166136261;
    for (var i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  // Derive an independent generator for one named stream of a run: the same
  // run seed plus the same stream name always yields the same sequence.
  function streamRng(runSeed, streamName) {
    return makeRng((runSeed ^ hashString(streamName)) >>> 0);
  }

  // The official run seed. Screenshot presets and the autopilot playtest all
  // use it, and a fresh game started from the title screen uses it too.
  var OFFICIAL_SEED = 20261204;

  SA.rng = {
    makeRng: makeRng,
    streamRng: streamRng,
    shuffle: shuffle,
    hashString: hashString,
    OFFICIAL_SEED: OFFICIAL_SEED
  };
})();
