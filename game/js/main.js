/*
 * main.js — game state, flight model, input and the main loop.
 * Rendering lives in terrain.js / plane.js / hud.js, sound in
 * audio.js and the course layout in world.js. This file only
 * decides how the plane flies and how the mission progresses:
 * TAKEOFF → FLIGHT (rings + stars) → LANDING → ROLLOUT → DONE.
 */
(function () {
  'use strict';
  var SC = window.SkyCourier;
  var W = SC.W, H = SC.H;

  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d');
  canvas.width = W;
  canvas.height = H;

  var ROTATE_SPEED = 30;      // m/s — nose can lift past this
  var G = null;

  function freshState() {
    return {
      state: 'menu',           // menu | playing | paused | results
      phase: 'TAKEOFF',        // TAKEOFF | FLIGHT | LANDING | ROLLOUT
      time: 0, missionTime: 0,
      // Flight model state.
      z: 0, lat: 0, alt: 0, speed: 0, vy: 0,
      throttle: 0, pitch: 0, bank: 0, bankInput: 0,
      gear: 1, gearTarget: 1, flaps: 0,
      airborne: false, stall: false, swayX: 0, swayY: 0,
      // Camera (filled each frame).
      camX: 0, camY: 14, camZ: -58, horizon: H * 0.44,
      // Mission state.
      course: SC.World.createCourse(),
      nextRing: null, objective: null,
      tookOff: false, landed: false, crashed: false,
      ringsHit: 0, starsTaken: 0, score: 0,
      landingScore: 0, timeBonus: 0, grade: '', resultNote: '',
      banner: null, particles: [],
      touchMode: false, shotMode: false,
      best: loadBest()
    };
  }

  function loadBest() {
    try { return parseInt(localStorage.getItem('sky-courier-best') || '0', 10) || 0; }
    catch (e) { return 0; }
  }
  function saveBest(v) {
    try { localStorage.setItem('sky-courier-best', String(v)); } catch (e) { /* offline file */ }
  }

  function banner(title, sub, seconds) {
    G.banner = { title: title, sub: sub || '', until: G.time + (seconds || 3.2) };
  }

  function startFlight() {
    var best = G.best;
    G = freshState();
    G.best = best;
    G.state = 'playing';
    updateObjective();
    banner('CLEARED FOR TAKEOFF', 'Throttle up with Shift — rotate at 60 kt', 4);
    SC.Audio.unlock();
    SC.Audio.click();
  }

  function updateObjective() {
    G.nextRing = null;
    for (var i = 0; i < G.course.rings.length; i++) {
      var r = G.course.rings[i];
      if (!r.hit && !r.missed) { G.nextRing = r; break; }
    }
    if (G.phase === 'TAKEOFF') {
      G.objective = { x: 0, y: 40, z: 900, label: 'CLIMB OUT' };
    } else if (G.nextRing && G.phase === 'FLIGHT') {
      G.objective = { x: G.nextRing.x, y: G.nextRing.y, z: G.nextRing.z, label: 'RING ' + G.nextRing.index };
    } else {
      var rw = SC.COURSE.landingRunway;
      G.objective = { x: 0, y: 0, z: rw.touchdownZ, label: 'RUNWAY 27' };
    }
  }

  /* ---------------- input ---------------- */
  var keys = {};
  var pointer = { down: false, x: 0, y: 0, startX: 0, startY: 0 };
  var touchFlags = {};

  function input(name) {
    if (touchFlags[name]) return true;
    switch (name) {
      case 'up': return keys.ArrowUp || keys.KeyW;
      case 'down': return keys.ArrowDown || keys.KeyS;
      case 'left': return keys.ArrowLeft || keys.KeyA;
      case 'right': return keys.ArrowRight || keys.KeyD;
      case 'thrUp': return keys.ShiftLeft || keys.ShiftRight || keys.Equal;
      case 'thrDown': return keys.ControlLeft || keys.ControlRight || keys.Minus;
      case 'brake': return keys.Space;
      default: return false;
    }
  }

  window.addEventListener('keydown', function (e) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].indexOf(e.code) >= 0) {
      e.preventDefault();
    }
    if (e.repeat) { keys[e.code] = true; return; }
    keys[e.code] = true;
    SC.Audio.unlock();
    if (e.code === 'Enter') {
      if (G.state === 'menu' || G.state === 'results') startFlight();
    } else if (e.code === 'KeyP' || e.code === 'Escape') {
      if (G.state === 'playing') { G.state = 'paused'; SC.Audio.quiet(); }
      else if (G.state === 'paused') G.state = 'playing';
    } else if (e.code === 'KeyM') {
      SC.Audio.toggleMute();
    } else if (e.code === 'KeyR') {
      if (G.state !== 'menu') startFlight();
    } else if (e.code === 'KeyG' && G.state === 'playing' && G.airborne) {
      G.gearTarget = G.gearTarget > 0.5 ? 0 : 1;
      SC.Audio.gear();
      banner(G.gearTarget ? 'GEAR DOWN' : 'GEAR UP', '', 1.4);
    } else if (e.code === 'KeyF' && G.state === 'playing') {
      G.flaps = (G.flaps + 1) % 3;
      SC.Audio.click();
      banner('FLAPS ' + (G.flaps === 0 ? 'UP' : G.flaps === 1 ? 'TAKEOFF' : 'FULL'), '', 1.4);
    }
  });
  window.addEventListener('keyup', function (e) { keys[e.code] = false; });

  function canvasPoint(e) {
    var rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) * W / rect.width,
      y: (e.clientY - rect.top) * H / rect.height
    };
  }

  function hitButton(id, p) {
    var b = SC.HUDButtons[id];
    return b && p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;
  }

  canvas.addEventListener('pointerdown', function (e) {
    SC.Audio.unlock();
    var p = canvasPoint(e);
    if (e.pointerType === 'touch') G.touchMode = true;
    if (G.state === 'menu' && hitButton('start', p)) { startFlight(); return; }
    if (G.state === 'results' && hitButton('again', p)) { startFlight(); return; }
    if (G.state === 'paused') {
      if (hitButton('resume', p)) G.state = 'playing';
      else if (hitButton('restart', p)) startFlight();
      return;
    }
    if (G.touchMode && SC.HUDButtons.touch) {
      for (var name in SC.HUDButtons.touch) {
        var b = SC.HUDButtons.touch[name];
        if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) {
          touchFlags[name] = true;
          return;
        }
      }
    }
    pointer.down = true;
    pointer.startX = pointer.x = p.x;
    pointer.startY = pointer.y = p.y;
  });
  canvas.addEventListener('pointermove', function (e) {
    if (!pointer.down) return;
    var p = canvasPoint(e);
    pointer.x = p.x; pointer.y = p.y;
  });
  function endPointer() {
    pointer.down = false;
    touchFlags = {};
  }
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);
  canvas.addEventListener('wheel', function (e) {
    e.preventDefault();
    if (G.state === 'playing') {
      G.throttle = clamp(G.throttle - Math.sign(e.deltaY) * 0.07, 0, 1);
    }
  }, { passive: false });

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }

  /* ---------------- flight model ---------------- */
  function update(dt) {
    G.time += dt;
    if (G.state !== 'playing') {
      // Menu/results: gentle idle scene behind the panel.
      G.camZ = G.z - 58;
      G.camY = G.alt + 15;
      G.camX = G.lat * 0.72;
      G.horizon = H * 0.44 + G.pitch * 240;
      SC.Plane.spawnParticles(G, dt);
      return;
    }
    G.missionTime += dt;

    // Throttle discipline: it spools, it is not a switch.
    if (input('thrUp')) G.throttle = clamp(G.throttle + dt * 0.55, 0, 1);
    if (input('thrDown')) G.throttle = clamp(G.throttle - dt * 0.7, 0, 1);

    // Pitch and bank targets from keys, mouse drag or touch pads.
    var pitchTarget = 0, bankTarget = 0;
    if (input('up')) pitchTarget += 0.30;
    if (input('down')) pitchTarget -= 0.30;
    if (input('left')) bankTarget -= 0.78;
    if (input('right')) bankTarget += 0.78;
    if (pointer.down) {
      bankTarget += clamp((pointer.x - pointer.startX) / 260, -1, 1) * 0.85;
      pitchTarget += clamp((pointer.startY - pointer.y) / 220, -1, 1) * 0.34;
    }
    pitchTarget = clamp(pitchTarget, -0.36, 0.36);
    bankTarget = clamp(bankTarget, -0.95, 0.95);

    if (!G.airborne) {
      // On the runway the nose stays down until rotate speed.
      pitchTarget = (G.speed > ROTATE_SPEED && pitchTarget > 0) ? pitchTarget : 0;
      bankTarget *= 0.25;
    }
    G.pitch = lerp(G.pitch, pitchTarget, Math.min(1, dt * 2.6));
    G.bank = lerp(G.bank, bankTarget, Math.min(1, dt * 3.1));
    G.bankInput = bankTarget;

    // Gear transit takes a couple of seconds.
    G.gear = clamp(G.gear + Math.sign(G.gearTarget - G.gear) * dt * 0.55, 0, 1);

    // Longitudinal forces: thrust, drag, gravity along the flight
    // path, gear/flap drag, rolling resistance and wheel brakes.
    var accel = G.throttle * 15.5
      - 0.0034 * G.speed * G.speed
      - Math.sin(G.pitch) * 5.4
      - G.gear * 0.7 - G.flaps * 0.65;
    if (!G.airborne) {
      accel -= 0.9;
      if (input('brake')) accel -= 13;
      if (G.throttle < 0.05 && G.speed < 2) accel = Math.min(accel, 0);
    }
    G.speed = clamp(G.speed + accel * dt, 0, 92);

    // Vertical: climb follows pitch and speed; below stall speed
    // the wing stops holding the plane up.
    var stallSpeed = 27 - G.flaps * 3.5;
    G.stall = G.airborne && G.speed < stallSpeed;
    if (G.airborne) {
      G.vy = Math.sin(G.pitch) * G.speed * 0.88;
      if (G.stall) G.vy -= (stallSpeed - G.speed) * 0.6;
      G.alt += G.vy * dt;
    } else {
      G.vy = 0;
      if (G.speed > ROTATE_SPEED && G.pitch > 0.10) {
        G.airborne = true;
        G.alt = Math.max(G.alt, 0.4);
        if (!G.tookOff) {
          G.tookOff = true;
          G.score += 500;
          G.phase = 'FLIGHT';
          banner('AIRBORNE', 'Gear up with G — first ring ahead', 3.4);
          updateObjective();
        }
      }
    }

    var prevZ = G.z;
    G.z += G.speed * Math.cos(G.pitch) * dt;
    G.lat = clamp(G.lat + Math.sin(G.bank) * G.speed * 0.42 * dt, -240, 240);

    // Light turbulence so the plane feels alive in the air.
    G.swayX = G.airborne ? Math.sin(G.time * 1.7) * 2.2 : 0;
    G.swayY = G.airborne ? Math.sin(G.time * 2.3 + 1) * 2.6 : 0;

    if (G.phase === 'FLIGHT' && G.z > SC.COURSE.approachGateZ) {
      G.phase = 'LANDING';
      banner('FINAL APPROACH', 'Gear down (G), flaps full (F), aim for the white bars', 4.2);
      updateObjective();
    }

    checkRingsAndStars(prevZ);
    checkObstacles();
    if (G.airborne && G.alt <= 0) touchdown();
    if (!G.airborne && G.phase === 'ROLLOUT' && G.speed < 2.5) finishLanding();
    if (G.airborne && G.z > SC.COURSE.landingRunway.z1 + 60) goAround();

    // Camera trails behind and above, looking slightly into the turn.
    G.camZ = G.z - 58;
    G.camY = G.alt + 15 + Math.abs(G.bank) * 4;
    G.camX = G.lat * 0.72;
    G.horizon = H * 0.44 + G.pitch * 240;

    SC.Plane.spawnParticles(G, dt);
    SC.Audio.update(G.throttle, G.speed, G.airborne);
    if (G.stall && Math.floor(G.time * 2.4) !== Math.floor((G.time - dt) * 2.4)) {
      SC.Audio.warning();
    }
  }

  function checkRingsAndStars(prevZ) {
    var i, ring, star;
    for (i = 0; i < G.course.rings.length; i++) {
      ring = G.course.rings[i];
      if (ring.hit || ring.missed) continue;
      if (prevZ < ring.z && G.z >= ring.z) {
        var dx = G.lat - ring.x, dy = G.alt - ring.y;
        if (Math.sqrt(dx * dx + dy * dy) <= ring.r) {
          ring.hit = true;
          G.ringsHit++;
          G.score += 1000;
          banner('RING ' + ring.index + ' — CLEAN THROUGH', '+1000', 1.8);
          SC.Audio.ring();
          var pos = SC.Plane.screenPos(G);
          SC.Plane.burst(G, pos.x, pos.y - 60, 'rgba(80,220,255,', 26);
        } else {
          ring.missed = true;
          banner('RING ' + ring.index + ' MISSED', 'No points — keep flying', 1.8);
          SC.Audio.miss();
        }
        updateObjective();
      }
    }
    for (i = 0; i < G.course.stars.length; i++) {
      star = G.course.stars[i];
      if (star.taken) continue;
      if (Math.abs(G.z - star.z) < 14 &&
          Math.abs(G.lat - star.x) < 16 &&
          Math.abs(G.alt - star.y) < 16) {
        star.taken = true;
        G.starsTaken++;
        G.score += 150;
        SC.Audio.star();
        var p = SC.Plane.screenPos(G);
        SC.Plane.burst(G, p.x, p.y - 80, 'rgba(255,216,61,', 14);
      }
    }
  }

  function checkObstacles() {
    if (!G.airborne) return;
    for (var i = 0; i < G.course.obstacles.length; i++) {
      var ob = G.course.obstacles[i];
      if (Math.abs(G.z - ob.z) > 9) continue;
      var hit = false;
      if (ob.kind === 'balloon') {
        hit = Math.abs(G.lat - ob.x) < 15 && Math.abs(G.alt - ob.y) < 17;
      } else {
        hit = Math.abs(G.lat - ob.x) < 11 && G.alt < ob.height;
      }
      if (hit) {
        crash('You clipped a ' + (ob.kind === 'balloon' ? 'balloon' : ob.kind) + '.');
        return;
      }
    }
  }

  function touchdown() {
    var rw = SC.COURSE.landingRunway;
    var onRunway = G.z >= rw.z0 && G.z <= rw.z1 && Math.abs(G.lat) <= rw.width / 2;
    var sink = -G.vy;
    G.alt = 0;
    if (G.phase === 'TAKEOFF' || G.z < 900) {
      // Settled back onto the departure runway: just keep rolling.
      G.airborne = false;
      return;
    }
    if (G.gear < 0.95) { crash('Belly landing — the gear was not down.'); return; }
    if (!onRunway) {
      crash(Math.abs(G.lat) > rw.width / 2
        ? 'Touchdown off the runway, in the grass.'
        : 'Touchdown short of the runway.');
      return;
    }
    if (sink > 7.5) { crash('Heavy arrival — sink rate ' + sink.toFixed(1) + ' m/s broke the gear.'); return; }
    if (Math.abs(G.bank) > 0.55) { crash('Wingtip strike — too much bank at touchdown.'); return; }

    G.airborne = false;
    G.phase = 'ROLLOUT';
    G.landed = true;
    // Landing score rewards a soft, centred, on-speed touchdown.
    var softness = clamp(1 - sink / 6, 0, 1);
    var centre = clamp(1 - Math.abs(G.lat) / (rw.width / 2), 0, 1);
    var zone = clamp(1 - Math.abs(G.z - rw.touchdownZ) / 420, 0, 1);
    var speedScore = clamp(1 - Math.abs(G.speed - 34) / 30, 0, 1);
    G.landingScore = Math.round(2000 * (softness * 0.4 + centre * 0.25 + zone * 0.2 + speedScore * 0.15));
    G.score += G.landingScore;
    SC.Audio.thump(sink > 3.5);
    banner(sink < 1.6 ? 'GREASED IT' : 'TOUCHDOWN',
      'Landing +' + G.landingScore + ' — throttle idle, brake with Space', 3.6);
    var pos = SC.Plane.screenPos(G);
    SC.Plane.burst(G, pos.x - 80, pos.y + 80, 'rgba(235,240,245,', 16);
    SC.Plane.burst(G, pos.x + 80, pos.y + 80, 'rgba(235,240,245,', 16);
    updateObjective();
  }

  function goAround() {
    G.score = Math.max(0, G.score - 300);
    G.z = SC.COURSE.approachGateZ - 250;
    G.alt = 150;
    G.lat = 0;
    G.speed = 46;
    G.throttle = 0.55;
    G.pitch = 0.05;
    G.bank = 0;
    banner('GO AROUND', 'Overshot runway 27 — repositioned on final, −300', 3.6);
    SC.Audio.miss();
    updateObjective();
  }

  function finishLanding() {
    G.timeBonus = Math.max(0, Math.round(900 - G.missionTime * 6));
    G.score += G.timeBonus;
    var maxScore = 500 + SC.COURSE.ringCount * 1000 + 26 * 150 + 2000 + 900;
    var ratio = G.score / maxScore;
    G.grade = ratio > 0.82 ? 'S' : ratio > 0.68 ? 'A' : ratio > 0.52 ? 'B' : ratio > 0.36 ? 'C' : 'D';
    G.resultNote = 'Runway 27, stopped safely. The courier route is yours.';
    endFlight(false);
    SC.Audio.fanfare();
  }

  function crash(note) {
    G.crashed = true;
    G.resultNote = note;
    G.grade = '';
    var pos = SC.Plane.screenPos(G);
    SC.Plane.burst(G, pos.x, pos.y, 'rgba(255,140,60,', 42);
    SC.Audio.crash();
    endFlight(true);
  }

  function endFlight(crashed) {
    G.state = 'results';
    G.throttle = 0;
    if (G.score > G.best) { G.best = G.score; saveBest(G.best); }
    SC.Audio.quiet();
    if (!crashed) updateObjective();
  }

  /* ---------------- render ---------------- */
  function render() {
    ctx.clearRect(0, 0, W, H);
    SC.Terrain.drawWorld(ctx, G);
    SC.Plane.draw(ctx, G);
    if (G.state === 'menu') {
      SC.HUD.drawMenu(ctx, G);
    } else {
      SC.HUD.draw(ctx, G);
      if (G.state === 'paused') SC.HUD.drawPause(ctx);
      if (G.state === 'results') SC.HUD.drawResults(ctx, G);
    }
  }

  /* -------- deterministic scenes for screenshots --------
   * #shot=menu|takeoff|flight|landing freezes a representative,
   * fully rendered moment of real gameplay for the dossier images.
   * It changes no rules; normal play never uses it. */
  function applyShot(name) {
    G.shotMode = true;
    G.time = 12.4;
    if (name === 'menu') { G.state = 'menu'; return; }
    G.state = 'playing';
    if (name === 'takeoff') {
      G.phase = 'TAKEOFF';
      G.z = 330; G.speed = 41; G.throttle = 0.96;
      G.pitch = 0.16; G.alt = 1.2; G.airborne = true; G.tookOff = true;
      G.missionTime = 14; G.score = 500;
      banner('ROTATE', 'Positive climb — gear up with G', 99);
    } else if (name === 'flight') {
      G.phase = 'FLIGHT';
      G.z = 1700; G.lat = 40; G.alt = 68; G.vy = 2.4; G.speed = 58; G.throttle = 0.72;
      G.pitch = 0.05; G.bank = -0.26; G.bankInput = -0.35;
      G.gear = 0; G.gearTarget = 0; G.airborne = true; G.tookOff = true;
      G.ringsHit = 2; G.starsTaken = 6; G.score = 3400; G.missionTime = 47;
      G.course.rings[0].hit = true; G.course.rings[1].hit = true;
      banner('RING 3 AHEAD', 'Bank left and thread the gate', 99);
    } else if (name === 'landing') {
      G.phase = 'LANDING';
      G.z = 4540; G.lat = 4; G.alt = 24; G.speed = 38; G.throttle = 0.34;
      G.pitch = -0.055; G.bank = 0.05; G.vy = -2.1;
      G.gear = 1; G.gearTarget = 1; G.flaps = 2;
      G.airborne = true; G.tookOff = true;
      G.ringsHit = 7; G.starsTaken = 15; G.score = 9750; G.missionTime = 96;
      for (var i = 0; i < 7; i++) G.course.rings[i].hit = true;
      banner('FINAL APPROACH', 'Runway 27 — two whites, two reds', 99);
    }
    G.camZ = G.z - 58;
    G.camY = G.alt + 15;
    G.camX = G.lat * 0.72;
    G.horizon = H * 0.44 + G.pitch * 240;
    updateObjective();
    if (name === 'flight') {
      // Keep the third ring as the highlighted objective.
      G.nextRing = G.course.rings[2];
      G.objective = { x: G.nextRing.x, y: G.nextRing.y, z: G.nextRing.z, label: 'RING 3' };
    }
  }

  /* ---------------- boot + loop ---------------- */
  G = freshState();
  SC.getState = function () { return G; };  // debug / automated-test hook
  updateObjective();
  var shot = /shot=(menu|takeoff|flight|landing)/.exec(window.location.hash || '');
  if (shot) applyShot(shot[1]);

  var last = performance.now();
  function frame(now) {
    var dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!G.shotMode) update(dt);
    render();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
