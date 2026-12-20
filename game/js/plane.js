/*
 * plane.js — the player's aircraft, drawn from a rear three-quarter
 * chase view entirely with vector shapes: tapered fuselage, glass
 * canopy, panel lines, livery stripes, deflecting flaps and ailerons,
 * retractable gear, spinning prop blur, nav lights and exhaust.
 * Also owns the ground shadow and particle effects.
 */
(function () {
  'use strict';
  var SC = window.SkyCourier = window.SkyCourier || {};
  var W = SC.W, H = SC.H;

  // Screen position of the plane: centred, swaying with bank and
  // pitch so control inputs are visible in screenshots and in play.
  function planeScreenPos(G) {
    return {
      x: W / 2 + Math.sin(G.bank) * 46 + G.swayX,
      y: H * 0.655 - G.pitch * 120 + Math.sin(G.time * 2.1) * (G.airborne ? 2.4 : 0.6) + G.swayY
    };
  }

  function drawShadow(ctx, G) {
    if (G.alt > 170) return;
    var p = SC.Terrain.project(G, G.lat, 0, G.z + 6);
    if (!p) return;
    var fade = Math.max(0.05, 0.42 - G.alt * 0.0022);
    var rx = Math.max(14, 150 * p.scale * (1 + G.alt * 0.004));
    ctx.fillStyle = 'rgba(10,30,18,' + fade + ')';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, rx, rx * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function wingShape(ctx, side, flap, aileron) {
    // One main wing: swept, tapered, with a separate aileron strip
    // that deflects against the bank input.
    var tipX = side * 272, tipY = -34;
    var rootX = side * 30, rootY = 26;
    var grad = ctx.createLinearGradient(0, -40, 0, 44);
    grad.addColorStop(0, '#f4f7fa');
    grad.addColorStop(0.55, '#d7e1ea');
    grad.addColorStop(1, '#aebfcc');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(rootX, -18);
    ctx.lineTo(tipX, tipY);
    ctx.quadraticCurveTo(side * 288, tipY + 6, tipX, tipY + 20);
    ctx.lineTo(rootX, rootY);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(70,90,110,0.55)';
    ctx.lineWidth = 1.6; ctx.stroke();

    // Livery stripe along the wing.
    ctx.fillStyle = '#d63a3a';
    ctx.beginPath();
    ctx.moveTo(side * 66, -13);
    ctx.lineTo(side * 238, -30);
    ctx.lineTo(side * 238, -19);
    ctx.lineTo(side * 66, -1);
    ctx.closePath(); ctx.fill();

    // Flap (inboard) and aileron (outboard) as tapered strips that
    // follow the trailing edge; deflection drops their rear edge.
    ctx.fillStyle = '#c3d2df';
    ctx.strokeStyle = 'rgba(70,90,110,0.45)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(side * 52, 19);
    ctx.lineTo(side * 140, 7);
    ctx.lineTo(side * 140, 17 + flap * 7);
    ctx.lineTo(side * 52, 31 + flap * 7);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(side * 148, 6);
    ctx.lineTo(side * 256, -15);
    ctx.lineTo(side * 256, -5 + aileron * 8);
    ctx.lineTo(side * 148, 15 + aileron * 5);
    ctx.closePath(); ctx.fill(); ctx.stroke();

    // Registration letters on the right wing.
    if (side > 0) {
      ctx.fillStyle = 'rgba(35,60,85,0.8)';
      ctx.font = '700 17px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.save();
      ctx.translate(168, -8); ctx.rotate(-0.055);
      ctx.fillText('SC-01', 0, 0);
      ctx.restore();
    }
  }

  function drawPlane(ctx, G) {
    var pos = planeScreenPos(G);
    drawShadow(ctx, G);
    drawParticles(ctx, G);

    ctx.save();
    ctx.translate(pos.x, pos.y);
    ctx.rotate(G.bank * 0.88);
    var squash = 1 - Math.abs(G.pitch) * 0.22;   // pitch foreshortening
    ctx.scale(1, squash);

    // Horizontal tailplane (behind, lower on screen).
    ctx.fillStyle = '#cfdce8';
    ctx.beginPath();
    ctx.moveTo(-118, 92); ctx.lineTo(-26, 74); ctx.lineTo(26, 74); ctx.lineTo(118, 92);
    ctx.lineTo(104, 106); ctx.lineTo(-104, 106);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(70,90,110,0.5)'; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.fillStyle = '#d63a3a';
    ctx.fillRect(-118, 90, 26, 8); ctx.fillRect(92, 90, 26, 8);

    // Main wings under the fuselage.
    wingShape(ctx, -1, G.flaps, -G.bankInput);
    wingShape(ctx, 1, G.flaps, G.bankInput);

    // Landing gear: struts and wheels, tucked away when retracted.
    if (G.gear > 0.03) {
      var drop = G.gear;
      ctx.strokeStyle = '#5c6a76';
      ctx.lineWidth = 6; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-72, 26); ctx.lineTo(-86, 26 + 44 * drop);
      ctx.moveTo(72, 26); ctx.lineTo(86, 26 + 44 * drop);
      ctx.moveTo(0, -58); ctx.lineTo(0, -58 + 34 * drop);
      ctx.stroke();
      ctx.fillStyle = '#22282e';
      wheel(ctx, -88, 34 + 44 * drop, 15);
      wheel(ctx, 88, 34 + 44 * drop, 15);
      wheel(ctx, 0, -52 + 34 * drop, 10);
      ctx.fillStyle = '#8d99a6';
      ctx.beginPath(); ctx.arc(-88, 34 + 44 * drop, 6, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(88, 34 + 44 * drop, 6, 0, Math.PI * 2); ctx.fill();
    }

    // Fuselage: nose at top of screen, tail cone toward the camera.
    var body = ctx.createLinearGradient(-46, 0, 46, 0);
    body.addColorStop(0, '#9fb4c6');
    body.addColorStop(0.28, '#e9eff5');
    body.addColorStop(0.52, '#ffffff');
    body.addColorStop(0.78, '#d3dfe9');
    body.addColorStop(1, '#8fa6ba');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(0, -118);
    ctx.bezierCurveTo(30, -112, 42, -72, 44, -26);
    ctx.bezierCurveTo(46, 30, 34, 84, 14, 112);
    ctx.quadraticCurveTo(0, 122, -14, 112);
    ctx.bezierCurveTo(-34, 84, -46, 30, -44, -26);
    ctx.bezierCurveTo(-42, -72, -30, -112, 0, -118);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(70,90,110,0.45)'; ctx.lineWidth = 1.6; ctx.stroke();

    // Cheatline stripes running the length of the body.
    ctx.fillStyle = '#d63a3a';
    stripe(ctx, -1); stripe(ctx, 1);
    ctx.fillStyle = '#24507e';
    thinStripe(ctx, -1); thinStripe(ctx, 1);

    // Panel lines and rivet rows.
    ctx.strokeStyle = 'rgba(90,115,140,0.35)';
    ctx.lineWidth = 1.2;
    [-64, -18, 34, 78].forEach(function (y) {
      ctx.beginPath();
      ctx.ellipse(0, y, 42 - Math.abs(y) * 0.14, 9, 0, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    });

    // Glass canopy with a sky reflection and frame.
    var glass = ctx.createLinearGradient(-26, -96, 26, -30);
    glass.addColorStop(0, '#bfe6f7');
    glass.addColorStop(0.45, '#3d7ca8');
    glass.addColorStop(1, '#173d5c');
    ctx.fillStyle = glass;
    ctx.beginPath();
    ctx.moveTo(0, -98);
    ctx.bezierCurveTo(24, -92, 30, -62, 26, -34);
    ctx.quadraticCurveTo(0, -22, -26, -34);
    ctx.bezierCurveTo(-30, -62, -24, -92, 0, -98);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#2c4a63'; ctx.lineWidth = 2.4; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.ellipse(-11, -72, 7, 20, 0.28, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(20,40,60,0.65)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, -97); ctx.lineTo(0, -28); ctx.stroke();

    // Vertical fin rising toward the camera at the tail.
    var fin = ctx.createLinearGradient(0, 52, 0, 128);
    fin.addColorStop(0, '#eef3f8'); fin.addColorStop(1, '#b9c9d8');
    ctx.fillStyle = fin;
    ctx.beginPath();
    ctx.moveTo(0, 40);
    ctx.quadraticCurveTo(13, 78, 11, 122);
    ctx.lineTo(-11, 122);
    ctx.quadraticCurveTo(-13, 78, 0, 40);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(70,90,110,0.5)'; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.fillStyle = '#d63a3a';
    ctx.beginPath();
    ctx.moveTo(0, 58); ctx.quadraticCurveTo(8, 86, 7, 118);
    ctx.lineTo(-7, 118); ctx.quadraticCurveTo(-8, 86, 0, 58);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 13px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SC', 0, 104);

    // Propeller blur disc and spinner at the nose.
    if (G.throttle > 0.02 || G.speed > 4) {
      ctx.fillStyle = 'rgba(220,235,245,0.20)';
      ctx.beginPath(); ctx.ellipse(0, -118, 86, 13, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(240,248,255,0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(0, -118, 86, 13, 0, 0, Math.PI * 2); ctx.stroke();
      var pa = G.time * (14 + G.throttle * 46);
      ctx.strokeStyle = 'rgba(40,50,60,0.55)';
      ctx.lineWidth = 5; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(Math.cos(pa) * -80, -118 + Math.sin(pa) * 11);
      ctx.lineTo(Math.cos(pa) * 80, -118 - Math.sin(pa) * 11);
      ctx.stroke();
    }
    ctx.fillStyle = '#d63a3a';
    ctx.beginPath(); ctx.ellipse(0, -118, 11, 8, 0, 0, Math.PI * 2); ctx.fill();

    // Navigation lights: red left, green right, white tail strobe.
    navLight(ctx, -284, -22, '#ff3b30', 1);
    navLight(ctx, 284, -22, '#2ee66b', 1);
    if (Math.floor(G.time * 1.4) % 2 === 0) navLight(ctx, 0, 124, '#ffffff', 1.5);

    ctx.restore();
  }

  function stripe(ctx, side) {
    ctx.beginPath();
    ctx.moveTo(side * 40, -52);
    ctx.bezierCurveTo(side * 44, 6, side * 34, 66, side * 15, 106);
    ctx.lineTo(side * 7, 102);
    ctx.bezierCurveTo(side * 25, 60, side * 34, 4, side * 31, -50);
    ctx.closePath(); ctx.fill();
  }
  function thinStripe(ctx, side) {
    ctx.beginPath();
    ctx.moveTo(side * 29, -52);
    ctx.bezierCurveTo(side * 32, 4, side * 23, 58, side * 6, 98);
    ctx.lineTo(side * 2, 96);
    ctx.bezierCurveTo(side * 18, 54, side * 26, 2, side * 23, -50);
    ctx.closePath(); ctx.fill();
  }
  function wheel(ctx, x, y, r) {
    ctx.beginPath(); ctx.ellipse(x, y, r * 0.62, r, 0, 0, Math.PI * 2); ctx.fill();
  }
  function navLight(ctx, x, y, color, boost) {
    var g = ctx.createRadialGradient(x, y, 1, x, y, 17 * boost);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, 17 * boost, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fill();
  }

  // Particles: exhaust puffs, wingtip vapour at high bank, ring
  // sparkles and touchdown smoke. Stored on the game state.
  function spawnParticles(G, dt) {
    if (G.throttle > 0.25 && G.state === 'playing') {
      G.particles.push({
        x: W / 2 + (Math.random() - 0.5) * 30, y: H * 0.655 + 96,
        vx: (Math.random() - 0.5) * 26, vy: 130 + Math.random() * 70,
        life: 0.55, maxLife: 0.55, r: 5 + Math.random() * 7,
        color: 'rgba(210,222,232,'
      });
    }
    if (Math.abs(G.bank) > 0.5 && G.airborne) {
      [-1, 1].forEach(function (side) {
        G.particles.push({
          x: W / 2 + side * 272 * Math.cos(G.bank * 0.88),
          y: H * 0.655 + side * 272 * Math.sin(G.bank * 0.88) * -1 - 20,
          vx: side * 18, vy: 58, life: 0.7, maxLife: 0.7, r: 6,
          color: 'rgba(255,255,255,'
        });
      });
    }
    for (var i = G.particles.length - 1; i >= 0; i--) {
      var p = G.particles[i];
      p.life -= dt;
      if (p.life <= 0) { G.particles.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.r += dt * 16;
    }
    if (G.particles.length > 220) G.particles.splice(0, G.particles.length - 220);
  }

  function burst(G, x, y, color, count) {
    for (var i = 0; i < count; i++) {
      var a = Math.random() * Math.PI * 2;
      var sp = 50 + Math.random() * 190;
      G.particles.push({
        x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 30,
        life: 0.8, maxLife: 0.8, r: 3 + Math.random() * 4, color: color
      });
    }
  }

  function drawParticles(ctx, G) {
    for (var i = 0; i < G.particles.length; i++) {
      var p = G.particles[i];
      ctx.fillStyle = p.color + (0.34 * (p.life / p.maxLife)).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    }
  }

  SC.Plane = {
    draw: drawPlane,
    screenPos: planeScreenPos,
    spawnParticles: spawnParticles,
    burst: burst
  };
})();
