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
var noiseBuffer = null;
function noiseBurst(dur, filterFreq, gain, type) {
  if (!audio || muted) return;
  var t = audio.currentTime;
  if (!noiseBuffer) {
    var len = Math.floor(audio.sampleRate * 0.5);
    noiseBuffer = audio.createBuffer(1, len, audio.sampleRate);
    var data = noiseBuffer.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  }
  var src = audio.createBufferSource();
  src.buffer = noiseBuffer;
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
var shardPool = [];
function burstShards(screenX, screenY, hue, count, power) {
  if (PERF) count = Math.max(4, Math.round(count * 0.45));
  var shardCap = PERF ? 110 : 320;
  for (var i = 0; i < count && shards.length < shardCap; i++) {
    var angle = Math.random() * Math.PI * 2;
    var speed = (0.35 + Math.random() * 0.9) * (power || 260);
    var sh = shardPool.pop() || {};
    sh.x = screenX + (Math.random() - 0.5) * 26;
    sh.y = screenY + (Math.random() - 0.5) * 10;
    sh.vx = Math.cos(angle) * speed;
    sh.vy = Math.sin(angle) * speed * 0.55 - 130;
    sh.size = 3 + Math.random() * 8;
    sh.rot = Math.random() * Math.PI * 2;
    sh.vr = (Math.random() - 0.5) * 14;
    sh.hue = hue + (Math.random() - 0.5) * 36;
    sh.life = 0;
    sh.ttl = 0.65 + Math.random() * 0.55;
    shards.push(sh);
  }
}
