/* Glass Stack — data & state: DOM refs, constants, 50 levels, coin/task/shop state,
   places, slab shapes, color grades and slab palettes.
   Classic script, loaded in order from index.html — shares global scope
   with the other js/ files (no modules, so file:// works too). */
"use strict";

var stage = document.getElementById("stage");
var canvas = document.getElementById("game");
var ctx = canvas.getContext("2d", { alpha: false, desynchronized: true }) || canvas.getContext("2d");
var scoreEl = document.getElementById("score");
var coinsEl = document.getElementById("coins");
var coinPillEl = document.getElementById("coinPill");
var shopOverlay = document.getElementById("shopOverlay");
var comboEl = document.getElementById("combo");
var popEl = document.getElementById("pop");
var startOverlay = document.getElementById("startOverlay");
var overOverlay = document.getElementById("overOverlay");
var tasksOverlay = document.getElementById("tasksOverlay");
var levelsOverlay = document.getElementById("levelsOverlay");
var completeOverlay = document.getElementById("completeOverlay");
var levelGridEl = document.getElementById("levelGrid");
var levelBarEl = document.getElementById("levelBar");
var taskListEl = document.getElementById("taskList");
var taskBadgeEl = document.getElementById("taskBadge");
var tasksBtn = document.getElementById("tasksBtn");
var taskToastEl = document.getElementById("taskToast");
var taskToastNameEl = document.getElementById("taskToastName");
var reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
/* set by the head script: Android WebView / low-power profile */
var PERF = document.documentElement.classList.contains("perf");
var IS_WEBVIEW = document.documentElement.classList.contains("webview");
var MIN_QUALITY = PERF ? 2 : 0;
if (PERF) document.body.classList.add("q-low");

var BASE_SIZE = 3;
var BOUND = 3.45;
var PERFECT_EPS = 0.1;

var W = 0, H = 0, DPR = 1;
var unit = 80, blockH = 34, centerX = 0, groundY = 0;

var state = "ready"; // ready | playing | falling | life | over | complete
var lifePromptPending = false;
var blocks = [];
var moving = null;
var fragments = [];
var shards = [];
var rings = [];
var score = 0, best = 0, combo = 0, bestCombo = 0, perfects = 0;
var cam = 0, camTarget = 0, camBounce = 0, camBounceV = 0;
var fallTimer = 0;
var lastTime = performance.now();
var muted = false;
var audio = null;

/* ---------- levels (session progress) ---------- */
/* 50 levels in five chapters of ten. Goals, slide speed and perfect
   tolerance tighten gradually chapter by chapter, ending in the
   Eternal Prism finale. Places never auto-cycle per level: the one
   equipped (bought) place is the scenery for home, every level and
   Endless, and the stack wears that place's theme colors. */
var LEVELS = [
  { name: "Dawn Glass",        goal: 5, size: 3.00, speed: 0.80, eps: 0.120 },
  { name: "Mint Rise",         goal: 6, size: 2.98, speed: 0.82, eps: 0.118 },
  { name: "Peach Tower",       goal: 7, size: 2.95, speed: 0.85, eps: 0.117 },
  { name: "Rose Quartz",       goal: 8, size: 2.93, speed: 0.87, eps: 0.115 },
  { name: "Aqua Edge",         goal: 9, size: 2.91, speed: 0.90, eps: 0.113 },
  { name: "Amber Sky",         goal: 10, size: 2.88, speed: 0.92, eps: 0.112 },
  { name: "Violet Steps",      goal: 11, size: 2.86, speed: 0.95, eps: 0.110 },
  { name: "Emerald Cut",       goal: 12, size: 2.84, speed: 0.97, eps: 0.108 },
  { name: "Indigo Glass",      goal: 13, size: 2.81, speed: 1.00, eps: 0.107 },
  { name: "Ruby Stack",        goal: 15, size: 2.79, speed: 1.05, eps: 0.105 },
  { name: "Crystal Storm",     goal: 16, size: 2.77, speed: 1.04, eps: 0.103 },
  { name: "Skyforge Crown",    goal: 17, size: 2.74, speed: 1.07, eps: 0.102 },
  { name: "Coral Dusk",        goal: 18, size: 2.72, speed: 1.09, eps: 0.100 },
  { name: "Fern Cathedral",    goal: 19, size: 2.70, speed: 1.12, eps: 0.098 },
  { name: "Petal Tempest",     goal: 20, size: 2.68, speed: 1.14, eps: 0.097 },
  { name: "Abyssal Glass",     goal: 21, size: 2.65, speed: 1.17, eps: 0.095 },
  { name: "Harvest Prism",     goal: 22, size: 2.63, speed: 1.19, eps: 0.093 },
  { name: "Neon Spire",        goal: 23, size: 2.61, speed: 1.22, eps: 0.092 },
  { name: "Aurora Stack",      goal: 24, size: 2.58, speed: 1.24, eps: 0.090 },
  { name: "Prism Master",      goal: 26, size: 2.56, speed: 1.30, eps: 0.088 },
  { name: "Ember Bay",         goal: 27, size: 2.54, speed: 1.29, eps: 0.087 },
  { name: "Jade Monolith",     goal: 28, size: 2.51, speed: 1.31, eps: 0.085 },
  { name: "Blossom Zenith",    goal: 29, size: 2.49, speed: 1.34, eps: 0.083 },
  { name: "Moonlit Facet",     goal: 30, size: 2.47, speed: 1.36, eps: 0.082 },
  { name: "Solar Terrace",     goal: 31, size: 2.44, speed: 1.39, eps: 0.080 },
  { name: "Glacier Song",      goal: 32, size: 2.42, speed: 1.41, eps: 0.078 },
  { name: "Velvet Horizon",    goal: 33, size: 2.40, speed: 1.44, eps: 0.077 },
  { name: "Opal Cascade",      goal: 34, size: 2.37, speed: 1.46, eps: 0.075 },
  { name: "Thunder Quartz",    goal: 35, size: 2.35, speed: 1.49, eps: 0.073 },
  { name: "Celestial Gate",    goal: 37, size: 2.33, speed: 1.54, eps: 0.072 },
  { name: "Obsidian Bloom",    goal: 38, size: 2.30, speed: 1.54, eps: 0.070 },
  { name: "Scarlet Mirage",    goal: 39, size: 2.28, speed: 1.56, eps: 0.068 },
  { name: "Verdant Crown",     goal: 40, size: 2.26, speed: 1.58, eps: 0.067 },
  { name: "Sapphire Drift",    goal: 41, size: 2.23, speed: 1.61, eps: 0.065 },
  { name: "Amethyst Rain",     goal: 42, size: 2.21, speed: 1.63, eps: 0.063 },
  { name: "Golden Citadel",    goal: 43, size: 2.19, speed: 1.66, eps: 0.062 },
  { name: "Phantom Terrace",   goal: 44, size: 2.16, speed: 1.68, eps: 0.060 },
  { name: "Lunar Monsoon",     goal: 45, size: 2.14, speed: 1.71, eps: 0.058 },
  { name: "Crimson Zenith",    goal: 46, size: 2.12, speed: 1.73, eps: 0.057 },
  { name: "Astral Forge",      goal: 48, size: 2.10, speed: 1.79, eps: 0.055 },
  { name: "Diamond Tempest",   goal: 49, size: 2.07, speed: 1.78, eps: 0.053 },
  { name: "Eclipsed Garden",   goal: 50, size: 2.05, speed: 1.80, eps: 0.052 },
  { name: "Radiant Abyss",     goal: 51, size: 2.03, speed: 1.83, eps: 0.050 },
  { name: "Serpentine Sky",    goal: 52, size: 2.00, speed: 1.85, eps: 0.048 },
  { name: "Iridescent Peak",   goal: 53, size: 1.98, speed: 1.88, eps: 0.047 },
  { name: "Obsidian Aurora",   goal: 54, size: 1.96, speed: 1.90, eps: 0.045 },
  { name: "Crown of Tides",    goal: 55, size: 1.93, speed: 1.93, eps: 0.043 },
  { name: "Starfall Citadel",  goal: 56, size: 1.91, speed: 1.95, eps: 0.042 },
  { name: "Final Facet",       goal: 58, size: 1.89, speed: 1.98, eps: 0.040 },
  { name: "Eternal Prism",     goal: 62, size: 1.86, speed: 2.03, eps: 0.038 }
];
var mode = "level"; // level | endless
var currentLevel = 0;
var unlockedUpTo = 0;
var levelStars = [];
for (var li = 0; li < LEVELS.length; li++) levelStars.push(0);
var levelsOpen = false;
var completeTimer = 0;
var completeShown = false;
var pendingStars = 0, pendingWidthPct = 100, pendingPerfectGoal = 0;
var pendingLevelCoins = 0, pendingLevelCoinsFull = 0, pendingFirstClear = false;

function levelDef() { return LEVELS[currentLevel]; }
function capSize() { return mode === "level" ? levelDef().size : BASE_SIZE; }
function perfectEps() { return mode === "level" ? levelDef().eps : PERFECT_EPS; }
function completedLevelCount() {
  var n = 0;
  for (var i = 0; i < levelStars.length; i++) if (levelStars[i] > 0) n++;
  return n;
}
function allLevelsDone() { return completedLevelCount() >= LEVELS.length; }
function continueLevel() { return Math.min(unlockedUpTo, LEVELS.length - 1); }

/* ---------- coins, shop, renewing tasks (session progress) ----------
   Task coins are never credited automatically: finishing a task makes
   its reward claimable in the Tasks panel, and only tapping Claim adds
   it to the balance (then a fresh task takes its place). Each run can
   generate at most RUN_COIN_CAP claimable coins, so one long run
   cannot farm the shop — the cap resets when a new run starts. */
var RUN_COIN_CAP = 50;
var runCoins = 0;
var coins = 0, coinsEarnedTotal = 0;
var lives = 0, MAX_LIVES = 3;
var totalStacked = 0, totalPerfects = 0, maxPerfectsRun = 0;
var bestComboSession = 0, steadyStreak = 0, maxSteady = 0, needleCount = 0;
var levelsClearedTotal = 0, starsEarnedTotal = 0;
var tasksDoneTotal = 0;
var taskTier = {};
var activeTasks = [];
var taskSeq = 0;
var completedThisRun = [];
var tasksOpen = false, shopOpen = false;
var previewOpen = true;
var loadingOpen = true;
var homeOpen = false;
var howOpen = false;
var creditsOpen = false;
var playerName = "Player";
var playerAge = null; /* edit-popup only: never shown on login or the home chip */
var playerAvatar = 0;
var playerFrame = 0;
var profileOpen = false;
var draftAvatar = 0;
var draftFrame = 0;
var toastQueue = [];
var toastShowing = false;
/* interaction guards: after any button-driven screen change, stage
   taps are ignored briefly so the second half of a double-tap can
   never drop a slab or restart behind a closing panel; likewise a
   just-spawned slab cannot be dropped by the same double-tap, and
   shop/claim actions lock out briefly against double-charges */
var uiGuardUntil = 0, lastSpawnAt = 0, lastBuyAt = 0, lastClaimAt = 0;
function guardUi(ms) {
  uiGuardUntil = Math.max(uiGuardUntil, performance.now() + (ms || 350));
}

var PLACES = [
  { id: "sky", name: "Sky Glass", desc: "Floating island, pines and cloud sea", price: 0, preview: "linear-gradient(150deg,#bfe6ff,#d8ccff 55%,#c9f2e4)" },
  { id: "sunset", name: "Sunset Bay", desc: "Palms, lighthouse and bay water", price: 100, preview: "linear-gradient(150deg,#ffd9a0,#ff9e9e 55%,#b388ff)" },
  { id: "mint", name: "Mint Garden", desc: "Cottage, leafy trees and butterflies", price: 160, preview: "linear-gradient(150deg,#c8f7dc,#a7e8d8 55%,#d9f99d)" },
  { id: "sakura", name: "Sakura Dream", desc: "Blossom trees, torii and falling petals", price: 230, preview: "linear-gradient(150deg,#ffe4ec,#ffd1e8 55%,#e0c3fc)" },
  { id: "ocean", name: "Deep Ocean", desc: "Coral, kelp, fish and rising bubbles", price: 320, preview: "linear-gradient(150deg,#0b3b5e,#0e5a74 55%,#083344)" },
  { id: "golden", name: "Golden Hour", desc: "Wheat fields, hay bales and a windmill", price: 500, preview: "linear-gradient(150deg,#fef3c7,#fde68a 55%,#fca5a5)" },
  { id: "midnight", name: "Midnight City", desc: "Neon skyline, lit windows and rain", price: 750, preview: "linear-gradient(150deg,#0b1026,#1b1145 55%,#3b0764)" }
];
var SHAPES = [
  { id: "classic", name: "Classic Glass", desc: "The original square slab", price: 0 },
  { id: "rounded", name: "Rounded Pebble", desc: "Soft pebble corners", price: 75 },
  { id: "octagon", name: "Octagon Cut", desc: "Chamfered gem-cut edges", price: 95 },
  { id: "disc", name: "Round Disc", desc: "Stack smooth glass discs", price: 120 },
  { id: "diamond", name: "Diamond", desc: "Pointed diamond slabs", price: 155 },
  { id: "gold", name: "Golden Trim", desc: "Gold-edged luxury glass", price: 240 },
  { id: "prism", name: "Crystal Prism", desc: "Rainbow hexagonal crystal", price: 350 }
];
var ownedPlaces = { sky: true }, ownedShapes = { classic: true };
var equippedPlace = "sky", equippedShape = "classic";
var scenePlace = "sky";
function setScenePlace(id) {
  if (!id) id = equippedPlace;
  scenePlace = id;
  document.body.setAttribute("data-place", id);
  applyGrade();
  generateEnvironment();
  startPaletteTransition();
}
function lifePrice() { return 35 + lives * 15; }

/* ---------- color grading (per place; palette math + static overlays, no heavy pass) ---------- */
var GRADES = {
  sky:      { sat: 1.08, contrast: 1.04, exposure: 1,  hueShift: 0,  vignette: 0.16, tintA: "rgba(56,189,248,0.14)",  tintB: "rgba(167,139,250,0.12)" },
  sunset:   { sat: 1.16, contrast: 1.06, exposure: 0,  hueShift: -4, vignette: 0.22, tintA: "rgba(251,146,60,0.18)",  tintB: "rgba(236,72,153,0.14)" },
  mint:     { sat: 1.05, contrast: 1.02, exposure: 2,  hueShift: 0,  vignette: 0.14, tintA: "rgba(52,211,153,0.14)",  tintB: "rgba(45,212,191,0.12)" },
  sakura:   { sat: 1.10, contrast: 1.00, exposure: 2,  hueShift: 2,  vignette: 0.16, tintA: "rgba(244,114,182,0.16)", tintB: "rgba(192,132,252,0.13)" },
  ocean:    { sat: 1.18, contrast: 1.10, exposure: -2, hueShift: 0,  vignette: 0.34, tintA: "rgba(34,211,238,0.13)",  tintB: "rgba(14,90,116,0.22)" },
  golden:   { sat: 1.14, contrast: 1.05, exposure: 1,  hueShift: -2, vignette: 0.20, tintA: "rgba(245,158,11,0.18)",  tintB: "rgba(249,115,22,0.13)" },
  midnight: { sat: 1.25, contrast: 1.12, exposure: -3, hueShift: 0,  vignette: 0.42, tintA: "rgba(99,102,241,0.16)",  tintB: "rgba(217,70,239,0.13)" }
};
var grade = GRADES.sky;
function applyGrade() {
  grade = GRADES[scenePlace] || GRADES.sky;
  var root = document.documentElement.style;
  root.setProperty("--grade-a", grade.tintA);
  root.setProperty("--grade-b", grade.tintB);
  root.setProperty("--grade-vignette", String(grade.vignette));
}
function gHSL(hue, sat, light, alpha) {
  var h = ((hue + grade.hueShift) % 360 + 360) % 360;
  var s = Math.max(0, Math.min(100, sat * grade.sat));
  var l = Math.max(2, Math.min(96, 50 + (light - 50) * grade.contrast + grade.exposure));
  return "hsla(" + h.toFixed(1) + "," + s.toFixed(1) + "%," + l.toFixed(1) + "%," + (alpha == null ? 1 : alpha) + ")";
}
function hexRgb(hex) {
  var n = parseInt(hex.slice(1), 16);
  return ((n >> 16) & 255) + "," + ((n >> 8) & 255) + "," + (n & 255);
}
function hexA(hex, alpha) {
  var n = parseInt(hex.slice(1), 16);
  return "rgba(" + ((n >> 16) & 255) + "," + ((n >> 8) & 255) + "," + (n & 255) + "," + alpha + ")";
}

/* ---------- slab palettes: the stack wears the equipped place's colors.
   Each place owns a hue journey the tower climbs through (ping-ponging
   along the stops, so a tall tower gradients within the family and never
   leaves it), plus saturation / side / top lightness / edge strength tuned
   so slabs stay readable against that place: deeper sides on bright places
   (mint, golden, sakura), brighter neon glass on dark ones (ocean,
   midnight). Equipping a place retargets every slab, the sliding slab and
   falling fragments, and the frame loop eases hues + params across, so the
   tower, its reflection, shards and perfect glow all shift together. */
var SLAB_PALETTES = {
  sky:      { hues: [202, 190, 178, 164],      sat: 86, side: 51, top: 75, edge: 0.62 },
  sunset:   { hues: [318, 340, 356, 16, 36],   sat: 92, side: 52, top: 73, edge: 0.66 },
  mint:     { hues: [178, 160, 142, 122, 102], sat: 78, side: 45, top: 69, edge: 0.60 },
  sakura:   { hues: [346, 332, 314, 294, 274], sat: 84, side: 52, top: 72, edge: 0.64 },
  ocean:    { hues: [232, 216, 200, 186, 172], sat: 90, side: 56, top: 78, edge: 0.78 },
  golden:   { hues: [52, 43, 34, 25, 16],      sat: 94, side: 49, top: 71, edge: 0.62 },
  midnight: { hues: [236, 256, 278, 302, 326], sat: 95, side: 58, top: 80, edge: 0.85 }
};
function paletteOf(placeId) { return SLAB_PALETTES[placeId] || SLAB_PALETTES.sky; }
function lerpHue(a, b, t) {
  var d = ((b - a + 540) % 360) - 180;
  return ((a + d * t) % 360 + 360) % 360;
}
// Slab hue for a tower level in the equipped place. Each level starts at a
// different point of the journey, so levels feel varied but stay on-theme.
function paletteHue(level) {
  var hues = paletteOf(scenePlace).hues;
  var span = hues.length - 1;
  var pos = level * 0.3 + (mode === "level" ? currentLevel * 0.8 : 0);
  var m = ((pos % (span * 2)) + span * 2) % (span * 2);
  if (m > span) m = span * 2 - m;
  var i = Math.min(span - 1, Math.floor(m));
  return lerpHue(hues[i], hues[i + 1], m - i);
}
// Live (interpolated) palette params drawBox reads; eased on place change.
var pal = { sat: 86, side: 51, top: 75, edge: 0.62 };
var palFrom = { sat: 86, side: 51, top: 75, edge: 0.62 };
var palTo = SLAB_PALETTES.sky;
var palT = 1;
function retargetHue(obj, target) { obj.h0 = obj.hue; obj.h1 = target; }
function startPaletteTransition() {
  palFrom = { sat: pal.sat, side: pal.side, top: pal.top, edge: pal.edge };
  palTo = paletteOf(scenePlace);
  for (var i = 0; i < blocks.length; i++) retargetHue(blocks[i], paletteHue(i));
  if (moving) retargetHue(moving, paletteHue(blocks.length));
  for (var f = 0; f < fragments.length; f++) retargetHue(fragments[f], paletteHue(fragments[f].level));
  palT = reducedMotion ? 1 : 0;
  if (palT >= 1) updatePaletteTransition(0);
}
function easePaletteObj(obj, e) {
  if (obj.h1 == null) return;
  obj.hue = lerpHue(obj.h0, obj.h1, e);
  if (palT >= 1) { obj.hue = obj.h1; obj.h0 = null; obj.h1 = null; }
}
function updatePaletteTransition(dt) {
  if (palT >= 1 && dt > 0) return;
  if (dt > 0) palT = Math.min(1, palT + dt / 0.85);
  var e = palT * palT * (3 - 2 * palT);
  pal.sat = palFrom.sat + (palTo.sat - palFrom.sat) * e;
  pal.side = palFrom.side + (palTo.side - palFrom.side) * e;
  pal.top = palFrom.top + (palTo.top - palFrom.top) * e;
  pal.edge = palFrom.edge + (palTo.edge - palFrom.edge) * e;
  for (var i = 0; i < blocks.length; i++) easePaletteObj(blocks[i], e);
  if (moving) easePaletteObj(moving, e);
  for (var f = 0; f < fragments.length; f++) easePaletteObj(fragments[f], e);
  if (moving && (!PERF || palT >= 1)) document.documentElement.style.setProperty("--hue", String(Math.round(moving.hue)));
}
