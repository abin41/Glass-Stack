/* Glass Stack — main loop, adaptive quality, input, loader/login wiring and init.
   Loaded last; starts the game.
   Classic script, loaded in order from index.html — shares global scope
   with the other js/ files (no modules, so file:// works too). */
"use strict";

/* ---------- main loop ---------- */
function setQuality(q) {
  q = Math.max(MIN_QUALITY, Math.min(3, q));
  if (q === quality) return;
  quality = q;
  window.__glassPerf.lastStep = { q: q, renderEma: Math.round(renderEma * 10) / 10, frameEma: Math.round(frameEma * 10) / 10 };
  lowQuality = quality >= 1;
  document.body.classList.toggle("q-low", quality >= 2);
  qualityGoodChecks = 0;
  qualityBadChecks = 0;
  resize(); // new DPR cap; caches re-bake at the new resolution
}
function frame(now) {
  if (document.hidden) {
    lastTime = now;
    requestAnimationFrame(frame);
    return;
  }
  frameCount++;
  var rawMs = now - lastTime;
  var dt = Math.min(0.033, rawMs / 1000);
  lastTime = now;
  if (rawMs > 0 && rawMs < 250) {
    frameEma = frameEma * 0.92 + rawMs * 0.08;
  }
  var panelOpen = tasksOpen || levelsOpen || shopOpen || howOpen || creditsOpen || profileOpen;
  // Gameplay renders every frame. Under a blurred panel, on the home
  // menu and on the login screen the scenery drops to half rate —
  // still smooth, but much kinder to battery and weaker phones.
  var renderEvery = (panelOpen || homeOpen || previewOpen || loadingOpen) ? (PERF ? 3 : 2)
    : (PERF && (state === "over" || state === "life" || (state === "complete" && completeShown))) ? 2 : 1;

  if (moving && !tasksOpen && !levelsOpen && !shopOpen && !howOpen && !creditsOpen && !profileOpen && (state === "playing" || state === "ready")) {
    var speed = state === "ready" ? 1.55
      : mode === "level" ? Math.min(6.1, (2.2 + score * 0.05) * levelDef().speed)
      : Math.min(5.6, 2.45 + score * 0.075);
    moving.offset += moving.dir * speed * dt;
    // reflect the overshoot instead of clamping, so the turn at each
    // end is seamless at any refresh rate (no lost travel, no hitch)
    while (moving.offset > BOUND || moving.offset < -BOUND) {
      if (moving.offset > BOUND) { moving.offset = 2 * BOUND - moving.offset; moving.dir = -1; }
      if (moving.offset < -BOUND) { moving.offset = -2 * BOUND - moving.offset; moving.dir = 1; }
    }
    if (moving.spawn < 1) moving.spawn = Math.min(1, moving.spawn + dt / 0.22);
  }

  // camera follows the tower top
  var topLevel = blocks.length;
  var naturalTopY = groundY + (topBlock().x + topBlock().z) * unit * 0.25 - topLevel * blockH;
  camTarget = Math.max(0, H * 0.37 - naturalTopY + blockH);
  // exact exponential damping: identical feel at 60/90/120Hz
  cam += (camTarget - cam) * (1 - Math.exp(-dt * 4.9));
  if (Math.abs(camTarget - cam) < 0.02) cam = camTarget;

  // landing bounce spring, substepped so it stays stable and smooth
  // even when a frame runs long
  var springK = 210, damping = 13;
  var subSteps = Math.max(1, Math.min(4, Math.ceil(dt / (1 / 120))));
  var subDt = dt / subSteps;
  for (var ss = 0; ss < subSteps; ss++) {
    camBounceV += (-springK * camBounce - damping * camBounceV) * subDt;
    camBounce += camBounceV * subDt;
  }
  if (Math.abs(camBounce) < 0.02 && Math.abs(camBounceV) < 0.6) { camBounce = 0; camBounceV = 0; }

  var flashDecay = Math.exp(-dt * 3.4);
  var settleDecay = Math.exp(-dt * 9);
  for (var i = 0; i < blocks.length; i++) {
    if (blocks[i].flash > 0) {
      blocks[i].flash *= flashDecay;
      if (blocks[i].flash < 0.01) blocks[i].flash = 0;
    }
    if (blocks[i].settle) {
      blocks[i].settle *= settleDecay;
      if (blocks[i].settle < 0.01) blocks[i].settle = 0;
    }
  }
  for (var f = fragments.length - 1; f >= 0; f--) {
    var fr = fragments[f];
    fr.vy += 1500 * dt;
    fr.dy += fr.vy * dt;
    fr.rot += fr.vr * dt;
    if (fr.dy > H * 0.75) fr.alpha = Math.max(0, fr.alpha - dt * 2.4);
    if (fr.alpha <= 0 || fr.dy > H + 240) fragments.splice(f, 1);
  }
  for (var s = shards.length - 1; s >= 0; s--) {
    var sh = shards[s];
    sh.life += dt;
    sh.vy += 1150 * dt;
    sh.x += sh.vx * dt;
    sh.y += sh.vy * dt;
    sh.rot += sh.vr * dt;
    if (sh.life >= sh.ttl) {
      shards[s] = shards[shards.length - 1];
      shards.pop();
      if (shardPool.length < 160) shardPool.push(sh);
    }
  }
  for (var r = rings.length - 1; r >= 0; r--) {
    rings[r].t += dt * 1.7;
    if (rings[r].t >= 1) rings.splice(r, 1);
  }
  if (state === "falling" && !tasksOpen && !levelsOpen && !shopOpen && !howOpen && !creditsOpen && !profileOpen) {
    fallTimer += dt;
    if (fallTimer > 0.85) { if (lifePromptPending) showLifePrompt(); else gameOver(); }
  }
  if (state === "complete" && !completeShown && !tasksOpen && !levelsOpen && !shopOpen && !howOpen && !creditsOpen && !profileOpen) {
    completeTimer += dt;
    if (completeTimer > 0.8) showLevelComplete();
  }

  updatePaletteTransition(dt);
  if (frameCount % renderEvery === 0) {
    var renderStart = performance.now();
    render(now);
    var renderMs = performance.now() - renderStart;
    renderEma = renderEma * 0.9 + renderMs * 0.1;
    if (rawMs > 0 && rawMs < 250) {
      renderSamples[sampleIdx] = renderMs;
      frameSamples[sampleIdx] = rawMs;
      sampleIdx = (sampleIdx + 1) % renderSamples.length;
      if (sampleCount < renderSamples.length) sampleCount++;
    }
    var perf = window.__glassPerf;
    perf.renderMs = Math.round(renderEma * 10) / 10;
    perf.frameMs = Math.round(frameEma * 10) / 10;
    perf.fps = Math.round(1000 / Math.max(1, frameEma));
    perf.samples = sampleCount;
    if (frameCount % 30 === 0) {
      perf.renderP50 = sampleP(renderSamples, sampleCount, 0.5);
      perf.renderP95 = sampleP(renderSamples, sampleCount, 0.95);
      perf.frameP50 = sampleP(frameSamples, sampleCount, 0.5);
      perf.frameP95 = sampleP(frameSamples, sampleCount, 0.95);
    }
    // Adaptive quality with hysteresis, judged in gameplay only:
    // severe overload steps down at once, moderate overload must
    // persist across two windows, and stepping back up needs four
    // good windows — so quality never oscillates (each change
    // re-bakes caches, which is itself a spike worth avoiding).
    if (qualityWarmup > 0) {
      qualityWarmup -= dt;
    } else if (renderEvery === 1 && !homeOpen && !previewOpen && rawMs > 0 && rawMs < 250) {
      if (qualityCooldown > 0) qualityCooldown -= dt;
      qualityTimer += dt;
      if (qualityTimer > (PERF ? 0.6 : 1.2)) {
        qualityTimer = 0;
        var severe = PERF ? (renderEma > 13 || frameEma > 32) : (renderEma > 16 || frameEma > 34);
        var struggling = PERF ? (renderEma > 8.5 || frameEma > 24) : (renderEma > 11 || frameEma > 24);
        var comfortable = renderEma < 5 && frameEma < 18;
        if (quality < 3 && qualityCooldown <= 0 && (severe || (struggling && ++qualityBadChecks >= (PERF ? 1 : 2)))) {
          qualityBadChecks = 0;
          qualityGoodChecks = 0;
          qualityCooldown = PERF ? 1.5 : 3;
          setQuality(quality + 1);
        } else if (!PERF && quality > 0 && qualityCooldown <= 0 && comfortable) {
          qualityBadChecks = 0;
          if (++qualityGoodChecks >= 4) {
            qualityGoodChecks = 0;
            qualityCooldown = 3;
            setQuality(quality - 1);
          }
        } else {
          if (!struggling) qualityBadChecks = 0;
          if (!comfortable) qualityGoodChecks = 0;
        }
      }
    }
  }
  requestAnimationFrame(frame);
}

/* ---------- input ---------- */
stage.addEventListener("pointerdown", function (e) {
  if (loadingOpen || previewOpen || homeOpen || tasksOpen || levelsOpen || shopOpen || howOpen || creditsOpen || profileOpen) return;
  if (performance.now() < uiGuardUntil) return;
  if (!e.target.closest || e.target.closest("button") || e.target.closest("a") || e.target.closest(".card")) return;
  e.preventDefault();
  if (state === "playing") drop();
  else if (state === "ready") startGame();
});
// pointer-activated buttons give up focus, so a later Space drops a
// slab instead of re-triggering the last tapped button (keyboard
// activation has detail 0 and keeps focus for tab navigation)
document.addEventListener("click", function (e) {
  if (e.detail > 0 && e.target.closest) {
    var btn = e.target.closest("button");
    if (btn && btn.blur) btn.blur();
  }
});
document.addEventListener("keydown", function (e) {
  if (loadingOpen) {
    if (e.code === "Space" || e.code === "Enter") e.preventDefault();
    return;
  }
  if (previewOpen) {
    if (e.target && e.target.closest && e.target.closest("input, button")) return; // typing or picking; Enter submits the form
    if ((e.code === "Space" || e.code === "Enter") && !e.repeat) {
      e.preventDefault();
      enterGame(false);
    }
    return;
  }
  if (e.code === "Escape" && (tasksOpen || levelsOpen || shopOpen || howOpen || creditsOpen || profileOpen)) { closeTasks(); closeLevels(); closeShop(); closeHow(); closeCredits(); closeProfile(); return; }
  if (howOpen || creditsOpen || profileOpen) return;
  if (e.target && e.target.closest && e.target.closest("input, textarea, select")) return;
  if (e.code === "KeyT" && !e.repeat) {
    if (tasksOpen) closeTasks(); else openTasks();
    return;
  }
  if (e.code === "KeyL" && !e.repeat) {
    if (levelsOpen) closeLevels(); else openLevels();
    return;
  }
  if (e.code === "KeyS" && !e.repeat) {
    if (shopOpen) closeShop(); else openShop();
    return;
  }
  if (tasksOpen || levelsOpen || shopOpen || howOpen || creditsOpen || profileOpen) return;
  if (e.code === "Space" || e.code === "Enter") {
    if (e.repeat) return;
    // a keyboard-focused button activates normally outside active
    // play (home menu, game-over / complete / life cards)
    if (state !== "playing" && document.activeElement &&
        (document.activeElement.tagName === "BUTTON" || document.activeElement.tagName === "A")) return;
    e.preventDefault();
    if (homeOpen) {
      if (allLevelsDone()) startEndless();
      else startLevel(continueLevel());
    }
    else if (state === "playing") drop();
    else if (state === "ready" || state === "over") startGame();
    else if (state === "complete" && completeShown) {
      if (currentLevel >= LEVELS.length - 1) startEndless();
      else startLevel(currentLevel + 1);
    }
  }
});
document.addEventListener("visibilitychange", function () {
  lastTime = performance.now();
});

/* loading screen: short clear-glass splash, then reveal the opening preview */
function runLoader() {
  var overlay = document.getElementById("loaderOverlay");
  var fill = document.getElementById("loaderFill");
  var pct = document.getElementById("loaderPct");
  var status = document.getElementById("loaderStatus");
  if (!overlay) { loadingOpen = false; document.body.classList.remove("loading"); return; }
  var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var duration = reduced ? 350 : 1500;
  var steps = [
    [0, "Polishing glass…"],
    [38, "Building your place…"],
    [72, "Stacking slabs…"],
    [100, "Ready"]
  ];
  var start = null;
  var finished = false;
  function finish() {
    if (finished) return;
    finished = true;
    if (fill) fill.style.width = "100%";
    if (pct) pct.textContent = "100%";
    if (status) status.textContent = "Ready";
    loadingOpen = false;
    document.body.classList.remove("loading");
    document.getElementById("previewOverlay").removeAttribute("aria-hidden");
    overlay.classList.add("done");
    overlay.setAttribute("aria-hidden", "true");
    window.setTimeout(function () {
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
    }, 650);
  }
  function tick(now) {
    if (finished) return;
    if (start === null) start = now;
    var t = Math.min(1, (now - start) / duration);
    var eased = 1 - Math.pow(1 - t, 3);
    var value = Math.round(eased * 100);
    if (fill) fill.style.width = value + "%";
    if (pct) pct.textContent = value + "%";
    if (status) {
      var label = steps[0][1];
      for (var i = 0; i < steps.length; i++) {
        if (value >= steps[i][0]) label = steps[i][1];
      }
      if (status.textContent !== label) status.textContent = label;
    }
    if (t < 1) requestAnimationFrame(tick);
    else window.setTimeout(finish, reduced ? 60 : 160);
  }
  requestAnimationFrame(tick);
  window.setTimeout(finish, duration + 2500);
}

function enterGame() {
  if (!previewOpen || loadingOpen) return;
  guardUi();
  var nameInput = document.getElementById("playerName");
  var typed = nameInput ? nameInput.value.trim().slice(0, 18) : "";
  playerName = typed || "Player";
  updateStartCard();
  previewOpen = false;
  ensureAudio();
  tone(740, 0.16, "sine", 0.1);
  tone(1108, 0.22, "sine", 0.1, null, 0.09);
  buzz(14);
  var previewOverlay = document.getElementById("previewOverlay");
  previewOverlay.classList.add("hide");
  previewOverlay.setAttribute("aria-hidden", "true");
  document.body.classList.remove("previewing");
  syncHudAria();
  showHome(false);
}
document.getElementById("loginForm").addEventListener("submit", function (e) {
  e.preventDefault();
  enterGame();
});
document.getElementById("homeBtn").addEventListener("click", function () {
  ensureAudio();
  tone(659, 0.14, "sine", 0.1);
  buzz(10);
  showHome(true);
});
document.getElementById("howBtn").addEventListener("click", openHow);
document.getElementById("creditsBtn").addEventListener("click", openCredits);
document.getElementById("closeCreditsBtn").addEventListener("click", closeCredits);
creditsOverlay.addEventListener("pointerdown", function (e) {
  if (e.target === creditsOverlay) closeCredits();
});
document.getElementById("closeHowBtn").addEventListener("click", closeHow);
document.getElementById("howGotItBtn").addEventListener("click", closeHow);
howOverlay.addEventListener("pointerdown", function (e) {
  if (e.target === howOverlay) closeHow();
});
document.getElementById("startBtn").addEventListener("click", function () {
  if (allLevelsDone()) startEndless();
  else startLevel(continueLevel());
});
document.getElementById("againBtn").addEventListener("click", startGame);
document.getElementById("useLifeBtn").addEventListener("click", useLife);
document.getElementById("lifeRetryBtn").addEventListener("click", function () { hideLifePrompt(); startGame(); });
document.getElementById("lifeHomeBtn").addEventListener("click", function () { hideLifePrompt(); showHome(true); });
document.getElementById("startLevelsBtn").addEventListener("click", openLevels);
document.getElementById("closeLevelsBtn").addEventListener("click", closeLevels);
coinPillEl.addEventListener("click", function () { openShop(); });
document.getElementById("homeCoinsBtn").addEventListener("click", function () { openShop(); });
document.getElementById("startPlacesBtn").addEventListener("click", function () { openShop("places"); });
document.getElementById("startShapesBtn").addEventListener("click", function () { openShop("shapes"); });
document.getElementById("overHomeBtn").addEventListener("click", function () { showHome(true); });
document.getElementById("completeHomeBtn").addEventListener("click", function () { showHome(true); });
document.getElementById("closeShopBtn").addEventListener("click", closeShop);
shopOverlay.addEventListener("pointerdown", function (e) {
  if (e.target === shopOverlay) closeShop();
});
levelBarEl.addEventListener("click", openLevels);
document.getElementById("startEndlessBtn").addEventListener("click", startEndless);
document.getElementById("levelsEndlessBtn").addEventListener("click", startEndless);
document.getElementById("replayLevelBtn").addEventListener("click", function () { startLevel(currentLevel); });
document.getElementById("nextLevelBtn").addEventListener("click", function () {
  if (currentLevel >= LEVELS.length - 1) startEndless();
  else startLevel(currentLevel + 1);
});
levelsOverlay.addEventListener("pointerdown", function (e) {
  if (e.target === levelsOverlay) closeLevels();
});
tasksBtn.addEventListener("click", openTasks);
document.getElementById("startTasksBtn").addEventListener("click", openTasks);
document.getElementById("closeTasksBtn").addEventListener("click", closeTasks);
tasksOverlay.addEventListener("pointerdown", function (e) {
  if (e.target === tasksOverlay) closeTasks();
});
document.getElementById("restartBtn").addEventListener("click", function () {
  ensureAudio();
  startGame();
});
var soundBtn = document.getElementById("soundBtn");
var homeSoundBtn = document.getElementById("homeSoundBtn");
function toggleSound() {
  muted = !muted;
  soundBtn.classList.toggle("muted", muted);
  homeSoundBtn.classList.toggle("muted", muted);
  var label = muted ? "Unmute sound" : "Toggle sound";
  soundBtn.setAttribute("aria-label", label);
  homeSoundBtn.setAttribute("aria-label", label);
  if (!muted) ensureAudio();
}
soundBtn.addEventListener("click", toggleSound);
homeSoundBtn.addEventListener("click", toggleSound);

applyGrade();
reset();
state = "ready";
updateHud();
renderTasks();
renderLevels();
renderShop();
document.body.setAttribute("data-place", scenePlace);
document.body.classList.add("previewing");
buildProfilePickers();
updateStartCard();
requestAnimationFrame(frame);
runLoader();
