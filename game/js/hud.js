/*
 * hud.js — instruments and overlays.
 * Round airspeed and altimeter gauges with needles and digital
 * readouts, compass tape, throttle bar, gear/flap indicators,
 * mission checklist, warnings, and the menu / pause / results
 * panels. Drawn unrotated over the world so it stays readable.
 */
(function () {
  'use strict';
  var SC = window.SkyCourier = window.SkyCourier || {};
  var W = SC.W, H = SC.H;

  // Clickable button rectangles, refreshed every frame they are drawn.
  var buttons = {};
  SC.HUDButtons = buttons;

  function panel(ctx, x, y, w, h, alpha) {
    ctx.fillStyle = 'rgba(7,22,38,' + (alpha || 0.62) + ')';
    SC.roundRect(ctx, x, y, w, h, 14);
    ctx.fill();
    ctx.strokeStyle = 'rgba(140,200,240,0.35)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }

  function text(ctx, str, x, y, size, color, align, weight) {
    ctx.fillStyle = color || '#eaf4fc';
    ctx.font = (weight || 600) + ' ' + size + 'px Arial, sans-serif';
    ctx.textAlign = align || 'left';
    ctx.fillText(str, x, y);
  }

  function gauge(ctx, cx, cy, r, value, min, max, label, unit, ticks, dangerFrom) {
    ctx.fillStyle = 'rgba(8,24,40,0.78)';
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(150,205,245,0.55)';
    ctx.lineWidth = 2; ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, r - 7, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(150,205,245,0.18)'; ctx.stroke();

    var a0 = Math.PI * 0.75, a1 = Math.PI * 2.25;
    function angle(v) { return a0 + (a1 - a0) * (v - min) / (max - min); }

    if (dangerFrom !== undefined) {
      ctx.strokeStyle = '#ff5a4e';
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(cx, cy, r - 13, angle(dangerFrom), a1); ctx.stroke();
    }
    ctx.fillStyle = '#cfe7f7';
    ctx.font = '700 13px Arial, sans-serif';
    ctx.textAlign = 'center';
    for (var i = 0; i < ticks.length; i++) {
      var a = angle(ticks[i]);
      var x1 = cx + Math.cos(a) * (r - 16), y1 = cy + Math.sin(a) * (r - 16);
      var x2 = cx + Math.cos(a) * (r - 24), y2 = cy + Math.sin(a) * (r - 24);
      ctx.strokeStyle = '#cfe7f7'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.fillText(String(ticks[i]),
        cx + Math.cos(a) * (r - 38), cy + Math.sin(a) * (r - 38) + 4);
    }
    // Needle.
    var na = angle(Math.max(min, Math.min(max, value)));
    ctx.strokeStyle = '#ffd83d';
    ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - Math.cos(na) * 12, cy - Math.sin(na) * 12);
    ctx.lineTo(cx + Math.cos(na) * (r - 20), cy + Math.sin(na) * (r - 20));
    ctx.stroke();
    ctx.fillStyle = '#eaf4fc';
    ctx.beginPath(); ctx.arc(cx, cy, 6, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = 'rgba(8,24,40,0.85)';
    SC.roundRect(ctx, cx - 42, cy + 16, 84, 18, 6); ctx.fill();
    text(ctx, label, cx, cy + 29, 12, '#9fc6e2', 'center', 700);
    // Digital readout window.
    ctx.fillStyle = 'rgba(3,14,24,0.9)';
    SC.roundRect(ctx, cx - 34, cy + r * 0.54, 68, 24, 6); ctx.fill();
    text(ctx, Math.round(value) + ' ' + unit, cx, cy + r * 0.54 + 17, 15, '#7df0ff', 'center', 700);
  }

  function drawCompass(ctx, G) {
    var cx = W / 2, y = 18, w = 340;
    panel(ctx, cx - w / 2, y, w, 40, 0.55);
    var heading = ((90 + G.bank * 38) % 360 + 360) % 360;
    ctx.save();
    ctx.beginPath(); ctx.rect(cx - w / 2 + 8, y + 4, w - 16, 32); ctx.clip();
    ctx.font = '700 15px Arial, sans-serif';
    ctx.textAlign = 'center';
    for (var d = -60; d <= 60; d += 30) {
      var hd = Math.round((heading + d) / 30) * 30;
      var off = (hd - heading) * 2.6;
      var label = hd % 90 === 0 ? 'NESW'[((hd % 360) / 90 + 4) % 4] : String(((hd % 360) + 360) % 360 / 10);
      ctx.fillStyle = hd % 90 === 0 ? '#ffd83d' : '#cfe7f7';
      ctx.fillText(label, cx + off, y + 27);
      ctx.fillRect(cx + off - 1, y + 30, 2, 6);
    }
    ctx.restore();
    ctx.fillStyle = '#ffd83d';
    ctx.beginPath();
    ctx.moveTo(cx - 7, y + 2); ctx.lineTo(cx + 7, y + 2); ctx.lineTo(cx, y + 12);
    ctx.closePath(); ctx.fill();
  }

  function drawMissionCard(ctx, G) {
    panel(ctx, 18, 18, 252, 148, 0.6);
    text(ctx, 'MISSION · AURORA RUN', 34, 44, 14, '#7df0ff', 'left', 800);
    var rows = [
      ['Take off from runway 09', G.tookOff],
      ['Fly through rings  ' + G.ringsHit + ' / ' + SC.COURSE.ringCount, G.ringsHit >= SC.COURSE.ringCount],
      ['Collect stars  ' + G.starsTaken, G.starsTaken >= 10],
      ['Land on runway 27', G.landed]
    ];
    for (var i = 0; i < rows.length; i++) {
      var y = 72 + i * 24;
      ctx.fillStyle = rows[i][1] ? '#2ee66b' : 'rgba(160,195,220,0.35)';
      ctx.beginPath(); ctx.arc(42, y - 5, 8, 0, Math.PI * 2); ctx.fill();
      if (rows[i][1]) {
        ctx.strokeStyle = '#06283d'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(38, y - 5); ctx.lineTo(41, y - 1); ctx.lineTo(47, y - 10);
        ctx.stroke();
      }
      text(ctx, rows[i][0], 58, y, 15, rows[i][1] ? '#dff5e2' : '#eaf4fc', 'left', 600);
    }
  }

  function drawScoreCard(ctx, G) {
    panel(ctx, W - 238, 18, 220, 96, 0.6);
    text(ctx, 'SCORE', W - 220, 44, 13, '#9fc6e2', 'left', 700);
    text(ctx, G.score.toLocaleString('en-US'), W - 220, 76, 30, '#ffd83d', 'left', 800);
    var mins = Math.floor(G.missionTime / 60);
    var secs = Math.floor(G.missionTime % 60);
    text(ctx, 'TIME  ' + mins + ':' + (secs < 10 ? '0' : '') + secs,
      W - 220, 100, 14, '#cfe7f7', 'left', 600);
    text(ctx, G.phase, W - 36, 44, 14, '#7df0ff', 'right', 800);
  }

  function drawThrottleAndSystems(ctx, G) {
    var x = W - 92, y = H - 268, h = 196;
    panel(ctx, x - 16, y - 34, 76, h + 66, 0.6);
    text(ctx, 'THR', x + 22, y - 12, 13, '#9fc6e2', 'center', 700);
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    SC.roundRect(ctx, x + 8, y, 28, h, 8); ctx.fill();
    var fillH = h * G.throttle;
    var grad = ctx.createLinearGradient(0, y + h, 0, y);
    grad.addColorStop(0, '#2ee66b'); grad.addColorStop(0.7, '#ffd83d');
    grad.addColorStop(1, '#ff5a4e');
    ctx.fillStyle = grad;
    if (fillH > 4) { SC.roundRect(ctx, x + 8, y + h - fillH, 28, fillH, 8); ctx.fill(); }
    text(ctx, Math.round(G.throttle * 100) + '%', x + 22, y + h + 24, 15, '#eaf4fc', 'center', 700);

    // Gear and flap indicator lights.
    var gx = W - 238, gy = H - 92;
    panel(ctx, gx, gy, 128, 74, 0.6);
    text(ctx, 'GEAR', gx + 16, gy + 26, 13, '#9fc6e2', 'left', 700);
    var gearColor = G.gear > 0.95 ? '#2ee66b' : G.gear < 0.05 ? '#5a6b78' : '#ffd83d';
    ctx.fillStyle = gearColor;
    ctx.beginPath(); ctx.arc(gx + 70, gy + 21, 8, 0, Math.PI * 2); ctx.fill();
    text(ctx, G.gear > 0.95 ? 'DOWN' : G.gear < 0.05 ? 'UP' : 'MOVING', gx + 84, gy + 26, 13, '#eaf4fc', 'left', 800);
    text(ctx, 'FLAPS', gx + 16, gy + 56, 13, '#9fc6e2', 'left', 700);
    for (var i = 0; i < 3; i++) {
      ctx.fillStyle = i <= G.flaps && G.flaps > 0 ? '#7df0ff' : 'rgba(160,195,220,0.3)';
      SC.roundRect(ctx, gx + 72 + i * 17, gy + 44, 13, 13, 3); ctx.fill();
    }
    // Vertical speed readout.
    text(ctx, 'V/S ' + (G.vy >= 0 ? '+' : '') + G.vy.toFixed(1) + ' m/s',
      gx + 64, gy - 12, 14, Math.abs(G.vy) > 6 && G.alt < 60 ? '#ff8a7a' : '#cfe7f7', 'center', 700);
  }

  function drawFlightPathMarker(ctx, G) {
    if (G.state !== 'playing') return;
    var cx = W / 2, cy = H * 0.47 - G.pitch * 160;
    ctx.strokeStyle = 'rgba(125,240,255,0.85)';
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(cx, cy, 15, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 34, cy); ctx.lineTo(cx - 17, cy);
    ctx.moveTo(cx + 17, cy); ctx.lineTo(cx + 34, cy);
    ctx.moveTo(cx, cy - 24); ctx.lineTo(cx, cy - 17);
    ctx.stroke();
    ctx.fillStyle = '#7df0ff';
    ctx.beginPath(); ctx.arc(cx, cy, 2.6, 0, Math.PI * 2); ctx.fill();
  }

  function drawObjectiveMarker(ctx, G) {
    if (G.state !== 'playing' || !G.objective) return;
    var p = SC.Terrain.project(G, G.objective.x, G.objective.y, G.objective.z);
    var dist = Math.max(0, Math.round(G.objective.z - G.z));
    var mx, my;
    if (p) {
      mx = Math.max(70, Math.min(W - 70, p.x));
      my = Math.max(96, Math.min(H - 150, p.y));
    } else { mx = W / 2; my = 120; }
    ctx.save();
    ctx.translate(mx, my);
    ctx.rotate(Math.PI / 4);
    ctx.strokeStyle = '#ffd83d'; ctx.lineWidth = 3;
    ctx.strokeRect(-11, -11, 22, 22);
    ctx.restore();
    text(ctx, dist + ' m', mx, my + 36, 14, '#ffd83d', 'center', 800);
  }

  function drawBanner(ctx, G) {
    if (!G.banner || G.time > G.banner.until) return;
    var remain = G.banner.until - G.time;
    var alpha = Math.min(1, remain / 0.5);
    ctx.save();
    ctx.globalAlpha = alpha;
    panel(ctx, W / 2 - 300, 84, 600, 58, 0.66);
    text(ctx, G.banner.title, W / 2, 112, 25, '#ffffff', 'center', 800);
    if (G.banner.sub) text(ctx, G.banner.sub, W / 2, 134, 15, '#bfe3f7', 'center', 600);
    ctx.restore();
  }

  function drawWarnings(ctx, G) {
    var warnings = [];
    if (G.state === 'playing') {
      if (G.stall) warnings.push('STALL — lower the nose, add throttle');
      if (G.phase === 'LANDING' && G.gear < 0.95 && G.alt < 90) warnings.push('GEAR NOT DOWN — press G');
      if (G.phase === 'LANDING' && G.alt < 45 && G.vy < -5.5) warnings.push('SINK RATE — flare gently');
      if (G.phase === 'TAKEOFF' && G.speed > 20 && !G.airborne && G.z > 430) warnings.push('ROTATE — pull up ↑');
    }
    for (var i = 0; i < warnings.length; i++) {
      var y = 158 + i * 40;
      var blink = Math.floor(G.time * 3) % 2 === 0;
      ctx.fillStyle = blink ? 'rgba(190,30,25,0.88)' : 'rgba(140,22,18,0.88)';
      var w = ctx.measureText(warnings[i]).width;
      ctx.font = '800 19px Arial, sans-serif';
      w = ctx.measureText(warnings[i]).width + 44;
      SC.roundRect(ctx, W / 2 - w / 2, y, w, 34, 9); ctx.fill();
      text(ctx, warnings[i], W / 2, y + 23, 19, '#ffffff', 'center', 800);
    }
  }

  function drawTouchControls(ctx, G) {
    if (!G.touchMode || G.state !== 'playing') return;
    var pads = [
      ['left', '◀', 36, H - 210], ['right', '▶', 128, H - 210],
      ['up', '▲', W - 220, H - 300], ['down', '▼', W - 220, H - 210],
      ['thrUp', 'THR+', W - 128, H - 300], ['thrDown', 'THR−', W - 128, H - 210]
    ];
    buttons.touch = {};
    for (var i = 0; i < pads.length; i++) {
      var p = pads[i];
      ctx.fillStyle = 'rgba(7,22,38,0.5)';
      SC.roundRect(ctx, p[2], p[3], 80, 72, 16); ctx.fill();
      ctx.strokeStyle = 'rgba(140,200,240,0.5)'; ctx.stroke();
      text(ctx, p[1], p[2] + 40, p[3] + 45, p[1].length > 1 ? 17 : 26, '#eaf4fc', 'center', 800);
      buttons.touch[p[0]] = { x: p[2], y: p[3], w: 80, h: 72 };
    }
  }

  function bigButton(ctx, id, x, y, w, h, label) {
    var grad = ctx.createLinearGradient(0, y, 0, y + h);
    grad.addColorStop(0, '#ffb340'); grad.addColorStop(1, '#f07f13');
    ctx.fillStyle = grad;
    SC.roundRect(ctx, x, y, w, h, 14); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, label, x + w / 2, y + h / 2 + 9, 24, '#ffffff', 'center', 800);
    buttons[id] = { x: x, y: y, w: w, h: h };
  }

  function drawMenu(ctx, G) {
    panel(ctx, 64, 92, 560, 536, 0.72);
    text(ctx, 'SKY COURIER', 104, 168, 54, '#ffffff', 'left', 800);
    text(ctx, 'A U R O R A   R U N', 106, 204, 21, '#7df0ff', 'left', 700);
    text(ctx, 'Take off, thread all 8 sky rings, gather stars,', 104, 250, 18, '#dff0fa', 'left', 500);
    text(ctx, 'then grease the landing on runway 27.', 104, 276, 18, '#dff0fa', 'left', 500);

    var controls = [
      ['Shift / Ctrl', 'throttle up / down'],
      ['↑ ↓  or  W S', 'pitch — climb / descend'],
      ['← →  or  A D', 'bank and turn'],
      ['G / F', 'landing gear / flaps'],
      ['Space', 'wheel brakes on the ground'],
      ['P / M / R', 'pause / mute / restart']
    ];
    for (var i = 0; i < controls.length; i++) {
      var y = 322 + i * 31;
      ctx.fillStyle = 'rgba(125,240,255,0.14)';
      SC.roundRect(ctx, 104, y - 21, 150, 26, 7); ctx.fill();
      text(ctx, controls[i][0], 179, y - 3, 15, '#bff1ff', 'center', 700);
      text(ctx, controls[i][1], 272, y - 3, 16, '#eaf4fc', 'left', 500);
    }
    text(ctx, 'Mouse drag steers · wheel sets throttle · touch pads appear on mobile.',
      104, 522, 14, '#9fc6e2', 'left', 500);
    bigButton(ctx, 'start', 104, 544, 300, 58, '▶  START FLIGHT');
    if (G.best > 0) text(ctx, 'Best score  ' + G.best.toLocaleString('en-US'), 430, 580, 16, '#ffd83d', 'left', 700);
  }

  function drawPause(ctx) {
    ctx.fillStyle = 'rgba(4,14,26,0.55)';
    ctx.fillRect(0, 0, W, H);
    panel(ctx, W / 2 - 240, H / 2 - 150, 480, 300, 0.85);
    text(ctx, 'PAUSED', W / 2, H / 2 - 78, 42, '#ffffff', 'center', 800);
    text(ctx, 'The sky will wait for you.', W / 2, H / 2 - 40, 17, '#bfe3f7', 'center', 500);
    bigButton(ctx, 'resume', W / 2 - 150, H / 2 - 8, 300, 56, 'RESUME');
    bigButton(ctx, 'restart', W / 2 - 150, H / 2 + 64, 300, 56, 'RESTART FLIGHT');
  }

  function drawResults(ctx, G) {
    ctx.fillStyle = 'rgba(4,14,26,0.45)';
    ctx.fillRect(0, 0, W, H);
    panel(ctx, W / 2 - 320, 96, 640, 528, 0.86);
    var title = G.crashed ? 'FLIGHT ENDED EARLY' : 'MISSION COMPLETE';
    text(ctx, title, W / 2, 166, 38, G.crashed ? '#ff8a7a' : '#ffffff', 'center', 800);
    if (G.resultNote) text(ctx, G.resultNote, W / 2, 200, 17, '#bfe3f7', 'center', 500);

    var rows = [
      ['Takeoff', G.tookOff ? '+500' : '—'],
      ['Rings  ' + G.ringsHit + ' / ' + SC.COURSE.ringCount, '+' + (G.ringsHit * 1000)],
      ['Stars  ' + G.starsTaken, '+' + (G.starsTaken * 150)],
      ['Landing', G.landingScore > 0 ? '+' + G.landingScore : '—'],
      ['Time bonus', G.timeBonus > 0 ? '+' + G.timeBonus : '—']
    ];
    for (var i = 0; i < rows.length; i++) {
      var y = 252 + i * 40;
      text(ctx, rows[i][0], W / 2 - 240, y, 19, '#eaf4fc', 'left', 600);
      text(ctx, rows[i][1], W / 2 + 240, y, 19, '#ffd83d', 'right', 700);
    }
    ctx.strokeStyle = 'rgba(140,200,240,0.4)';
    ctx.beginPath(); ctx.moveTo(W / 2 - 240, 462); ctx.lineTo(W / 2 + 240, 462); ctx.stroke();
    text(ctx, 'TOTAL', W / 2 - 240, 502, 21, '#ffffff', 'left', 800);
    text(ctx, G.score.toLocaleString('en-US'), W / 2 + 240, 502, 30, '#ffd83d', 'right', 800);
    if (G.grade) {
      ctx.fillStyle = '#ffd83d';
      ctx.beginPath(); ctx.arc(W / 2 + 252, 150, 34, 0, Math.PI * 2); ctx.fill();
      text(ctx, G.grade, W / 2 + 252, 164, 36, '#5c3d00', 'center', 800);
    }
    bigButton(ctx, 'again', W / 2 - 160, 532, 320, 58, '↻  FLY AGAIN');
  }

  function drawHUD(ctx, G) {
    drawCompass(ctx, G);
    drawMissionCard(ctx, G);
    drawScoreCard(ctx, G);
    gauge(ctx, 104, H - 104, 86, G.speed * 1.944, 0, 180, 'AIRSPEED', 'kt',
      [0, 40, 80, 120, 160], 165);
    gauge(ctx, 292, H - 104, 86, G.alt * 3.281, 0, 1000, 'ALTITUDE', 'ft',
      [0, 250, 500, 750, 1000]);
    drawThrottleAndSystems(ctx, G);
    drawFlightPathMarker(ctx, G);
    drawObjectiveMarker(ctx, G);
    drawBanner(ctx, G);
    drawWarnings(ctx, G);
    drawTouchControls(ctx, G);
    text(ctx, SC.Audio.isMuted() ? 'M · sound off' : 'M · sound on',
      W - 36, H - 16, 13, 'rgba(220,240,252,0.75)', 'right', 600);
  }

  SC.HUD = {
    draw: drawHUD,
    drawMenu: drawMenu,
    drawPause: drawPause,
    drawResults: drawResults
  };
})();
