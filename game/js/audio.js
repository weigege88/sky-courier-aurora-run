/*
 * audio.js — all sound is synthesised with WebAudio.
 * No audio files, no network requests: engine hum, wind, chimes,
 * warnings and the touchdown thump are generated from oscillators
 * and filtered noise. Audio starts only after a user gesture.
 */
(function () {
  'use strict';
  var SC = window.SkyCourier = window.SkyCourier || {};

  var ctx = null, master = null, engineOsc = null, engineGain = null;
  var windSrc = null, windGain = null, muted = false;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.55;
    master.connect(ctx.destination);

    // Engine: a low sawtooth through a low-pass filter. Pitch and
    // volume follow the throttle in update().
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 55;
    var engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 420;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(engineFilter).connect(engineGain).connect(master);
    engineOsc.start();

    // Wind: looping white noise through a band-pass filter.
    var len = ctx.sampleRate * 2;
    var buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = buffer.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    windSrc = ctx.createBufferSource();
    windSrc.buffer = buffer;
    windSrc.loop = true;
    var windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 700;
    windGain = ctx.createGain();
    windGain.gain.value = 0;
    windSrc.connect(windFilter).connect(windGain).connect(master);
    windSrc.start();
    return true;
  }

  function tone(freq, dur, type, vol, slideTo, delay) {
    if (!ctx || muted) return;
    var t = ctx.currentTime + (delay || 0);
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    gain.gain.setValueAtTime(vol || 0.18, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain).connect(master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  SC.Audio = {
    unlock: function () { ensure(); },
    toggleMute: function () {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.55;
      return muted;
    },
    isMuted: function () { return muted; },
    // Called every frame while flying; cheap parameter ramps only.
    update: function (throttle, speed, airborne) {
      if (!ctx) return;
      var t = ctx.currentTime;
      engineOsc.frequency.setTargetAtTime(52 + throttle * 95 + speed * 0.35, t, 0.08);
      engineGain.gain.setTargetAtTime(0.015 + throttle * 0.075, t, 0.1);
      windGain.gain.setTargetAtTime(airborne ? Math.min(0.09, speed * 0.0011) : 0.008, t, 0.15);
    },
    quiet: function () {
      if (!ctx) return;
      var t = ctx.currentTime;
      engineGain.gain.setTargetAtTime(0.0, t, 0.1);
      windGain.gain.setTargetAtTime(0.0, t, 0.1);
    },
    click: function () { tone(660, 0.07, 'triangle', 0.15); },
    star: function () { tone(1180, 0.12, 'sine', 0.16, 1760); },
    ring: function () {
      tone(784, 0.14, 'triangle', 0.2);
      tone(988, 0.14, 'triangle', 0.2, null, 0.09);
      tone(1319, 0.22, 'triangle', 0.22, null, 0.18);
    },
    miss: function () { tone(330, 0.25, 'sawtooth', 0.08, 220); },
    warning: function () { tone(980, 0.11, 'square', 0.07); },
    gear: function () { tone(180, 0.18, 'triangle', 0.2, 120); },
    thump: function (hard) {
      tone(hard ? 62 : 84, 0.28, 'sine', 0.5, 38);
      tone(140, 0.1, 'triangle', 0.18, 70);
    },
    crash: function () {
      tone(90, 0.7, 'sawtooth', 0.35, 32);
      tone(55, 0.9, 'sine', 0.5, 26, 0.03);
    },
    fanfare: function () {
      var notes = [523, 659, 784, 1047];
      for (var i = 0; i < notes.length; i++) tone(notes[i], 0.3, 'triangle', 0.2, null, i * 0.13);
    }
  };
})();
