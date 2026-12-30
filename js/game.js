/* Glass Stack — gameplay: start/drop/trim/shatter, perfect combos, level complete,
   use-life prompt and game over.
   Classic script, loaded in order from index.html — shares global scope
   with the other js/ files (no modules, so file:// works too). */
"use strict";

/* ---------- gameplay ---------- */
function startGame() {
  qualityWarmup = Math.max(qualityWarmup, 0.8);
  ensureAudio();
  guardUi();
  closeLevels();
  closeTasks();
  closeShop();
  closeHow();
  closeCredits();
  closeProfile();
  setScenePlace(equippedPlace); // one equipped place for home, every level and Endless
  reset();
  state = "playing";
  hideHome();
  lifePromptPending = false;
  hideLifePrompt();
  overOverlay.classList.add("hide");
  overOverlay.setAttribute("aria-hidden", "true");
  completeOverlay.classList.add("hide");
  completeOverlay.setAttribute("aria-hidden", "true");
  updateHud();
}
function startLevel(idx) {
  mode = "level";
  currentLevel = Math.max(0, Math.min(LEVELS.length - 1, idx));
  startGame();
}
function startEndless() {
  mode = "endless";
  startGame();
}

function drop() {
  if (state !== "playing" || !moving) return;
  if (performance.now() - lastSpawnAt < 140) return; // double-tap shield
  ensureAudio();
  var top = topBlock();
  var level = blocks.length;
  var delta = moving.offset;
  var sizeAlong = moving.axis === "x" ? moving.w : moving.d;
  var overlap = sizeAlong - Math.abs(delta);
  var cx = top.x + (moving.axis === "x" ? delta : 0);
  var cz = top.z + (moving.axis === "z" ? delta : 0);

  if (overlap <= 0.03) {
    fragments.push({
      x: cx, z: cz, w: moving.w, d: moving.d, level: level,
      hue: moving.hue, h0: moving.h0, h1: moving.h1, seed: moving.seed, vy: 40, dy: 0, rot: 0,
      vr: (delta > 0 ? 1 : -1) * 0.9, alpha: 1
    });
    var missPt = proj(cx, cz, level + 0.5);
    burstShards(missPt.x, missPt.y, moving.hue, 20, 300);
    lifePromptPending = lives > 0;
    moving = null;
    state = "falling";
    fallTimer = 0;
    combo = 0;
    updateHud();
    noiseBurst(0.35, 1800, 0.16);
    tone(320, 0.5, "sine", 0.12, 90);
    buzz([50, 50, 90]);
    return;
  }

  var perfect = Math.abs(delta) <= perfectEps();
  var placed = { x: cx, z: cz, w: moving.w, d: moving.d, hue: moving.hue, h0: moving.h0, h1: moving.h1, seed: moving.seed, flash: perfect ? 1 : 0.45, settle: 1 };

  if (perfect) {
    placed.x = top.x;
    placed.z = top.z;
    combo += 1;
    perfects += 1;
    totalPerfects += 1;
    if (perfects > maxPerfectsRun) maxPerfectsRun = perfects;
    if (combo > bestCombo) bestCombo = combo;
    if (combo > bestComboSession) bestComboSession = combo;
    if (combo >= 2) {
      placed.w = Math.min(capSize(), placed.w + 0.07);
      placed.d = Math.min(capSize(), placed.d + 0.07);
    }
    rings.push({ x: placed.x, z: placed.z, w: placed.w, d: placed.d, level: level + 1, hue: placed.hue, t: 0 });
    var pt = proj(placed.x, placed.z, level + 1);
    burstShards(pt.x, pt.y, placed.hue, 12 + combo * 2, 210);
    showPop(combo >= 2 ? "PERFECT ×" + combo : "PERFECT");
    var base = 620 * Math.pow(2, Math.min(combo - 1, 9) / 12);
    tone(base, 0.22, "sine", 0.14);
    tone(base * 1.5, 0.3, "sine", 0.1, null, 0.06);
    buzz(14);
  } else {
    combo = 0;
    var frag = { level: level, hue: moving.hue, h0: moving.h0, h1: moving.h1, seed: moving.seed, vy: 30, dy: 0, rot: 0, alpha: 1 };
    if (moving.axis === "x") {
      placed.w = overlap;
      placed.x = top.x + delta / 2;
      frag.w = Math.abs(delta);
      frag.d = moving.d;
      frag.x = top.x + Math.sign(delta) * (top.w / 2 + Math.abs(delta) / 2);
      frag.z = cz;
      frag.vr = Math.sign(delta) * 1.15;
    } else {
      placed.d = overlap;
      placed.z = top.z + delta / 2;
      frag.d = Math.abs(delta);
      frag.w = moving.w;
      frag.z = top.z + Math.sign(delta) * (top.d / 2 + Math.abs(delta) / 2);
      frag.x = cx;
      frag.vr = Math.sign(delta) * -1.15;
    }
    fragments.push(frag);
    var cutPt = proj(frag.x, frag.z, level + 0.6);
    burstShards(cutPt.x, cutPt.y, moving.hue, 16, 280);
    noiseBurst(0.22, 2600, 0.14);
    buzz(22);
  }

  var keepRatio = perfect ? 1 : overlap / sizeAlong;
  if (keepRatio >= 0.85) {
    steadyStreak += 1;
    if (steadyStreak > maxSteady) maxSteady = steadyStreak;
  } else {
    steadyStreak = 0;
  }
  if (keepRatio < 0.3) needleCount += 1;

  blocks.push(placed);
  score += 1;
  totalStacked += 1;
  if (score > best) best = score;
  camBounceV += 95;
  tone(190, 0.13, "sine", 0.13, 95);
  noiseBurst(0.07, 700, 0.05, "lowpass");
  if (mode === "level" && score >= levelDef().goal) {
    moving = null;
    state = "complete";
    completeTimer = 0;
    completeShown = false;
    pendingWidthPct = Math.round((Math.min(placed.w, placed.d) / capSize()) * 100);
    pendingPerfectGoal = Math.max(1, Math.ceil(levelDef().goal / 4));
    pendingStars = 1 + (perfects >= pendingPerfectGoal ? 1 : 0) + (pendingWidthPct >= 60 ? 1 : 0);
    // modest level reward: ~6-14 coins on a first clear (scales gently
    // across all 50 levels and with stars), a small 2-5 on replay so it
    // cannot be farmed, inside the same per-run cap as task coins
    pendingFirstClear = levelStars[currentLevel] === 0;
    var fullReward = 4 + Math.ceil((currentLevel + 1) / 8) + pendingStars;
    pendingLevelCoinsFull = pendingFirstClear ? fullReward : Math.max(2, Math.round(fullReward / 3));
    pendingLevelCoins = Math.min(pendingLevelCoinsFull, Math.max(0, RUN_COIN_CAP - runCoins));
    runCoins += pendingLevelCoins;
    coins += pendingLevelCoins;
    coinsEarnedTotal += pendingLevelCoins;
    if (pendingStars > levelStars[currentLevel]) levelStars[currentLevel] = pendingStars;
    if (currentLevel + 1 < LEVELS.length && currentLevel + 1 > unlockedUpTo) unlockedUpTo = currentLevel + 1;
    var winPt = proj(placed.x, placed.z, blocks.length);
    burstShards(winPt.x, winPt.y, placed.hue, 46, 380);
    burstShards(winPt.x, winPt.y - 30, paletteHue(blocks.length + 5), 30, 320);
    rings.push({ x: placed.x, z: placed.z, w: placed.w, d: placed.d, level: blocks.length, hue: placed.hue, t: 0 });
    showPop("LEVEL CLEAR");
    tone(659, 0.22, "sine", 0.13);
    tone(880, 0.24, "sine", 0.13, null, 0.1);
    tone(1174, 0.36, "sine", 0.13, null, 0.2);
    buzz([20, 50, 20, 50, 40]);
    levelsClearedTotal += 1;
    starsEarnedTotal += pendingStars;
    updateHud(true);
    checkTasks();
    updateStartCard();
    return;
  }
  spawnMoving();
  updateHud(true);
  checkTasks();
}

function showLevelComplete() {
  completeShown = true;
  var def = levelDef();
  var isLast = currentLevel >= LEVELS.length - 1;
  document.getElementById("completeKicker").textContent = "LEVEL " + (currentLevel + 1) + " COMPLETE";
  document.getElementById("completeTitle").textContent = def.name + " cleared!";
  var starsEl = document.getElementById("completeStars");
  starsEl.innerHTML = starsHtml(pendingStars, true);
  starsEl.setAttribute("aria-label", pendingStars + " of 3 stars");
  document.getElementById("completePerfect").textContent = String(perfects);
  document.getElementById("completeCombo").textContent = "×" + bestCombo;
  document.getElementById("completeWidth").textContent = pendingWidthPct + "%";
  var notes = [];
  if (pendingStars < 3) {
    if (perfects < pendingPerfectGoal) notes.push("Land " + pendingPerfectGoal + " perfect drops for another star");
    if (pendingWidthPct < 60) notes.push("Finish with 60% of your slab left for another star");
  }
  document.getElementById("completeNote").textContent = (isLast
    ? "All 50 levels cleared — you are the Eternal Prism. Endless mode is yours."
    : notes.length ? notes.join(" · ") + "." : "Flawless run — all three stars.") +
    " " + runCoinSummary() + ".";
  // coin reward pill: count up with a little burst of coins
  var coinsPill = document.getElementById("completeCoins");
  var coinsText = document.getElementById("completeCoinsText");
  document.getElementById("completeCoinsTag").textContent =
    pendingLevelCoins <= 0 ? "RUN CAP REACHED"
    : pendingLevelCoins < pendingLevelCoinsFull ? "LEVEL REWARD · RUN CAP"
    : pendingFirstClear ? "FIRST CLEAR REWARD" : "REPLAY REWARD";
  coinsPill.querySelectorAll(".coin-burst").forEach(function (el) { el.remove(); });
  if (pendingLevelCoins > 0 && !reducedMotion) {
    for (var bi = 0; bi < 7; bi++) {
      var burst = document.createElement("span");
      burst.className = "coin-burst";
      var bang = (bi / 7) * Math.PI * 2;
      burst.style.setProperty("--bx", Math.round(Math.cos(bang) * 74) + "px");
      burst.style.setProperty("--by", Math.round(Math.sin(bang) * 40 - 22) + "px");
      burst.style.animationDelay = (bi * 0.045) + "s";
      coinsPill.appendChild(burst);
    }
  }
  coinsPill.classList.remove("pop");
  void coinsPill.offsetWidth;
  coinsPill.classList.add("pop");
  if (pendingLevelCoins > 0) {
    tone(988, 0.16, "sine", 0.11, null, 0.05);
    tone(1319, 0.2, "sine", 0.11, null, 0.14);
    tone(1760, 0.3, "sine", 0.1, null, 0.23);
    if (reducedMotion) {
      coinsText.textContent = "+" + pendingLevelCoins + " coins";
    } else {
      var countStart = null;
      var countTarget = pendingLevelCoins;
      var countStep = function (now) {
        if (countStart === null) countStart = now;
        var ct = Math.min(1, (now - countStart) / 650);
        coinsText.textContent = "+" + Math.round(countTarget * (1 - Math.pow(1 - ct, 3))) + " coins";
        if (ct < 1) requestAnimationFrame(countStep);
      };
      coinsText.textContent = "+0 coins";
      requestAnimationFrame(countStep);
    }
  } else {
    coinsText.textContent = "+0 coins";
  }
  document.getElementById("nextLevelMain").textContent = isLast ? "Play Endless" : "Next · Level " + (currentLevel + 2);
  completeOverlay.classList.remove("hide");
  completeOverlay.setAttribute("aria-hidden", "false");
  updateHud();
}

function showLifePrompt() {
  lifePromptPending = false;
  state = "life";
  var top = topBlock();
  document.getElementById("lifeText").innerHTML =
    "That slab missed the tower. Use a life to keep stacking from this tower at <b>" +
    score + (score === 1 ? " slab" : " slabs") + "</b>? You have <b>♥×" + lives + "</b>.";
  document.getElementById("useLifeBtn").textContent = "Use Life ♥×" + lives;
  document.getElementById("lifeRetryBtn").textContent =
    mode === "level" ? "Retry Level " + (currentLevel + 1) : "Retry";
  var ov = document.getElementById("lifeOverlay");
  ov.classList.remove("hide");
  ov.setAttribute("aria-hidden", "false");
  tone(659, 0.22, "sine", 0.11);
  tone(880, 0.3, "sine", 0.11, null, 0.12);
  updateHud();
}
function hideLifePrompt() {
  var ov = document.getElementById("lifeOverlay");
  ov.classList.add("hide");
  ov.setAttribute("aria-hidden", "true");
}
function useLife() {
  if (state !== "life" || lives <= 0) return;
  guardUi();
  lives -= 1;
  combo = 0;
  hideLifePrompt();
  state = "playing";
  noiseBurst(0.25, 1800, 0.13);
  tone(523, 0.2, "sine", 0.13);
  tone(784, 0.26, "sine", 0.13, null, 0.1);
  tone(1047, 0.36, "sine", 0.12, null, 0.2);
  buzz([30, 50, 30]);
  showPop("EXTRA LIFE ♥");
  var top = topBlock();
  var savePt = proj(top.x, top.z, blocks.length + 0.5);
  burstShards(savePt.x, savePt.y, 348, 26, 320);
  rings.push({ x: top.x, z: top.z, w: top.w, d: top.d, level: blocks.length, hue: 348, t: 0 });
  spawnMoving();
  updateHud();
}

function gameOver() {
  state = "over";
  var isBest = score >= best && score > 0;
  document.getElementById("finalScore").textContent = String(score);
  document.getElementById("statPerfect").textContent = String(perfects);
  document.getElementById("statCombo").textContent = "×" + bestCombo;
  document.getElementById("statBest").textContent = String(best);
  document.getElementById("newBest").hidden = !isBest;
  var overTasksEl = document.getElementById("overTasks");
  if (completedThisRun.length) {
    overTasksEl.innerHTML = "";
    var label = document.createElement("span");
    label.textContent = completedThisRun.length === 1 ? "Task complete: " : "Tasks complete: ";
    var names = document.createElement("b");
    names.textContent = completedThisRun.join(", ");
    var tail = document.createElement("span");
    tail.textContent = " · " + runCoinSummary() + " · " + coins + " coins banked";
    overTasksEl.appendChild(label);
    overTasksEl.appendChild(names);
    overTasksEl.appendChild(tail);
  } else {
    overTasksEl.textContent = runCoinSummary() + " · " + coins + " coins banked — finish tasks, claim their coins, spend them in the Shop.";
  }
  document.getElementById("overLevel").textContent = mode === "level"
    ? "Level " + (currentLevel + 1) + " · " + levelDef().name + " — " + Math.min(score, levelDef().goal) + "/" + levelDef().goal + " slabs. " +
      (levelDef().goal - score === 1 ? "So close, one more slab!" : (levelDef().goal - score) + " short of clearing it.")
    : "Endless run — " + completedLevelCount() + "/" + LEVELS.length + " levels cleared so far.";
  document.getElementById("againBtn").textContent = mode === "level" ? "Retry Level " + (currentLevel + 1) : "Stack again";
  document.getElementById("overTitle").textContent =
    score >= 25 ? "Glass master." :
    score >= 15 ? "Beautiful tower." :
    score >= 8 ? "Tower down." : "Shattered.";
  overOverlay.classList.remove("hide");
  overOverlay.setAttribute("aria-hidden", "false");
  updateHud();
}
