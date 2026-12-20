/*
 * world.js — course definition for Sky Courier: Aurora Run.
 * Owns the mission layout only: runways, rings, stars and obstacles.
 * No rendering and no physics live here, so the course can be retuned
 * without touching the flight model.
 */
(function () {
  'use strict';
  var SC = window.SkyCourier = window.SkyCourier || {};

  SC.W = 1280;            // logical canvas width  (CSS scales to fit)
  SC.H = 720;             // logical canvas height

  // Distances are metres along the course, lateral offsets are metres
  // from the centreline, altitudes are metres above the field.
  SC.COURSE = {
    takeoffRunway: { z0: -250, z1: 650, width: 36 },
    landingRunway: { z0: 4700, z1: 5450, width: 36, touchdownZ: 4880 },
    approachGateZ: 4100,          // phase flips to LANDING past here
    ringCount: 8
  };

  // Deterministic pseudo-random generator: the course, trees and fields
  // look identical on every load, which keeps screenshots reproducible.
  function seeded(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }
  SC.seeded = seeded;

  function createCourse() {
    var rand = seeded(20261221);
    var ringX = [-35, 28, 58, -18, -62, 12, 46, 0];
    var ringY = [72, 96, 62, 118, 82, 56, 92, 66];
    var rings = [];
    for (var i = 0; i < SC.COURSE.ringCount; i++) {
      rings.push({
        z: 1120 + i * 380, x: ringX[i], y: ringY[i], r: 27,
        hit: false, missed: false, index: i + 1
      });
    }

    var stars = [];
    for (var s = 0; s < 26; s++) {
      stars.push({
        z: 900 + s * 138,
        x: Math.sin(s * 1.35) * 70 + (rand() - 0.5) * 24,
        y: 58 + Math.sin(s * 0.9) * 34 + rand() * 18,
        taken: false, spin: rand() * Math.PI * 2
      });
    }

    // Obstacles sit off the ideal line: they punish sloppy flying
    // without blocking a clean run through the rings.
    var obstacles = [];
    var kinds = ['turbine', 'balloon', 'tower', 'turbine', 'balloon', 'tower'];
    for (var o = 0; o < 12; o++) {
      var kind = kinds[o % kinds.length];
      var side = o % 2 === 0 ? 1 : -1;
      obstacles.push({
        kind: kind,
        z: 1250 + o * 300 + rand() * 90,
        x: side * (kind === 'balloon' ? 52 + rand() * 30 : 95 + rand() * 55),
        y: kind === 'balloon' ? 88 + rand() * 30 : 0,
        height: kind === 'turbine' ? 62 : kind === 'tower' ? 48 : 0,
        phase: rand() * Math.PI * 2
      });
    }

    return { rings: rings, stars: stars, obstacles: obstacles };
  }

  SC.World = { createCourse: createCourse };
})();
