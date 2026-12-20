/*
 * terrain.js — pseudo-3D chase-camera renderer.
 * The world is drawn as projected ground segments (classic segment
 * renderer): fields, a winding river, both runways, trees, hangars,
 * obstacles, stars and the mission rings. Everything is vector
 * drawing on Canvas 2D — no images, no libraries, no network.
 */
(function () {
  'use strict';
  var SC = window.SkyCourier = window.SkyCourier || {};
  var W = SC.W, H = SC.H;
  var FOCAL = 560;                 // projection focal length (px)
  var SEG = 50;                    // ground segment length (m)
  var VIEW = 2600;                 // draw distance ahead (m)

  // Project a world point to screen space. Returns null behind camera.
  function project(G, wx, wy, wz) {
    var dz = wz - G.camZ;
    if (dz < 4) return null;
    var scale = FOCAL / dz;
    return {
      x: W / 2 + (wx - G.camX) * scale,
      y: G.horizon + (G.camY - wy) * scale,
      scale: scale,
      dz: dz
    };
  }

  function quad(ctx, a, b, c, d, fill) {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
    ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y);
    ctx.closePath(); ctx.fill();
  }

  // Flat ground strip between two course distances.
  function groundStrip(ctx, G, x0, x1, z0, z1, fill) {
    var a = project(G, x0, 0, z0), b = project(G, x1, 0, z0);
    var c = project(G, x1, 0, z1), d = project(G, x0, 0, z1);
    if (a && b && c && d) quad(ctx, a, b, c, d, fill);
  }

  function drawSky(ctx, G) {
    var sky = ctx.createLinearGradient(0, 0, 0, H * 0.72);
    sky.addColorStop(0, '#1d4e89');
    sky.addColorStop(0.45, '#4a90c4');
    sky.addColorStop(0.78, '#a8d3ea');
    sky.addColorStop(1, '#f6d9a8');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    // Sun with a soft halo, upper right.
    var sunX = W * 0.8 - G.lat * 0.12, sunY = H * 0.16;
    var halo = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 190);
    halo.addColorStop(0, 'rgba(255,244,200,0.95)');
    halo.addColorStop(0.25, 'rgba(255,226,150,0.45)');
    halo.addColorStop(1, 'rgba(255,226,150,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(sunX - 200, sunY - 200, 400, 400);
    ctx.fillStyle = '#fff3c4';
    ctx.beginPath(); ctx.arc(sunX, sunY, 34, 0, Math.PI * 2); ctx.fill();

    drawMountains(ctx, G);
    drawClouds(ctx, G);
  }

  function drawMountains(ctx, G) {
    var layers = [
      { base: 6, amp: 74, color: 'rgba(92,124,168,0.55)', par: 0.10, seed: 7 },
      { base: 2, amp: 46, color: 'rgba(66,104,128,0.75)', par: 0.22, seed: 19 }
    ];
    for (var L = 0; L < layers.length; L++) {
      var m = layers[L];
      ctx.fillStyle = m.color;
      ctx.beginPath();
      ctx.moveTo(-40, G.horizon + m.base);
      for (var x = -40; x <= W + 40; x += 46) {
        var wx = x + G.lat * m.par * 8 + G.z * m.par * 0.35;
        var hgt = m.amp * (0.45 + 0.55 * Math.abs(Math.sin(wx * 0.004 + m.seed) *
          Math.cos(wx * 0.0017 + m.seed * 2)));
        ctx.lineTo(x, G.horizon + m.base - hgt);
      }
      ctx.lineTo(W + 40, G.horizon + m.base);
      ctx.closePath(); ctx.fill();
    }
  }

  function drawClouds(ctx, G) {
    var rand = SC.seeded(4242);
    for (var i = 0; i < 30; i++) {
      var cz = ((i * 173 + 650 - (G.z % 4200)) + 4200) % 4200;
      var cx = (rand() - 0.5) * 1500;
      var cy = 190 + rand() * 130;
      var p = project(G, cx, cy, G.camZ + 120 + cz);
      if (!p) continue;
      var r = Math.max(6, 46 * p.scale);
      ctx.fillStyle = 'rgba(255,255,255,' + Math.min(0.92, 0.35 + p.scale) + ')';
      blob(ctx, p.x, p.y, r);
    }
  }

  function blob(ctx, x, y, r) {
    ctx.beginPath();
    ctx.ellipse(x, y, r * 1.7, r * 0.55, 0, 0, Math.PI * 2);
    ctx.ellipse(x - r * 0.8, y + r * 0.12, r, r * 0.42, 0, 0, Math.PI * 2);
    ctx.ellipse(x + r * 0.85, y + r * 0.1, r * 1.05, r * 0.46, 0, 0, Math.PI * 2);
    ctx.ellipse(x + r * 0.1, y - r * 0.34, r * 0.95, r * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function hash(n) {
    var x = Math.sin(n * 127.1) * 43758.5453;
    return x - Math.floor(x);
  }

  function drawGround(ctx, G) {
    var startZ = Math.floor(G.camZ / SEG) * SEG;
    // Far to near so nearer segments paint over farther ones.
    for (var z = startZ + VIEW; z >= startZ; z -= SEG) {
      var idx = Math.round(z / SEG);
      var even = ((idx % 2) + 2) % 2 === 0;
      groundStrip(ctx, G, -1100, 1100, z, z + SEG, even ? '#5d9c4e' : '#549246');

      // Field patches either side of the course.
      var f = hash(idx);
      if (f > 0.35) {
        var fx = f > 0.68 ? 190 : -560;
        groundStrip(ctx, G, fx, fx + 330, z, z + SEG,
          f > 0.8 ? '#c9b458' : f > 0.55 ? '#7fae4a' : '#4c8a52');
      }
      if (hash(idx + 900) > 0.55) {
        groundStrip(ctx, G, 330, 640, z, z + SEG,
          hash(idx + 31) > 0.5 ? '#86b354' : '#679c46');
      }

      // Winding river on the left of the course.
      var riverX = -300 + Math.sin(z * 0.0011) * 130;
      var riverX2 = -300 + Math.sin((z + SEG) * 0.0011) * 130;
      var ra = project(G, riverX - 34, 0, z), rb = project(G, riverX + 34, 0, z);
      var rc = project(G, riverX2 + 34, 0, z + SEG), rd = project(G, riverX2 - 34, 0, z + SEG);
      if (ra && rb && rc && rd) quad(ctx, ra, rb, rc, rd, even ? '#3f7fb8' : '#4688c2');
    }
  }

  function drawRunway(ctx, G, rw, label) {
    var half = rw.width / 2;
    var startZ = Math.max(Math.floor(G.camZ / SEG) * SEG, Math.floor(rw.z0 / SEG) * SEG);
    for (var z = Math.min(rw.z1, startZ + VIEW); z >= startZ; z -= SEG) {
      if (z + SEG < rw.z0 || z > rw.z1) continue;
      var idx = Math.round(z / SEG);
      var even = ((idx % 2) + 2) % 2 === 0;
      groundStrip(ctx, G, -half - 7, half + 7, z, z + SEG, '#3c4148');       // shoulders
      groundStrip(ctx, G, -half, half, z, z + SEG, even ? '#4a5058' : '#454b53');
      groundStrip(ctx, G, -half, -half + 0.8, z, z + SEG, '#e8e8e2');        // edge lines
      groundStrip(ctx, G, half - 0.8, half, z, z + SEG, '#e8e8e2');
      if (even) groundStrip(ctx, G, -0.55, 0.55, z + 6, z + SEG - 14, '#f4f4ec'); // centreline
      // Touchdown zone bars on the landing runway.
      if (rw.touchdownZ && z >= rw.touchdownZ - 60 && z < rw.touchdownZ + 190) {
        groundStrip(ctx, G, -11, -6.5, z + 8, z + 30, '#f0f0e8');
        groundStrip(ctx, G, 6.5, 11, z + 8, z + 30, '#f0f0e8');
      }
      // Edge lights.
      var lp = project(G, -half - 4, 0.6, z);
      var rp = project(G, half + 4, 0.6, z);
      ctx.fillStyle = '#ffe9a3';
      if (lp) { ctx.beginPath(); ctx.arc(lp.x, lp.y, Math.min(7, Math.max(1.2, 1.6 * lp.scale)), 0, Math.PI * 2); ctx.fill(); }
      if (rp) { ctx.beginPath(); ctx.arc(rp.x, rp.y, Math.min(7, Math.max(1.2, 1.6 * rp.scale)), 0, Math.PI * 2); ctx.fill(); }
    }
    // Threshold piano keys + runway designator.
    for (var k = -3; k <= 3; k++) {
      if (k === 0) continue;
      groundStrip(ctx, G, k * 4.4 - 1.1, k * 4.4 + 1.1, rw.z0 + 8, rw.z0 + 42, '#f4f4ec');
    }
    var tp = project(G, 0, 0, rw.z0 + 95);
    if (tp && tp.dz < 1400) {
      ctx.save();
      ctx.translate(tp.x, tp.y);
      ctx.scale(1, 0.42);
      ctx.fillStyle = 'rgba(244,244,236,0.92)';
      ctx.font = '700 ' + Math.max(10, 34 * tp.scale) + 'px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(label, 0, 0);
      ctx.restore();
    }
  }

  function drawApproachLights(ctx, G) {
    var rw = SC.COURSE.landingRunway;
    for (var i = 1; i <= 7; i++) {
      var p = project(G, 0, 0.8, rw.z0 - i * 55);
      if (!p) continue;
      var flash = (Math.floor(G.time * 2.2) % 7) === (7 - i);
      ctx.fillStyle = flash ? '#ffffff' : '#ffd76a';
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(1.4, (flash ? 3.2 : 2.1) * p.scale), 0, Math.PI * 2);
      ctx.fill();
    }
    // PAPI lights beside the touchdown zone: white = on/above glide,
    // red = below. Two and two means a perfect approach.
    var idealAlt = Math.max(0, (rw.touchdownZ - G.z) * 0.052);
    var whites = G.alt > idealAlt + 16 ? 4 : G.alt > idealAlt + 5 ? 3 :
      G.alt > idealAlt - 5 ? 2 : G.alt > idealAlt - 16 ? 1 : 0;
    for (var j = 0; j < 4; j++) {
      var pp = project(G, -30 - j * 4, 1, rw.touchdownZ);
      if (!pp) continue;
      ctx.fillStyle = j < whites ? '#ffffff' : '#ff3b30';
      ctx.beginPath();
      ctx.arc(pp.x, pp.y, Math.max(1.6, 2.6 * pp.scale), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawTreesAndBuildings(ctx, G) {
    var startZ = Math.floor(G.camZ / SEG) * SEG;
    for (var z = startZ + 1500; z >= startZ; z -= SEG) {
      var idx = Math.round(z / SEG);
      for (var t = 0; t < 3; t++) {
        var h = hash(idx * 3 + t * 57);
        var tx = (h > 0.5 ? 1 : -1) * (75 + hash(idx + t * 131) * 430);
        var tz = z + hash(idx * 7 + t) * SEG;
        var p = project(G, tx, 0, tz);
        if (!p || p.dz > 1500) continue;
        var th = (9 + hash(idx + t * 17) * 7) * p.scale;
        if (th < 2) continue;
        ctx.fillStyle = '#5a4030';
        ctx.fillRect(p.x - th * 0.05, p.y - th * 0.32, th * 0.1, th * 0.32);
        ctx.fillStyle = h > 0.75 ? '#2e6b34' : '#357a3c';
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - th);
        ctx.lineTo(p.x - th * 0.34, p.y - th * 0.28);
        ctx.lineTo(p.x + th * 0.34, p.y - th * 0.28);
        ctx.closePath(); ctx.fill();
      }
    }
    // Hangars and a control tower beside the departure runway.
    var buildings = [
      { x: -95, z: 180, w: 46, h: 15, c: '#8d99a6' },
      { x: -100, z: 300, w: 38, h: 12, c: '#a6b0ba' },
      { x: 105, z: 240, w: 34, h: 11, c: '#97a3ae' },
      { x: 92, z: 4700 + 260, w: 40, h: 13, c: '#8d99a6' }
    ];
    for (var b = 0; b < buildings.length; b++) {
      var bd = buildings[b];
      var bp = project(G, bd.x, 0, bd.z);
      if (!bp || bp.dz > 1800) continue;
      var bw = bd.w * bp.scale, bh = bd.h * bp.scale;
      ctx.fillStyle = bd.c;
      ctx.fillRect(bp.x - bw / 2, bp.y - bh, bw, bh);
      ctx.fillStyle = '#5d6a76';
      ctx.beginPath();
      ctx.moveTo(bp.x - bw / 2 - 3, bp.y - bh);
      ctx.lineTo(bp.x, bp.y - bh - bh * 0.42);
      ctx.lineTo(bp.x + bw / 2 + 3, bp.y - bh);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(30,45,60,0.75)';
      ctx.fillRect(bp.x - bw * 0.32, bp.y - bh * 0.78, bw * 0.64, bh * 0.78);
    }
    var tower = project(G, -115, 0, 540);
    if (tower && tower.dz < 1800) {
      var tw = 9 * tower.scale, thgt = 34 * tower.scale;
      ctx.fillStyle = '#c7ced6';
      ctx.fillRect(tower.x - tw / 2, tower.y - thgt, tw, thgt);
      ctx.fillStyle = '#274b63';
      ctx.fillRect(tower.x - tw * 0.85, tower.y - thgt - 7 * tower.scale, tw * 1.7, 7 * tower.scale);
    }
  }

  function drawObstacle(ctx, G, ob) {
    var p = project(G, ob.x, ob.y, ob.z);
    if (!p || p.dz > 1900) return;
    var s = p.scale;
    if (ob.kind === 'turbine') {
      var top = project(G, ob.x, ob.height, ob.z);
      if (!top) return;
      ctx.strokeStyle = '#e8edf2';
      ctx.lineWidth = Math.max(1.4, 2.6 * s);
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(top.x, top.y); ctx.stroke();
      var blade = 21 * s, ang = G.time * 1.7 + ob.phase;
      ctx.lineWidth = Math.max(1.2, 2.2 * s);
      for (var i = 0; i < 3; i++) {
        var a = ang + i * Math.PI * 2 / 3;
        ctx.beginPath();
        ctx.moveTo(top.x, top.y);
        ctx.lineTo(top.x + Math.cos(a) * blade, top.y + Math.sin(a) * blade);
        ctx.stroke();
      }
      ctx.fillStyle = '#f2f5f8';
      ctx.beginPath(); ctx.arc(top.x, top.y, Math.max(2, 3 * s), 0, Math.PI * 2); ctx.fill();
    } else if (ob.kind === 'tower') {
      var tp = project(G, ob.x, ob.height, ob.z);
      if (!tp) return;
      ctx.strokeStyle = '#6d4a3a';
      ctx.lineWidth = Math.max(1.4, 3 * s);
      ctx.beginPath();
      ctx.moveTo(p.x - 7 * s, p.y); ctx.lineTo(tp.x, tp.y);
      ctx.lineTo(p.x + 7 * s, p.y);
      ctx.moveTo(p.x - 5 * s, p.y - ob.height * 0.45 * s);
      ctx.lineTo(p.x + 5 * s, p.y - ob.height * 0.45 * s);
      ctx.stroke();
      if (Math.floor(G.time * 1.6 + ob.phase) % 2 === 0) {
        ctx.fillStyle = '#ff453a';
        ctx.beginPath(); ctx.arc(tp.x, tp.y, Math.max(2, 3.4 * s), 0, Math.PI * 2); ctx.fill();
      }
    } else { // hot-air balloon
      var bob = Math.sin(G.time * 0.7 + ob.phase) * 3;
      var bp = project(G, ob.x, ob.y + bob, ob.z);
      if (!bp) return;
      var r = 15 * s;
      var grad = ctx.createLinearGradient(bp.x - r, bp.y, bp.x + r, bp.y);
      grad.addColorStop(0, '#d94f4f'); grad.addColorStop(0.5, '#f6c453');
      grad.addColorStop(1, '#d94f4f');
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.ellipse(bp.x, bp.y, r, r * 1.14, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(90,50,30,0.8)';
      ctx.lineWidth = Math.max(1, 1.4 * s);
      ctx.beginPath();
      ctx.moveTo(bp.x - r * 0.4, bp.y + r); ctx.lineTo(bp.x - r * 0.24, bp.y + r * 1.55);
      ctx.moveTo(bp.x + r * 0.4, bp.y + r); ctx.lineTo(bp.x + r * 0.24, bp.y + r * 1.55);
      ctx.stroke();
      ctx.fillStyle = '#7a5230';
      ctx.fillRect(bp.x - r * 0.3, bp.y + r * 1.5, r * 0.6, r * 0.42);
    }
  }

  function drawStar(ctx, G, star) {
    if (star.taken) return;
    var p = project(G, star.x, star.y + Math.sin(G.time * 2 + star.spin) * 1.6, star.z);
    if (!p || p.dz > 1500) return;
    var r = Math.min(24, Math.max(3, 7.5 * p.scale));
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(G.time * 1.8 + star.spin);
    ctx.fillStyle = '#ffd83d';
    ctx.strokeStyle = '#c9930a';
    ctx.lineWidth = Math.max(1, r * 0.14);
    ctx.beginPath();
    for (var i = 0; i < 10; i++) {
      var rr = i % 2 === 0 ? r : r * 0.46;
      var a = i * Math.PI / 5 - Math.PI / 2;
      if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
      else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  function drawRing(ctx, G, ring, isNext) {
    if (ring.hit || ring.missed) return;
    var p = project(G, ring.x, ring.y, ring.z);
    if (!p || p.dz > 2200) return;
    var r = ring.r * p.scale;
    if (r < 2) return;
    var pulse = isNext ? 1 + Math.sin(G.time * 5) * 0.045 : 1;
    r *= pulse;
    // Soft glow disc, then the torus itself: outer rim, bright core.
    var glow = ctx.createRadialGradient(p.x, p.y, r * 0.4, p.x, p.y, r * 1.35);
    glow.addColorStop(0, 'rgba(80,220,255,0)');
    glow.addColorStop(0.78, isNext ? 'rgba(80,220,255,0.30)' : 'rgba(80,220,255,0.14)');
    glow.addColorStop(1, 'rgba(80,220,255,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(p.x, p.y, r * 1.35, 0, Math.PI * 2); ctx.fill();

    ctx.strokeStyle = isNext ? '#19c8f2' : 'rgba(40,170,220,0.75)';
    ctx.lineWidth = Math.max(2, r * 0.16);
    ctx.beginPath(); ctx.ellipse(p.x, p.y, r, r * 0.96, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = isNext ? '#d8fbff' : 'rgba(200,240,255,0.8)';
    ctx.lineWidth = Math.max(1, r * 0.055);
    ctx.beginPath(); ctx.ellipse(p.x, p.y, r, r * 0.96, 0, 0, Math.PI * 2); ctx.stroke();

    if (isNext && p.dz < 1100) {
      ctx.fillStyle = 'rgba(6,40,60,0.72)';
      var label = 'RING ' + ring.index;
      ctx.font = '700 ' + Math.max(11, Math.min(20, r * 0.34)) + 'px Arial, sans-serif';
      var tw = ctx.measureText(label).width + 16;
      roundRect(ctx, p.x - tw / 2, p.y - r - 30, tw, 22, 7);
      ctx.fill();
      ctx.fillStyle = '#bff1ff';
      ctx.textAlign = 'center';
      ctx.fillText(label, p.x, p.y - r - 14);
    }
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  SC.roundRect = roundRect;

  // Full world render. Bank roll is applied to the world (not the HUD)
  // so the horizon tilts against the plane, like a real chase camera.
  function drawWorld(ctx, G) {
    ctx.save();
    ctx.translate(W / 2, H * 0.58);
    ctx.rotate(-G.bank * 0.42);
    ctx.translate(-W / 2, -H * 0.58);
    // Overscan so rotated corners never show the page background.
    ctx.save();
    ctx.translate(W / 2, H / 2); ctx.scale(1.22, 1.22); ctx.translate(-W / 2, -H / 2);

    drawSky(ctx, G);
    drawGround(ctx, G);
    drawRunway(ctx, G, SC.COURSE.takeoffRunway, '09');
    drawRunway(ctx, G, SC.COURSE.landingRunway, '27');
    drawApproachLights(ctx, G);
    drawTreesAndBuildings(ctx, G);

    var i;
    for (i = G.course.obstacles.length - 1; i >= 0; i--) drawObstacle(ctx, G, G.course.obstacles[i]);
    for (i = G.course.stars.length - 1; i >= 0; i--) drawStar(ctx, G, G.course.stars[i]);
    for (i = G.course.rings.length - 1; i >= 0; i--) {
      drawRing(ctx, G, G.course.rings[i], G.course.rings[i] === G.nextRing);
    }
    ctx.restore();
    ctx.restore();
  }

  SC.Terrain = { project: project, drawWorld: drawWorld };
})();
