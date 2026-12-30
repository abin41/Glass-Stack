/* Glass Stack — procedural world: seeded environment generation for the 7 places,
   task definitions, resize/projection, slab spawn/reset and HUD updates.
   Classic script, loaded in order from index.html — shares global scope
   with the other js/ files (no modules, so file:// works too). */
"use strict";

/* ---------- procedural modeling: seeded RNG, generated environment, glass texture ---------- */
function mulberry32(seed) {
  var a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    var t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hashSeed(text) {
  var h = 2166136261;
  for (var i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
/* ---------- procedural places: each shop place is a generated location,
   not a tint. Seeded per place+level, so a place keeps its identity while
   its layout reshuffles between levels. Layers back to front: sky + sun/moon,
   clouds/stars, far landmark ridge, fog, near ridge, ground/water, terrain
   mound, mirror platform, flanking props with soft shadows, the tower,
   foreground silhouettes and ambient particles. Far layers parallax slower
   than the ground as the camera climbs, which is what sells the depth. */
var SCENES = {
  sky: {
    sky: ["#4fa8ec", "#9fd8ff", "#e6f6ff"], fog: "205,238,255", far: "#7fb2d9", near: "#4f8fc0",
    groundFar: ["#e2f5ff", "#b5e0f2"], ground: "#8fd694", ground2: "#5dbb72", cliff: "#8a7460", cliff2: "#65543f",
    leaf: "#2f9e57", leaf2: "#7ed957", trunk: "#7a5230", rock: "#a8bfd0", accent: "#ff8fb2",
    sun: { x: 0.86, y: 0.27, r: 0.055, color: "#fff6c8", glow: "255,226,130" },
    clouds: 8, cloud: "255,255,255", cloudAlpha: 0.78, stars: 0, critter: "bird", critters: 5,
    particles: [["pollen", 22], ["spark", 10]], particleColor: "255,252,215", rays: 0.1, cloudSea: true
  },
  skyNight: {
    sky: ["#070d26", "#16245c", "#33498c"], fog: "90,120,200", far: "#22335e", near: "#141f42",
    groundFar: ["#1e2e63", "#101c42"], ground: "#2f6b4c", ground2: "#1f4d36", cliff: "#4a3f38", cliff2: "#332a26",
    leaf: "#1f6b45", leaf2: "#3a9e66", trunk: "#4a3423", rock: "#5a708c", accent: "#ffd166",
    moon: { x: 0.13, y: 0.25, r: 0.05 },
    clouds: 4, cloud: "120,140,200", cloudAlpha: 0.35, stars: 110, critter: "bird", critters: 0,
    particles: [["spark", 26]], particleColor: "210,228,255", rays: 0, cloudSea: true
  },
  sunset: {
    sky: ["#3d2a6e", "#c94f7c", "#ff9e64", "#ffd9a0"], fog: "255,180,140", far: "#8a4a72", near: "#5d3358",
    groundFar: ["#ff9e7a", "#6e447e"], ground: "#f2c98a", ground2: "#dfa05e", cliff: "#9a6650", cliff2: "#6e4636",
    leaf: "#1f7a4d", leaf2: "#35a866", trunk: "#6b4232", rock: "#7a5a66", accent: "#ff5d73",
    sun: { x: 0.72, y: 0.47, r: 0.085, color: "#ffe9b0", glow: "255,170,90" },
    clouds: 5, cloud: "255,190,170", cloudAlpha: 0.55, stars: 0, critter: "bird", critters: 6,
    particles: [["ember", 20], ["dust", 12]], particleColor: "255,205,150", rays: 0.06, water: true
  },
  mint: {
    sky: ["#5fc9bd", "#b8f0d8", "#f2ffe8"], fog: "200,245,220", far: "#7fc48e", near: "#4d9e66",
    groundFar: ["#a8e6a0", "#6cc46e"], ground: "#7ed957", ground2: "#4fae4a", cliff: "#8a7460", cliff2: "#65543f",
    leaf: "#2e9e57", leaf2: "#8fe388", trunk: "#7a5230", rock: "#a9b8a4", accent: "#ff8fb2",
    sun: { x: 0.12, y: 0.26, r: 0.052, color: "#fff8cc", glow: "255,240,160" },
    clouds: 6, cloud: "255,255,255", cloudAlpha: 0.85, stars: 0, critter: "bird", critters: 4,
    particles: [["pollen", 20], ["butterfly", 5]], particleColor: "255,255,220", rays: 0.08
  },
  sakura: {
    sky: ["#8fb4e8", "#ffc9de", "#fff0f5"], fog: "255,214,232", far: "#7a8fc4", near: "#b07ba6",
    groundFar: ["#c8e6b8", "#93c98a"], ground: "#a5d69a", ground2: "#74b86e", cliff: "#8a7460", cliff2: "#65543f",
    leaf: "#f2a7c3", leaf2: "#ffd1e3", trunk: "#4a3230", rock: "#9aa4b4", accent: "#d9382e",
    sun: { x: 0.86, y: 0.25, r: 0.058, color: "#fff2e0", glow: "255,205,190" },
    clouds: 5, cloud: "255,240,246", cloudAlpha: 0.8, stars: 0, critter: "bird", critters: 3,
    particles: [["petal", 40]], particleColor: "255,205,226", rays: 0.05, fuji: true
  },
  ocean: {
    sky: ["#1d86a8", "#0a4a6e", "#04263e"], fog: "60,160,190", far: "#0d4266", near: "#062a42",
    groundFar: ["#3d7a72", "#173f42"], ground: "#8aa88a", ground2: "#5d8474", cliff: "#2e5a5e", cliff2: "#1c3d42",
    leaf: "#1f9e7a", leaf2: "#3fd0a0", trunk: "#14524a", rock: "#2e5a6e", accent: "#ff7a8a",
    clouds: 0, cloud: "255,255,255", cloudAlpha: 0, stars: 0, critter: "fish", critters: 7,
    particles: [["bubble", 30], ["spark", 16]], particleColor: "190,240,255", rays: 0.16, seabed: true
  },
  golden: {
    sky: ["#c96a7e", "#f7a85c", "#ffe3a8"], fog: "255,205,150", far: "#cf8f52", near: "#a86a38",
    groundFar: ["#eec96e", "#c9973f"], ground: "#e8c46a", ground2: "#c99a3f", cliff: "#9a6a42", cliff2: "#6e4a2c",
    leaf: "#b8772e", leaf2: "#e0a83e", trunk: "#6b4232", rock: "#a8845e", accent: "#fff3c7",
    sun: { x: 0.2, y: 0.3, r: 0.075, color: "#fff0b8", glow: "255,190,90" },
    clouds: 4, cloud: "255,220,190", cloudAlpha: 0.6, stars: 0, critter: "bird", critters: 6,
    particles: [["dust", 26], ["leaf", 10]], particleColor: "255,225,170", rays: 0.09
  },
  midnight: {
    sky: ["#04060f", "#121a3d", "#2a1a4d"], fog: "90,80,180", far: "#1a2247", near: "#0b1026",
    groundFar: ["#232c52", "#10162e"], ground: "#26305a", ground2: "#161e3d", cliff: "#141a33", cliff2: "#0a0e20",
    leaf: "#1c3a34", leaf2: "#2a5a4c", trunk: "#2a2438", rock: "#2a3358", accent: "#ff4fd8",
    moon: { x: 0.12, y: 0.24, r: 0.047 },
    clouds: 3, cloud: "90,100,170", cloudAlpha: 0.3, stars: 130, critter: "none", critters: 0,
    particles: [["rain", 64], ["spark", 14]], particleColor: "170,200,255", rays: 0, city: true
  }
};
var darkMq = window.matchMedia("(prefers-color-scheme: dark)");
var scene = SCENES.sky;
var envProps = [], envParticles = [];
var envClouds = [], envStars = [], envCritters = [], envSpeckles = [], envWaves = [];
var farProfile = [], nearProfile = [], farBuildings = [], nearBuildings = [], terrainEdge = [];
var lowQuality = PERF, frameEma = 16.7, qualityTimer = 0, frameNow = 0;
/* adaptive quality tiers: 0 high, 1 medium, 2 low. The loop measures
   real render cost and steps down (DPR, reflection, particles) if the
   phone struggles, back up only after sustained headroom. */
var quality = MIN_QUALITY, renderEma = 6, qualityGoodChecks = 0, qualityBadChecks = 0;
var qualityCooldown = 0, frameCount = 0, qualityWarmup = 2;
// fixed-size sample rings (no per-frame allocation) for p50/p95 reporting
var renderSamples = new Float32Array(240), frameSamples = new Float32Array(240);
var sampleIdx = 0, sampleCount = 0;
function sampleP(samples, n, q) {
  if (!n) return 0;
  var copy = Array.prototype.slice.call(samples.subarray(0, n)).sort(function (a, b) { return a - b; });
  return Math.round(copy[Math.min(n - 1, Math.floor(q * n))] * 10) / 10;
}
var envGen = 0, spriteMode = false, spriteBudget = 0;
var backdropCache = null, backdropKey = "";
var terrainCache = null, terrainKey = "";
var fogSprite = null, fogSpriteKey = "";
var shadowSprite = null;
var glowSprites = {};
window.__glassPerf = { profile: PERF ? (IS_WEBVIEW ? "webview" : "perf") : "full", quality: MIN_QUALITY, dpr: 1, renderMs: 0, frameMs: 16.7, fps: 60, renderP50: 0, renderP95: 0, frameP50: 0, frameP95: 0, samples: 0 };
var noisePattern = null;

function makeProfile(rng, n, base, amp, jagged) {
  var pts = [], v = base + rng() * amp * 0.5, i;
  for (i = 0; i < n; i++) {
    v += (rng() - 0.5) * amp * (jagged ? 1.5 : 0.62);
    v = Math.max(base * 0.35, Math.min(base + amp, v));
    pts.push(v);
  }
  if (!jagged) {
    for (var pass = 0; pass < 2; pass++) {
      var sm = pts.slice();
      for (i = 1; i < n - 1; i++) sm[i] = (pts[i - 1] + pts[i] * 2 + pts[i + 1]) / 4;
      pts = sm;
    }
  }
  return pts;
}
function makeBuildings(rng, count, maxH) {
  var list = [], x = -0.04;
  while (list.length < count && x < 1.05) {
    var w = 0.055 + rng() * 0.085;
    var h = (0.35 + rng() * 0.65) * maxH;
    var cols = Math.max(2, Math.round(w * 46)), rows = Math.max(3, Math.round(h * 30));
    var wins = [];
    for (var r = 0; r < rows; r++) for (var c = 0; c < cols; c++) {
      if (rng() < 0.42) wins.push([c / cols, r / rows, rng()]);
    }
    list.push({ x: x, w: w, h: h, wins: wins, cols: cols, rows: rows, antenna: rng() < 0.4, phase: rng() * 6.28 });
    x += w + 0.008 + rng() * 0.03;
  }
  return list;
}
function propParts(kind, rng) {
  var parts = [], i, a;
  if (kind === "leafTree" || kind === "sakuraTree" || kind === "bush") {
    var n = kind === "bush" ? 6 : 8;
    for (i = 0; i < n; i++) {
      a = (i / n) * Math.PI * 2 + rng() * 0.7;
      parts.push([Math.cos(a) * (0.16 + rng() * 0.24), -0.78 + Math.sin(a) * 0.2 + (rng() - 0.5) * 0.14, 0.24 + rng() * 0.2]);
    }
    parts.push([0, -0.92, 0.34 + rng() * 0.12]);
  } else if (kind === "palm") {
    for (i = 0; i < 8; i++) parts.push([(i / 8) * Math.PI * 2 + rng() * 0.5, 0.55 + rng() * 0.4, rng()]);
  } else if (kind === "coral") {
    for (i = 0; i < 7; i++) parts.push([(rng() - 0.5) * 0.5, 0.4 + rng() * 0.55, (rng() - 0.5) * 0.9, rng()]);
  } else if (kind === "kelp") {
    for (i = 0; i < 5; i++) parts.push([(i - 2) * 0.13 + (rng() - 0.5) * 0.06, 0.7 + rng() * 0.6, rng() * 6.28]);
  } else if (kind === "flowers" || kind === "anemone") {
    for (i = 0; i < 11; i++) parts.push([(rng() - 0.5) * 0.85, -rng() * 0.3, 0.035 + rng() * 0.045, rng()]);
  } else if (kind === "wheat" || kind === "grass") {
    for (i = 0; i < 13; i++) parts.push([(rng() - 0.5) * 0.8, 0.42 + rng() * 0.4, (rng() - 0.5) * 0.5]);
  } else if (kind === "building") {
    var cols = 3 + Math.floor(rng() * 2), rows = 6 + Math.floor(rng() * 4);
    for (var r = 0; r < rows; r++) for (var c = 0; c < cols; c++) {
      if (rng() < 0.5) parts.push([c / cols, r / rows, rng()]);
    }
    parts.push([cols, rows, -1]);
  }
  return parts;
}
function addProp(list, kind, side, mag, s, scale, rng) {
  list.push({
    kind: kind, side: side, mag: mag, s: s, scale: scale,
    phase: rng() * Math.PI * 2, flip: rng() < 0.5 ? -1 : 1,
    seed: (rng() * 1e9) >>> 0, hueOff: (rng() - 0.5) * 60,
    parts: propParts(kind, rng)
  });
}
function scatterProps(list, kind, count, scaleMin, scaleMax, sMin, sMax, rng, magMin) {
  var lo = magMin == null ? 0.14 : magMin;
  for (var i = 0; i < count; i++) {
    var side = i % 2 === 0 ? -1 : 1;
    // keep props composed: clear of the tower and spaced from each
    // other instead of dumped on top of trees and landmarks
    var mag = 0, s = 0, ok = false;
    for (var attempt = 0; attempt < 9 && !ok; attempt++) {
      mag = lo + rng() * (0.97 - lo);
      s = sMin + rng() * (sMax - sMin);
      ok = true;
      for (var j = 0; j < list.length; j++) {
        var q = list[j];
        if (q.side !== side) continue;
        if (Math.abs(q.mag - mag) < 0.17 && Math.abs(q.s - s) < 0.62) { ok = false; break; }
      }
    }
    if (!ok) continue;
    addProp(list, kind, side, mag, s,
      scaleMin + rng() * (scaleMax - scaleMin), rng);
  }
}
var envKey = "";
function generateEnvironment() {
  var key = scenePlace + "|" + (darkMq.matches ? "d" : "l");
  if (envKey === key && envProps.length) return;
  envKey = key;
  envGen++;
  scene = scenePlace === "sky" && darkMq.matches ? SCENES.skyNight : (SCENES[scenePlace] || SCENES.sky);
  var rng = mulberry32(hashSeed(scenePlace + "|place"));
  var i, landmarkSide = rng() < 0.5 ? -1 : 1;

  farProfile = makeProfile(rng, 26, 0.42, 0.5, false);
  nearProfile = makeProfile(rng, 24, 0.3, 0.42, false);
  farBuildings = scene.city ? makeBuildings(rng, 22, 0.62) : [];
  nearBuildings = scene.city ? makeBuildings(rng, 16, 0.46) : [];

  envClouds = [];
  for (i = 0; i < scene.clouds; i++) {
    var puffs = [];
    for (var p = 0; p < 5; p++) puffs.push([(p - 2) * 0.34 + (rng() - 0.5) * 0.16, (rng() - 0.5) * 0.22, 0.3 + rng() * 0.34]);
    envClouds.push({ x: rng(), y: 0.06 + rng() * 0.4, scale: 0.6 + rng() * 1.1, speed: 0.004 + rng() * 0.008, alpha: 0.55 + rng() * 0.45, puffs: puffs });
  }
  envStars = [];
  for (i = 0; i < scene.stars; i++) {
    envStars.push({ x: rng(), y: rng() * 0.62, r: 0.6 + rng() * 1.5, phase: rng() * 6.28 });
  }
  envCritters = [];
  for (i = 0; i < scene.critters; i++) {
    envCritters.push({
      x: rng(), y: scene.critter === "fish" ? 0.24 + rng() * 0.42 : 0.12 + rng() * 0.3,
      scale: 0.6 + rng() * 0.9, speed: (0.012 + rng() * 0.02) * (rng() < 0.5 ? -1 : 1),
      phase: rng() * 6.28
    });
  }
  envParticles = [];
  scene.particles.forEach(function (spec) {
    for (var k = 0; k < spec[1]; k++) {
      envParticles.push({
        type: spec[0], x: rng(), y: rng(), r: 0.7 + rng() * 1.8,
        phase: rng() * 6.28, rot: rng() * 6.28,
        speed: 0.014 + rng() * 0.03, drift: (rng() - 0.5) * 0.02, hueOff: rng()
      });
    }
  });
  terrainEdge = [];
  for (i = 0; i < 30; i++) terrainEdge.push(0.9 + rng() * 0.17);
  envSpeckles = [];
  for (i = 0; i < 90; i++) {
    var ang = rng() * Math.PI * 2, rad = Math.sqrt(rng());
    envSpeckles.push({ u: Math.cos(ang) * rad, v: Math.sin(ang) * rad, r: 1 + rng() * 2.6, k: rng() });
  }
  envWaves = [];
  for (i = 0; i < 46; i++) envWaves.push({ x: rng(), y: rng(), len: 0.02 + rng() * 0.06, phase: rng() * 6.28 });

  envProps = [];
  if (scenePlace === "sky") {
    scatterProps(envProps, "pine", 4, 0.8, 1.3, -3.2, 0.2, rng);
    scatterProps(envProps, "leafTree", 2, 0.9, 1.25, -2.8, -0.6, rng);
    scatterProps(envProps, "bush", 3, 0.55, 0.85, -2.2, 0.7, rng);
    scatterProps(envProps, "flowers", 3, 0.6, 0.9, -1.6, 0.9, rng);
    scatterProps(envProps, "grass", 3, 0.6, 0.9, -1.8, 0.9, rng);
  } else if (scenePlace === "sunset") {
    addProp(envProps, "lighthouse", landmarkSide, 0.55, -2.7, 1.5, rng);
    scatterProps(envProps, "palm", 5, 1.0, 1.65, -3.1, 0.3, rng);
    scatterProps(envProps, "grass", 5, 0.6, 0.95, -1.8, 0.9, rng);
    scatterProps(envProps, "flowers", 2, 0.55, 0.8, -1.6, 0.9, rng);
    scatterProps(envProps, "bush", 2, 0.55, 0.8, -2.0, 0.4, rng);
  } else if (scenePlace === "mint") {
    addProp(envProps, "cottage", landmarkSide, 0.55, -2.8, 1.25, rng);
    scatterProps(envProps, "leafTree", 4, 0.85, 1.3, -3.2, 0.1, rng);
    scatterProps(envProps, "bush", 3, 0.55, 0.9, -2.2, 0.7, rng);
    scatterProps(envProps, "flowers", 4, 0.6, 0.95, -1.6, 0.9, rng);
    scatterProps(envProps, "mushroom", 3, 0.4, 0.65, -1.4, 0.8, rng);
    scatterProps(envProps, "fence", 2, 0.8, 1.0, -2.4, -1.2, rng, 0.35);
    scatterProps(envProps, "grass", 3, 0.6, 0.9, -1.8, 0.9, rng);
  } else if (scenePlace === "sakura") {
    addProp(envProps, "torii", landmarkSide, 0.52, -2.6, 1.35, rng);
    scatterProps(envProps, "sakuraTree", 4, 0.9, 1.35, -3.2, 0.2, rng);
    scatterProps(envProps, "lantern", 3, 0.55, 0.8, -2.0, 0.7, rng);
    scatterProps(envProps, "bush", 3, 0.55, 0.85, -2.2, 0.6, rng);
    scatterProps(envProps, "flowers", 3, 0.6, 0.9, -1.6, 0.9, rng);
    scatterProps(envProps, "pine", 2, 0.9, 1.3, -3.4, -1.6, rng, 0.4);
  } else if (scenePlace === "ocean") {
    addProp(envProps, "coral", landmarkSide, 0.58, -2.9, 1.6, rng);
    scatterProps(envProps, "coral", 5, 0.7, 1.2, -2.8, 0.6, rng);
    scatterProps(envProps, "kelp", 5, 0.9, 1.6, -3.3, 0.3, rng);
    scatterProps(envProps, "anemone", 4, 0.55, 0.85, -1.6, 0.9, rng);
    scatterProps(envProps, "shell", 4, 0.35, 0.6, -1.2, 0.9, rng);
  } else if (scenePlace === "golden") {
    addProp(envProps, "windmill", landmarkSide, 0.5, -2.8, 1.55, rng);
    scatterProps(envProps, "leafTree", 4, 0.85, 1.25, -3.2, 0.0, rng);
    scatterProps(envProps, "wheat", 5, 0.7, 1.05, -1.9, 0.9, rng);
    scatterProps(envProps, "hay", 3, 0.6, 0.9, -2.4, 0.5, rng);
    scatterProps(envProps, "fence", 2, 0.8, 1.0, -2.5, -1.3, rng, 0.35);
    scatterProps(envProps, "bush", 2, 0.55, 0.8, -2.0, 0.4, rng);
  } else if (scenePlace === "midnight") {
    addProp(envProps, "building", landmarkSide, 0.62, -2.9, 1.9, rng);
    addProp(envProps, "building", -landmarkSide, 0.92, -3.4, 1.55, rng);
    addProp(envProps, "building", landmarkSide, 0.55, -3.7, 1.3, rng);
    scatterProps(envProps, "lamp", 4, 0.85, 1.15, -2.2, 0.7, rng);
    scatterProps(envProps, "lamp", 2, 0.85, 1.1, -2.4, -0.8, rng, 0.3);
    scatterProps(envProps, "bush", 3, 0.5, 0.75, -1.6, 0.8, rng);
  }
  envProps.sort(function (a, b) { return a.s - b.s; });

}
if (darkMq.addEventListener) {
  darkMq.addEventListener("change", function () {
    if (scenePlace === "sky") generateEnvironment();
  });
}
function getNoisePattern() {
  if (noisePattern) return noisePattern;
  var tile = document.createElement("canvas");
  tile.width = tile.height = 96;
  var tctx = tile.getContext("2d");
  var rng = mulberry32(987654321);
  for (var i = 0; i < 420; i++) {
    tctx.fillStyle = "rgba(255,255,255," + (0.05 + rng() * 0.16) + ")";
    tctx.beginPath();
    tctx.arc(rng() * 96, rng() * 96, 0.4 + rng() * 1.1, 0, Math.PI * 2);
    tctx.fill();
  }
  for (var j = 0; j < 26; j++) {
    tctx.strokeStyle = "rgba(255,255,255," + (0.04 + rng() * 0.08) + ")";
    tctx.lineWidth = 0.7;
    var x = rng() * 96, y = rng() * 96;
    tctx.beginPath();
    tctx.moveTo(x, y);
    tctx.lineTo(x + 8 + rng() * 22, y + (rng() - 0.5) * 7);
    tctx.stroke();
  }
  noisePattern = ctx.createPattern(tile, "repeat");
  return noisePattern;
}

var TASK_TYPE_ORDER = ["height", "perfectRun", "combo", "steady", "needle", "total", "perfectTotal", "levelClear", "stars", "coinsEarn"];
function taskMetric(type) {
  if (type === "height") return best;
  if (type === "perfectRun") return maxPerfectsRun;
  if (type === "combo") return bestComboSession;
  if (type === "steady") return maxSteady;
  if (type === "needle") return needleCount;
  if (type === "total") return totalStacked;
  if (type === "perfectTotal") return totalPerfects;
  if (type === "levelClear") return levelsClearedTotal;
  if (type === "stars") return starsEarnedTotal;
  return coinsEarnedTotal;
}
function makeTask(type) {
  var tier = taskTier[type] || 0;
  var base = taskMetric(type);
  var t = { uid: ++taskSeq, type: type, baseline: base, absolute: false };
  if (type === "height") {
    t.target = base < 5 ? 5 : base + 3 + Math.min(7, tier);
    t.name = ["First Steps", "Rising Tower", "Skyline", "Glass Master", "Cloud Piercer", "Stratosphere"][Math.min(tier, 5)];
    t.desc = "Stack " + t.target + " slabs in one run";
    t.reward = 10 + tier * 3; t.absolute = true;
  } else if (type === "perfectRun") {
    t.target = base + (tier === 0 && base < 3 ? 3 - base : 2);
    t.name = "Sharp Eye";
    t.desc = "Land " + t.target + " perfect drops in one run";
    t.reward = 12 + tier * 3; t.absolute = true;
  } else if (type === "combo") {
    t.target = base + (tier === 0 && base < 3 ? 3 - base : 1);
    t.name = tier === 0 ? "Perfect Streak" : "Flawless ×" + t.target;
    t.desc = "Reach a ×" + t.target + " perfect combo";
    t.reward = 12 + t.target * 2; t.absolute = true;
  } else if (type === "steady") {
    t.target = base + (tier === 0 && base < 5 ? 5 - base : 2);
    t.name = "Steady Hands";
    t.desc = "Land " + t.target + " slabs in a row keeping at least 85% of each slab";
    t.reward = 15 + tier * 3; t.absolute = true;
  } else if (type === "needle") {
    t.target = base + 1;
    t.name = "Thread the Needle";
    t.desc = "Survive a drop with under 30% of the slab left";
    t.reward = 18 + tier * 3;
  } else if (type === "total") {
    var addTotal = 20 + tier * 10;
    t.target = base + addTotal;
    t.name = "Master Builder";
    t.desc = "Stack " + addTotal + " more slabs in total";
    t.reward = 12 + tier * 2;
  } else if (type === "perfectTotal") {
    var addPerfect = 8 + tier * 4;
    t.target = base + addPerfect;
    t.name = "Crystal Touch";
    t.desc = "Land " + addPerfect + " more perfect drops in total";
    t.reward = 14 + tier * 2;
  } else if (type === "levelClear") {
    var addLevels = tier === 0 ? 1 : 2;
    t.target = base + addLevels;
    t.name = "Level Hunter";
    t.desc = addLevels === 1 ? "Clear any level" : "Clear " + addLevels + " more levels";
    t.reward = 15 + tier * 3;
  } else if (type === "stars") {
    var addStars = 3 + tier * 2;
    t.target = base + addStars;
    t.name = "Star Collector";
    t.desc = "Earn " + addStars + " more stars from levels";
    t.reward = 16 + tier * 3;
  } else {
    var addCoins = 40 + tier * 20;
    t.target = base + addCoins;
    t.name = "Coin Rush";
    t.desc = "Earn " + addCoins + " coins from tasks";
    t.reward = 10 + tier * 3;
  }
  t.reward = Math.min(40, Math.round(t.reward));
  return t;
}
function nextTaskType(afterType) {
  var start = TASK_TYPE_ORDER.indexOf(afterType);
  for (var k = 1; k <= TASK_TYPE_ORDER.length; k++) {
    var cand = TASK_TYPE_ORDER[(start + k) % TASK_TYPE_ORDER.length];
    var taken = false;
    for (var i = 0; i < activeTasks.length; i++) if (activeTasks[i].type === cand) taken = true;
    if (!taken) return cand;
  }
  return TASK_TYPE_ORDER[(start + 1) % TASK_TYPE_ORDER.length];
}
["height", "perfectRun", "combo", "steady", "needle", "total"].forEach(function (type) {
  activeTasks.push(makeTask(type));
});

function hueFor(level) {
  return paletteHue(level);
}

function resize() {
  W = stage.clientWidth;
  H = stage.clientHeight;
  /* perf profile: canvas at CSS resolution (DPR 1, 0.85 in the
     emergency tier) — on a 1080p phone that is ~3x fewer pixels
     than the old 1.75 cap, while the DOM HUD stays crisp */
  var dprCap = PERF ? (quality >= 3 ? 0.85 : 1)
    : quality === 0 ? 1.6 : quality === 1 ? 1.3 : quality === 2 ? 1.1 : 0.9;
  DPR = Math.min(window.devicePixelRatio || 1, dprCap);
  // pixel budget: big desktop/retina screens don't need a 4Mpx canvas
  var budgetDpr = Math.sqrt((PERF ? 420000 : 1400000) / Math.max(1, W * H));
  if (DPR > budgetDpr) DPR = Math.max(PERF ? 0.8 : 1, budgetDpr);
  window.__glassPerf.dpr = Math.round(DPR * 100) / 100;
  window.__glassPerf.quality = quality;
  var cw = Math.round(W * DPR), ch = Math.round(H * DPR);
  if (canvas.width !== cw || canvas.height !== ch) {
    canvas.width = cw;
    canvas.height = ch;
  }
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  if (W > H) {
    unit = Math.max(42, Math.min(H / 7.2, W / 10.5, 62));
  } else {
    unit = Math.max(52, Math.min(W / 4.9, H / 8.6, 128));
  }
  blockH = unit * 0.42;
  centerX = W / 2;
  groundY = H * (W > H ? 0.72 : 0.67);
}
// coalesce resize/rotate/keyboard bursts into one canvas rebuild
var resizeQueued = false;
function queueResize() {
  if (resizeQueued) return;
  resizeQueued = true;
  requestAnimationFrame(function () {
    resizeQueued = false;
    resize();
  });
}
window.addEventListener("resize", queueResize);
window.addEventListener("orientationchange", queueResize);
resize();

function proj(x, z, level) {
  return {
    x: centerX + (x - z) * unit * 0.5,
    y: groundY + cam + camBounce + (x + z) * unit * 0.25 - level * blockH
  };
}

function topBlock() { return blocks[blocks.length - 1]; }

function spawnMoving() {
  var top = topBlock();
  var level = blocks.length;
  var axis = level % 2 === 1 ? "x" : "z";
  var fromPositive = level % 4 === 0 || level % 4 === 3;
  moving = {
    axis: axis,
    offset: fromPositive ? BOUND : -BOUND,
    dir: fromPositive ? -1 : 1,
    w: top.w,
    d: top.d,
    hue: hueFor(level),
    spawn: 0,
    seed: hashSeed(scenePlace + "|slab" + level + "|" + (mode === "level" ? currentLevel : "endless"))
  };
  lastSpawnAt = performance.now();
  document.documentElement.style.setProperty("--hue", String(moving.hue));
}

function reset() {
  blocks = [{ x: 0, z: 0, w: capSize(), d: capSize(), hue: hueFor(0), flash: 0, seed: hashSeed(scenePlace + "|base") }];
  generateEnvironment();
  fragments = [];
  while (shards.length && shardPool.length < 160) shardPool.push(shards.pop());
  shards = [];
  rings = [];
  score = 0; combo = 0; bestCombo = 0; perfects = 0;
  steadyStreak = 0;
  completedThisRun = [];
  runCoins = 0;
  cam = 0; camTarget = 0; camBounce = 0; camBounceV = 0;
  spawnMoving();
  updateHud();
  comboEl.classList.remove("show");
}

function updateHud(popScore) {
  scoreEl.textContent = String(score);
  document.getElementById("scoreLabel").textContent = "SCORE";
  coinsEl.textContent = String(coins);
  coinPillEl.setAttribute("aria-label", "Open shop. " + coins + " coins. Run coins " + runCoins + " of " + RUN_COIN_CAP + (pendingCoins() ? ". " + pendingCoins() + " coins waiting to claim in Tasks" : ""));
  updateRunCap();
  var livesEl = document.getElementById("livesHud");
  livesEl.hidden = lives === 0;
  livesEl.textContent = "♥×" + lives + "\u00a0\u00a0";
  var shopCoinsEl = document.getElementById("shopCoins");
  if (shopCoinsEl) shopCoinsEl.textContent = String(coins);
  if (homeOpen) updateStartCard();
  if (popScore && scoreEl.animate) {
    scoreEl.animate(
      [{ transform: "scale(1.28)" }, { transform: "scale(1)" }],
      { duration: 240, easing: "cubic-bezier(.34,1.56,.64,1)" }
    );
  }
  if (combo >= 2 && state === "playing") {
    comboEl.textContent = "COMBO ×" + combo;
    comboEl.classList.add("show");
  } else {
    comboEl.classList.remove("show");
  }
  if (mode === "level") {
    var def = levelDef();
    document.getElementById("levelBarTitle").textContent = "LEVEL " + (currentLevel + 1);
    document.getElementById("levelBarName").textContent = "· " + def.name;
    document.getElementById("levelBarGoal").textContent = Math.min(score, def.goal) + "/" + def.goal;
    document.getElementById("levelFill").style.width = Math.min(100, (score / def.goal) * 100) + "%";
    levelBarEl.setAttribute("aria-label", "Level " + (currentLevel + 1) + ", " + def.name + ", " + Math.min(score, def.goal) + " of " + def.goal + " slabs. View levels");
  } else {
    document.getElementById("levelBarTitle").textContent = "ENDLESS";
    document.getElementById("levelBarName").textContent = "· no goal, just climb";
    document.getElementById("levelBarGoal").textContent = score + (score === 1 ? " slab" : " slabs") + (best > 0 ? " · best " + best : "");
    document.getElementById("levelFill").style.width = Math.min(100, (score / 30) * 100) + "%";
    levelBarEl.setAttribute("aria-label", "Endless mode, " + score + " slabs. View levels");
  }
}

function showPop(text) {
  popEl.textContent = text;
  if (popEl.animate) {
    popEl.animate(
      [
        { opacity: 0, transform: "translate(-50%,-38%) scale(0.7)" },
        { opacity: 1, transform: "translate(-50%,-50%) scale(1.08)", offset: 0.22 },
        { opacity: 1, transform: "translate(-50%,-58%) scale(1)", offset: 0.62 },
        { opacity: 0, transform: "translate(-50%,-78%) scale(0.96)" }
      ],
      { duration: 820, easing: "ease-out" }
    );
  }
}
