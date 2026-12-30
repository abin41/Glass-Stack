/* Glass Stack — synthesized sound effects (WebAudio, no audio assets) and shard bursts.
   Classic script, loaded in order from index.html — shares global scope
   with the other js/ files (no modules, so file:// works too). */
"use strict";

/* ---------- sound (synth, no assets) ---------- */
function ensureAudio() {
  if (muted) return;
  if (!audio) {
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audio = new AC();
    } catch (e) { audio = null; }
  }
  // browsers suspend audio after calls / backgrounding: resume on
  // every user-gesture entry point, not only at creation
  if (audio && audio.state === "suspended") {
    var p = audio.resume();
    if (p && p.catch) p.catch(function () {});
  }
}
function tone(freq, dur, type, gain, slideTo, delay) {
  if (!audio || muted) return;
  var t = audio.currentTime + (delay || 0);
  var osc = audio.createOscillator();
  var g = audio.createGain();
  osc.type = type || "sine";
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t + dur);
  g.gain.setValueAtTime(gain || 0.12, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(audio.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}
function noiseBurst(dur, filterFreq, gain, type) {
  if (!audio || muted) return;
  var t = audio.currentTime;
  var len = Math.max(1, Math.floor(audio.sampleRate * dur));
  var buffer = audio.createBuffer(1, len, audio.sampleRate);
  var data = buffer.getChannelData(0);
  for (var i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  var src = audio.createBufferSource();
  src.buffer = buffer;
  var filter = audio.createBiquadFilter();
  filter.type = type || "highpass";
  filter.frequency.value = filterFreq;
  var g = audio.createGain();
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(filter).connect(g).connect(audio.destination);
  src.start(t);
}
function buzz(pattern) {
  if (navigator.vibrate) { try { navigator.vibrate(pattern); } catch (e) {} }
}

/* ---------- effects ---------- */
function burstShards(screenX, screenY, hue, count, power) {
  for (var i = 0; i < count; i++) {
    var angle = Math.random() * Math.PI * 2;
    var speed = (0.35 + Math.random() * 0.9) * (power || 260);
    shards.push({
      x: screenX + (Math.random() - 0.5) * 26,
      y: screenY + (Math.random() - 0.5) * 10,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed * 0.55 - 130,
      size: 3 + Math.random() * 8,
      rot: Math.random() * Math.PI * 2,
      vr: (Math.random() - 0.5) * 14,
      hue: hue + (Math.random() - 0.5) * 36,
      life: 0,
      ttl: 0.65 + Math.random() * 0.55
    });
  }
  if (shards.length > 320) shards.splice(0, shards.length - 320);
}

