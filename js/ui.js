/* Glass Stack — UI panels: tasks & claiming, shop, level map, profile/avatars,
   home screen and start card.
   Classic script, loaded in order from index.html — shares global scope
   with the other js/ files (no modules, so file:// works too). */
"use strict";

/* ---------- renewing tasks + claimable coins ---------- */
function claimableCount() {
  var n = 0;
  for (var i = 0; i < activeTasks.length; i++) if (activeTasks[i].claimable) n++;
  return n;
}
function pendingCoins() {
  var n = 0;
  for (var i = 0; i < activeTasks.length; i++) {
    if (activeTasks[i].claimable) n += activeTasks[i].claimAmount || 0;
  }
  return n;
}
function updateRunCap() {
  var valueEl = document.getElementById("runCapValue");
  if (!valueEl) return;
  valueEl.textContent = runCoins + " / " + RUN_COIN_CAP;
  document.getElementById("runCapFill").style.width =
    Math.min(100, (runCoins / RUN_COIN_CAP) * 100) + "%";
  document.getElementById("runCapNote").textContent = runCoins >= RUN_COIN_CAP
    ? "Cap reached for this run — claim what's waiting, then start a new run to earn more."
    : "Coins earned this run from tasks and level rewards (" + (RUN_COIN_CAP - runCoins) + " left before the cap). Claim task coins anytime here.";
}
function runCoinSummary() {
  var waiting = pendingCoins();
  return "Run coins " + runCoins + "/" + RUN_COIN_CAP +
    (waiting > 0 ? " · ★" + waiting + " waiting to claim in Tasks" : "");
}
function updateTaskBadge(popBadge) {
  var waiting = claimableCount();
  taskBadgeEl.textContent = String(waiting);
  taskBadgeEl.hidden = waiting === 0;
  taskBadgeEl.classList.toggle("waiting", waiting > 0);
  tasksBtn.setAttribute("aria-label", "View tasks, " + tasksDoneTotal + " completed, " +
    coins + " coins" + (waiting ? ", " + waiting + " reward" + (waiting === 1 ? "" : "s") + " waiting to claim" : ""));
  document.getElementById("tasksCount").textContent = waiting
    ? "★ " + pendingCoins() + " to claim"
    : tasksDoneTotal + " done";
  updateRunCap();
  if (homeOpen) updateStartCard();
  if (popBadge && taskBadgeEl.animate) {
    taskBadgeEl.animate(
      [{ transform: "scale(1.55)" }, { transform: "scale(1)" }],
      { duration: 320, easing: "cubic-bezier(.34,1.56,.64,1)" }
    );
  }
}

function taskProgress(t) {
  var val = taskMetric(t.type);
  var span = Math.max(1, t.target - t.baseline);
  var pct = Math.max(0, Math.min(100, Math.round(((val - t.baseline) / span) * 100)));
  var shown = t.absolute
    ? Math.min(val, t.target) + "/" + t.target
    : Math.min(Math.max(0, val - t.baseline), span) + "/" + span;
  return { pct: pct, shown: shown };
}

function renderTasks() {
  var nextUid = null, bestPct = -1;
  for (var i = 0; i < activeTasks.length; i++) {
    if (activeTasks[i].claimable) continue;
    var pr = taskProgress(activeTasks[i]);
    if (pr.pct > bestPct) { bestPct = pr.pct; nextUid = activeTasks[i].uid; }
  }
  var html = "";
  for (var j = 0; j < activeTasks.length; j++) {
    var t = activeTasks[j];
    if (t.claimable) {
      html +=
        '<div class="task-item done claimable">' +
          '<span class="task-check"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"></path></svg></span>' +
          '<div class="task-main">' +
            '<div class="task-name-row"><span class="task-name">' + t.name + '</span><span class="task-tag">REWARD READY</span></div>' +
            '<p class="task-desc">' + t.desc + (t.capped ? " · trimmed by the " + RUN_COIN_CAP + "-coin run cap" : "") + "</p>" +
            '<div class="task-bar"><div class="task-fill" style="width:100%"></div></div>' +
            '<button type="button" class="claim-btn" data-claim="' + t.uid + '" aria-label="Claim ' + t.claimAmount + ' coins for ' + t.name + '">Claim <span aria-hidden="true">★</span>' + t.claimAmount + " coins</button>" +
          "</div>" +
          '<span class="task-progress">DONE</span>' +
        "</div>";
      continue;
    }
    var prog = taskProgress(t);
    var tag = t.uid === nextUid ? '<span class="task-tag">NEXT UP</span>' : "";
    html +=
      '<div class="task-item">' +
        '<span class="task-check"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"></path></svg></span>' +
        '<div class="task-main">' +
          '<div class="task-name-row"><span class="task-name">' + t.name + "</span>" + tag + "</div>" +
          '<p class="task-desc">' + t.desc + "</p>" +
          '<div class="task-bar"><div class="task-fill" style="width:' + prog.pct + '%"></div></div>' +
          '<span class="task-reward"><span class="mini-coin" aria-hidden="true">★</span>+' + t.reward + " coins to claim</span>" +
        "</div>" +
        '<span class="task-progress">' + prog.shown + "</span>" +
      "</div>";
  }
  taskListEl.innerHTML = html;
  var claimBtns = taskListEl.querySelectorAll(".claim-btn");
  for (var c = 0; c < claimBtns.length; c++) {
    claimBtns[c].addEventListener("click", function () {
      claimTask(Number(this.getAttribute("data-claim")));
    });
  }
  updateTaskBadge(false);
}

function claimTask(uid) {
  if (performance.now() - lastClaimAt < 320) return;
  for (var i = 0; i < activeTasks.length; i++) {
    var t = activeTasks[i];
    if (t.uid !== uid || !t.claimable) continue;
    lastClaimAt = performance.now();
    coins += t.claimAmount;
    // collecting the reward is what renews the task
    activeTasks[i] = makeTask(nextTaskType(t.type));
    ensureAudio();
    tone(988, 0.16, "sine", 0.12);
    tone(1319, 0.2, "sine", 0.12, null, 0.08);
    tone(1760, 0.3, "sine", 0.11, null, 0.16);
    buzz([16, 36, 16]);
    updateHud();
    renderTasks();
    updateTaskBadge(true);
    if (coinPillEl.animate) {
      coinPillEl.animate(
        [{ transform: "scale(1.16)" }, { transform: "scale(1)" }],
        { duration: 340, easing: "cubic-bezier(.34,1.56,.64,1)" }
      );
    }
    return;
  }
}

function showNextToast() {
  if (!toastQueue.length) { toastShowing = false; return; }
  toastShowing = true;
  var item = toastQueue.shift();
  document.getElementById("taskToastKicker").textContent = item.reward <= 0
    ? "TASK COMPLETE · RUN CAP " + RUN_COIN_CAP + " REACHED"
    : "TASK COMPLETE · CLAIM ★" + item.reward + " IN TASKS" + (item.capped ? " · RUN CAP" : "");
  taskToastNameEl.textContent = item.name;
  taskToastEl.classList.add("show");
  setTimeout(function () {
    taskToastEl.classList.remove("show");
    setTimeout(showNextToast, 280);
  }, 2200);
}

function checkTasks() {
  var completedNow = 0;
  for (var i = 0; i < activeTasks.length; i++) {
    var t = activeTasks[i];
    if (t.claimable) continue; // reward waiting — renews only when claimed
    if (taskMetric(t.type) >= t.target) {
      tasksDoneTotal += 1;
      taskTier[t.type] = (taskTier[t.type] || 0) + 1;
      // coins are NOT credited here: the reward becomes claimable,
      // trimmed by whatever is left of this run's coin cap
      var amount = Math.min(t.reward, Math.max(0, RUN_COIN_CAP - runCoins));
      runCoins += amount;
      coinsEarnedTotal += amount;
      completedThisRun.push(t.name);
      toastQueue.push({ name: t.name, reward: amount, capped: amount < t.reward });
      completedNow += 1;
      if (amount > 0) {
        t.claimable = true;
        t.claimAmount = amount;
        t.capped = amount < t.reward;
      } else {
        // cap already reached: nothing to claim, renew right away
        activeTasks[i] = makeTask(nextTaskType(t.type));
      }
    }
  }
  if (!completedNow) return;
  // reward: widen the tower top and the incoming slab a little per task
  var top = topBlock();
  for (var k = 0; k < completedNow; k++) {
    top.w = Math.min(capSize(), top.w + 0.1);
    top.d = Math.min(capSize(), top.d + 0.1);
    if (moving) {
      moving.w = Math.min(capSize(), moving.w + 0.1);
      moving.d = Math.min(capSize(), moving.d + 0.1);
    }
  }
  top.flash = 1;
  var pt = proj(top.x, top.z, blocks.length);
  burstShards(pt.x, pt.y, 45, 22, 300);
  tone(880, 0.18, "sine", 0.12);
  tone(1174, 0.22, "sine", 0.12, null, 0.09);
  tone(1568, 0.34, "sine", 0.12, null, 0.18);
  buzz([18, 40, 18]);
  updateTaskBadge(true);
  updateHud();
  if (tasksOpen) renderTasks();
  if (!toastShowing) showNextToast();
}

function openTasks() {
  ensureAudio();
  closeLevels(); closeShop(); closeHow(); closeCredits(); closeProfile();
  tasksOpen = true;
  renderTasks();
  tasksOverlay.classList.remove("hide");
  tasksOverlay.setAttribute("aria-hidden", "false");
}
function closeTasks() {
  guardUi();
  tasksOpen = false;
  tasksOverlay.classList.add("hide");
  tasksOverlay.setAttribute("aria-hidden", "true");
  lastTime = performance.now();
}

/* ---------- shop ---------- */
function shopPriceHtml(item, owned, equipped) {
  if (equipped) return '<span class="shop-price">EQUIPPED</span>';
  if (owned) return '<span class="shop-price">EQUIP</span>';
  return '<span class="shop-price"><span class="mini-coin" aria-hidden="true">★</span>' + item.price + " coins</span>";
}
function renderShop() {
  var html = '<h3 class="shop-section">EXTRA LIVES</h3>';
  html +=
    '<button type="button" class="shop-card life-card' + (lives >= MAX_LIVES ? " owned" : coins < lifePrice() ? " cant-afford" : "") + '" data-kind="life" data-id="life" aria-label="Buy an extra life for ' + lifePrice() + ' coins. You have ' + lives + ' of ' + MAX_LIVES + '">' +
      '<span class="life-heart" aria-hidden="true">♥</span>' +
      '<span class="life-main"><span class="shop-name">Extra Life · ' + lives + "/" + MAX_LIVES + "</span>" +
      '<span class="shop-desc">Miss the tower and choose Use Life to keep stacking from the same tower.</span></span>' +
      (lives >= MAX_LIVES
        ? '<span class="shop-price">MAX LIVES</span>'
        : '<span class="shop-price"><span class="mini-coin" aria-hidden="true">★</span>' + lifePrice() + " coins</span>") +
    "</button>";
  html += '<h3 class="shop-section">PLACES</h3><div class="shop-grid">';
  for (var i = 0; i < PLACES.length; i++) {
    var pl = PLACES[i];
    var plOwned = !!ownedPlaces[pl.id], plEq = equippedPlace === pl.id;
    html +=
      '<button type="button" class="shop-card' + (plEq ? " equipped" : plOwned ? " owned" : coins < pl.price ? " cant-afford" : "") + '" data-kind="place" data-id="' + pl.id + '" aria-label="' + pl.name + (plEq ? ", equipped" : plOwned ? ", owned, tap to equip" : ", " + pl.price + " coins") + '">' +
        '<span class="shop-preview" style="background:' + pl.preview + '" aria-hidden="true"></span>' +
        '<span class="shop-name">' + pl.name + "</span>" +
        '<span class="shop-desc">' + pl.desc + "</span>" +
        shopPriceHtml(pl, plOwned, plEq) +
      "</button>";
  }
  html += '</div><h3 class="shop-section">SLAB SHAPES</h3><div class="shop-grid">';
  for (var j = 0; j < SHAPES.length; j++) {
    var sh = SHAPES[j];
    var shOwned = !!ownedShapes[sh.id], shEq = equippedShape === sh.id;
    html +=
      '<button type="button" class="shop-card' + (shEq ? " equipped" : shOwned ? " owned" : coins < sh.price ? " cant-afford" : "") + '" data-kind="shape" data-id="' + sh.id + '" aria-label="' + sh.name + (shEq ? ", equipped" : shOwned ? ", owned, tap to equip" : ", " + sh.price + " coins") + '">' +
        '<span class="shop-preview" aria-hidden="true"><span class="shape-preview shape-' + sh.id + '"></span></span>' +
        '<span class="shop-name">' + sh.name + "</span>" +
        '<span class="shop-desc">' + sh.desc + "</span>" +
        shopPriceHtml(sh, shOwned, shEq) +
      "</button>";
  }
  html += "</div>";
  document.getElementById("shopBody").innerHTML = html;
  document.getElementById("shopCoins").textContent = String(coins);
  var cards = document.querySelectorAll("#shopBody .shop-card");
  for (var c = 0; c < cards.length; c++) {
    cards[c].addEventListener("click", function () {
      buyItem(this.getAttribute("data-kind"), this.getAttribute("data-id"), this);
    });
  }
}
function shopNote(text) {
  document.getElementById("shopNote").textContent = text || "";
}
function cantAfford(cardEl, price) {
  shopNote("Need " + (price - coins) + " more coins — finish tasks and claim their rewards (max " + RUN_COIN_CAP + " per run).");
  if (cardEl) {
    cardEl.classList.remove("shake");
    void cardEl.offsetWidth;
    cardEl.classList.add("shake");
  }
  tone(220, 0.18, "sine", 0.1, 160);
  buzz(30);
}
function boughtSound() {
  tone(988, 0.16, "sine", 0.12);
  tone(1319, 0.2, "sine", 0.12, null, 0.08);
  tone(1760, 0.3, "sine", 0.11, null, 0.16);
  buzz([16, 36, 16]);
}
function buyItem(kind, id, cardEl) {
  if (performance.now() - lastBuyAt < 320) return; // no double-charge on rapid taps
  ensureAudio();
  if (kind === "life") {
    if (lives >= MAX_LIVES) { shopNote("You already hold the max of " + MAX_LIVES + " extra lives."); return; }
    var price = lifePrice();
    if (coins < price) { cantAfford(cardEl, price); return; }
    coins -= price;
    lives += 1;
    lastBuyAt = performance.now();
    boughtSound();
    updateHud();
    renderShop();
    shopNote("Extra life added — " + lives + "/" + MAX_LIVES + ". On a miss, choose Use Life to continue.");
    return;
  }
  var list = kind === "place" ? PLACES : SHAPES;
  var ownedMap = kind === "place" ? ownedPlaces : ownedShapes;
  var item = null;
  for (var i = 0; i < list.length; i++) if (list[i].id === id) item = list[i];
  if (!item) return;
  var wasOwned = !!ownedMap[id];
  if (!wasOwned) {
    if (coins < item.price) { cantAfford(cardEl, item.price); return; }
    coins -= item.price;
    ownedMap[id] = true;
  }
  if (kind === "place") {
    equippedPlace = id;
    setScenePlace(id);
  } else {
    equippedShape = id;
  }
  lastBuyAt = performance.now();
  if (wasOwned) tone(740, 0.14, "sine", 0.1);
  else boughtSound();
  updateHud();
  renderShop();
  shopNote((wasOwned ? "Equipped " : "Bought and equipped ") + item.name + ".");
}
function openShop(section) {
  ensureAudio();
  closeTasks(); closeLevels(); closeHow(); closeCredits(); closeProfile();
  shopOpen = true;
  shopNote("");
  renderShop();
  shopOverlay.classList.remove("hide");
  shopOverlay.setAttribute("aria-hidden", "false");
  var body = document.getElementById("shopBody");
  if (body) {
    body.scrollTop = 0;
    if (section) {
      // #shopBody is position:relative, so offsetTop is measured
      // inside the scroller — land exactly on the section header
      // (Places shows Sky Glass + Sunset Bay first, not mid-grid)
      var heads = body.querySelectorAll(".shop-section");
      for (var i = 0; i < heads.length; i++) {
        if (heads[i].textContent.toLowerCase().indexOf(section) !== -1) {
          body.scrollTop = Math.max(0, heads[i].offsetTop - 4);
          break;
        }
      }
    }
  }
}
function closeShop() {
  guardUi();
  shopOpen = false;
  shopOverlay.classList.add("hide");
  shopOverlay.setAttribute("aria-hidden", "true");
  lastTime = performance.now();
}

/* ---------- levels UI ---------- */
function starsHtml(n, pop) {
  var html = "";
  for (var i = 1; i <= 3; i++) {
    html += '<span class="' + (pop ? "star-pop " : "") + (i <= n ? "" : "dim") + '">★</span>';
  }
  return html;
}
function renderLevels() {
  var html = "";
  for (var i = 0; i < LEVELS.length; i++) {
    if (i % 10 === 0) {
      var chapterNames = ["FIRST STACK", "RISING GLASS", "CRYSTAL HEIGHTS", "MASTER STACK", "ETERNAL SUMMIT"];
      var chapterDone = 0;
      for (var ci = i; ci < Math.min(i + 10, LEVELS.length); ci++) if (levelStars[ci] > 0) chapterDone++;
      html += '<div class="level-chapter"><span>' +
        "CHAPTER " + (i / 10 + 1) + " · " + chapterNames[i / 10] +
        "</span><small>" + chapterDone + "/10 cleared</small></div>";
    }
    var def = LEVELS[i];
    var locked = i > unlockedUpTo;
    var done = levelStars[i] > 0;
    var isCurrent = mode === "level" && i === currentLevel && !locked;
    html +=
      '<button type="button" class="level-tile' + (locked ? " locked" : "") + (isCurrent ? " current" : "") + '"' +
      ' data-level="' + i + '"' + (locked ? " disabled" : "") +
      ' aria-label="Level ' + (i + 1) + ", " + def.name + (locked ? ", locked. Clear level " + i + " to unlock" : ", goal " + def.goal + " slabs" + (done ? ", " + levelStars[i] + " of 3 stars" : "")) + '">' +
      (done ? '<span class="done-badge"><svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"></path></svg></span>' : "") +
      '<span class="num">' + (locked
        ? '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2.5"></rect><path d="M8 11V8a4 4 0 0 1 8 0v3"></path></svg>'
        : (i + 1)) + "</span>" +
      '<span class="lname">' + def.name + "</span>" +
      '<span class="goal">Goal ' + def.goal + " slabs</span>" +
      '<span class="tile-stars">' + (locked ? "" : starsHtml(levelStars[i], false)) + "</span>" +
      "</button>";
  }
  levelGridEl.innerHTML = html;
  document.getElementById("levelsCount").textContent = completedLevelCount() + "/" + LEVELS.length;
  var tiles = levelGridEl.querySelectorAll(".level-tile:not(.locked)");
  for (var t = 0; t < tiles.length; t++) {
    tiles[t].addEventListener("click", function () {
      startLevel(parseInt(this.getAttribute("data-level"), 10));
    });
  }
}
function openLevels() {
  ensureAudio();
  closeTasks(); closeShop(); closeHow(); closeCredits(); closeProfile();
  levelsOpen = true;
  renderLevels();
  levelsOverlay.classList.remove("hide");
  levelsOverlay.setAttribute("aria-hidden", "false");
  // land the map on the level you are up to, not always at the top
  var target = levelGridEl.querySelector('.level-tile[data-level="' + continueLevel() + '"]');
  if (target) {
    requestAnimationFrame(function () {
      // #levelGrid is position:relative: offsetTop is inside the
      // scroller; leave room for the chapter header above the tile.
      // Jump instantly on open (smooth is for finger scrolling).
      levelGridEl.style.scrollBehavior = "auto";
      levelGridEl.scrollTop = Math.max(0, target.offsetTop - 54);
      levelGridEl.style.scrollBehavior = "";
    });
  }
}
function closeLevels() {
  guardUi();
  levelsOpen = false;
  levelsOverlay.classList.add("hide");
  levelsOverlay.setAttribute("aria-hidden", "true");
  lastTime = performance.now();
}
var howOverlay = document.getElementById("howOverlay");
function openHow() {
  ensureAudio();
  closeTasks(); closeLevels(); closeShop(); closeCredits(); closeProfile();
  howOpen = true;
  howOverlay.classList.remove("hide");
  howOverlay.setAttribute("aria-hidden", "false");
  var list = howOverlay.querySelector(".how-list");
  if (list) list.scrollTop = 0;
  document.getElementById("closeHowBtn").focus();
}
function closeHow() {
  if (!howOpen) return;
  guardUi();
  howOpen = false;
  howOverlay.classList.add("hide");
  howOverlay.setAttribute("aria-hidden", "true");
  lastTime = performance.now();
}
var creditsOverlay = document.getElementById("creditsOverlay");
function openCredits() {
  ensureAudio();
  closeTasks(); closeLevels(); closeShop(); closeHow(); closeProfile();
  tone(740, 0.14, "sine", 0.09);
  creditsOpen = true;
  creditsOverlay.classList.remove("hide");
  creditsOverlay.setAttribute("aria-hidden", "false");
}
function closeCredits() {
  if (!creditsOpen) return;
  guardUi();
  creditsOpen = false;
  creditsOverlay.classList.add("hide");
  creditsOverlay.setAttribute("aria-hidden", "true");
  lastTime = performance.now();
}
function placeName(id) {
  for (var i = 0; i < PLACES.length; i++) if (PLACES[i].id === id) return PLACES[i].name;
  return id;
}
function shapeName(id) {
  for (var i = 0; i < SHAPES.length; i++) if (SHAPES[i].id === id) return SHAPES[i].name;
  return id;
}

/* ---------- player profile: name, avatar, frame + age in edit popup only (session only) ----------
   Six original glass avatars drawn as inline SVG (no images) and five
   frame styles. The login window picks them, the home top chip shows
   avatar-in-frame + name and Best, and tapping the chip opens the edit
   popup. Nothing is stored beyond this session. */
var AVATARS = [
  { name: "Sky Slab",     a: "#38bdf8", b: "#6366f1" },
  { name: "Mint Sprout",  a: "#34d399", b: "#0d9488" },
  { name: "Sunset Cat",   a: "#ffb25e", b: "#ff6b8a" },
  { name: "Sakura Bunny", a: "#f9a8d4", b: "#a855f7" },
  { name: "Ocean Bot",    a: "#22d3ee", b: "#2563eb" },
  { name: "Golden Star",  a: "#fbbf24", b: "#f97316" }
];
var FRAMES = ["Clear Glass", "Gold Crown", "Neon Violet", "Mint Ring", "Sunset Glow"];
function avatarFace(i) {
  var eyes = '<circle cx="24" cy="37" r="3.4" fill="#10233b"/><circle cx="40" cy="37" r="3.4" fill="#10233b"/>' +
    '<circle cx="25.2" cy="35.8" r="1.15" fill="#fff"/><circle cx="41.2" cy="35.8" r="1.15" fill="#fff"/>';
  var smile = '<path d="M26 45q6 5 12 0" fill="none" stroke="#10233b" stroke-width="2.8" stroke-linecap="round"/>';
  var cheeks = '<ellipse cx="16.5" cy="44" rx="4" ry="2.6" fill="rgba(255,143,178,.85)"/><ellipse cx="47.5" cy="44" rx="4" ry="2.6" fill="rgba(255,143,178,.85)"/>';
  var top = "", face = eyes + smile + cheeks;
  if (i === 0) {
    top = '<rect x="17" y="6" width="30" height="10" rx="4" fill="rgba(255,255,255,.55)" stroke="rgba(255,255,255,.95)" stroke-width="1.6" transform="rotate(-6 32 11)"/>' +
      '<rect x="19" y="53" width="26" height="5.5" rx="2.75" fill="rgba(255,255,255,.4)"/>';
  } else if (i === 1) {
    top = '<path d="M32 21q1-7 4-10" fill="none" stroke="#15803d" stroke-width="3" stroke-linecap="round"/>' +
      '<ellipse cx="24" cy="12" rx="7.5" ry="4.2" fill="#4ade80" stroke="rgba(255,255,255,.8)" stroke-width="1.4" transform="rotate(-28 24 12)"/>' +
      '<ellipse cx="41" cy="10" rx="7.5" ry="4.2" fill="#22c55e" stroke="rgba(255,255,255,.8)" stroke-width="1.4" transform="rotate(24 41 10)"/>';
  } else if (i === 2) {
    top = '<polygon points="13,24 17,7 29,16" fill="#ff8a5c" stroke="rgba(255,255,255,.85)" stroke-width="1.6" stroke-linejoin="round"/>' +
      '<polygon points="51,24 47,7 35,16" fill="#ff8a5c" stroke="rgba(255,255,255,.85)" stroke-width="1.6" stroke-linejoin="round"/>' +
      '<polygon points="17.5,19 19.5,11.5 25,15.5" fill="#ffd1dc"/><polygon points="46.5,19 44.5,11.5 39,15.5" fill="#ffd1dc"/>';
    face = eyes + cheeks +
      '<polygon points="29.5,43 34.5,43 32,46.5" fill="#e11d63"/>' +
      '<path d="M32 46.5q-1 3-4.5 2.5M32 46.5q1 3 4.5 2.5" fill="none" stroke="#10233b" stroke-width="2.2" stroke-linecap="round"/>' +
      '<path d="M6 40l9 1.5M7 47l8.5-1M58 40l-9 1.5M57 47l-8.5-1" stroke="rgba(255,255,255,.85)" stroke-width="1.8" stroke-linecap="round"/>';
  } else if (i === 3) {
    top = '<ellipse cx="21" cy="13" rx="5.6" ry="11.5" fill="#fbcfe8" stroke="rgba(255,255,255,.9)" stroke-width="1.6" transform="rotate(-9 21 13)"/>' +
      '<ellipse cx="43" cy="13" rx="5.6" ry="11.5" fill="#fbcfe8" stroke="rgba(255,255,255,.9)" stroke-width="1.6" transform="rotate(9 43 13)"/>' +
      '<ellipse cx="21" cy="14" rx="2.6" ry="7.5" fill="#f472b6" transform="rotate(-9 21 14)"/>' +
      '<ellipse cx="43" cy="14" rx="2.6" ry="7.5" fill="#f472b6" transform="rotate(9 43 14)"/>';
  } else if (i === 4) {
    top = '<path d="M32 19V10" stroke="rgba(255,255,255,.9)" stroke-width="3" stroke-linecap="round"/>' +
      '<circle cx="32" cy="7.5" r="4.2" fill="#67e8f9" stroke="#fff" stroke-width="1.6"/>';
    face = '<rect x="15" y="26" width="34" height="20" rx="10" fill="rgba(8,30,55,.62)" stroke="rgba(255,255,255,.55)" stroke-width="1.4"/>' +
      '<rect x="21" y="33" width="6" height="7" rx="3" fill="#67e8f9"/><rect x="37" y="33" width="6" height="7" rx="3" fill="#67e8f9"/>' +
      '<path d="M27 53h10" stroke="rgba(255,255,255,.9)" stroke-width="2.6" stroke-linecap="round"/>';
  } else if (i === 5) {
    top = '<polygon points="17,21 21,8 28,16 32,6.5 36,16 43,8 47,21" fill="#ffd23f" stroke="#d97706" stroke-width="1.8" stroke-linejoin="round"/>' +
      '<circle cx="32" cy="17.5" r="2.2" fill="#f472b6"/>' +
      '<path d="M52 30l1.4 3.4 3.4 1.4-3.4 1.4L52 39.6l-1.4-3.4-3.4-1.4 3.4-1.4z" fill="#fff7cc"/>';
  }
  return '<svg viewBox="0 0 64 64" aria-hidden="true">' + top + face + "</svg>";
}
function renderAvatar(el, avatar, frame, extraClass) {
  if (!el) return;
  var key = avatar + ":" + frame;
  if (el.getAttribute("data-avatar-key") === key) return;
  el.setAttribute("data-avatar-key", key);
  el.className = (extraClass ? extraClass + " " : "") + "avatar-frame frame-" + frame;
  var def = AVATARS[avatar] || AVATARS[0];
  el.innerHTML = '<span class="avatar-face" style="--av-a:' + def.a + ";--av-b:" + def.b + '">' + avatarFace(avatar) + "</span>";
}
function buildPicker(containerId, kind, onPick) {
  var box = document.getElementById(containerId);
  if (!box) return;
  var count = kind === "avatar" ? AVATARS.length : FRAMES.length;
  box.innerHTML = "";
  for (var i = 0; i < count; i++) {
    (function (idx) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "picker-opt";
      btn.setAttribute("role", "radio");
      btn.setAttribute("aria-checked", "false");
      btn.setAttribute("aria-label", kind === "avatar" ? AVATARS[idx].name + " avatar" : FRAMES[idx] + " frame");
      btn.title = kind === "avatar" ? AVATARS[idx].name : FRAMES[idx];
      btn.innerHTML = '<span class="avatar-frame frame-0" aria-hidden="true"></span>';
      btn.addEventListener("click", function () {
        ensureAudio();
        tone(880, 0.07, "sine", 0.06);
        buzz(6);
        onPick(idx);
      });
      box.appendChild(btn);
    })(i);
  }
}
function syncPicker(prefix, selAvatar, selFrame) {
  var avatarBox = document.getElementById(prefix + "AvatarPicker");
  var frameBox = document.getElementById(prefix + "FramePicker");
  var i, btn;
  if (avatarBox) {
    for (i = 0; i < avatarBox.children.length; i++) {
      btn = avatarBox.children[i];
      btn.classList.toggle("selected", i === selAvatar);
      btn.setAttribute("aria-checked", i === selAvatar ? "true" : "false");
      renderAvatar(btn.children[0], i, 0, "");
    }
  }
  if (frameBox) {
    for (i = 0; i < frameBox.children.length; i++) {
      btn = frameBox.children[i];
      btn.classList.toggle("selected", i === selFrame);
      btn.setAttribute("aria-checked", i === selFrame ? "true" : "false");
      renderAvatar(btn.children[0], selAvatar, i, "");
    }
  }
  var avatarName = document.getElementById(prefix + "AvatarName");
  var frameName = document.getElementById(prefix + "FrameName");
  if (avatarName) avatarName.textContent = AVATARS[selAvatar].name;
  if (frameName) frameName.textContent = FRAMES[selFrame];
  if (prefix === "login") {
    renderAvatar(document.getElementById("loginAvatarPreview"), selAvatar, selFrame, "login-avatar");
  } else {
    renderAvatar(document.getElementById("profileAvatarPreview"), selAvatar, selFrame, "");
  }
}
function buildProfilePickers() {
  buildPicker("loginAvatarPicker", "avatar", function (i) {
    playerAvatar = i;
    syncPicker("login", playerAvatar, playerFrame);
  });
  buildPicker("loginFramePicker", "frame", function (i) {
    playerFrame = i;
    syncPicker("login", playerAvatar, playerFrame);
  });
  buildPicker("editAvatarPicker", "avatar", function (i) {
    draftAvatar = i;
    syncPicker("edit", draftAvatar, draftFrame);
  });
  buildPicker("editFramePicker", "frame", function (i) {
    draftFrame = i;
    syncPicker("edit", draftAvatar, draftFrame);
  });
  syncPicker("login", playerAvatar, playerFrame);
  syncPicker("edit", draftAvatar, draftFrame);
}
function parseAge(raw) {
  var text = String(raw == null ? "" : raw).trim();
  if (!text) return { ok: true, age: null };
  if (!/^\d{1,3}$/.test(text)) return { ok: false, age: null };
  var n = parseInt(text, 10);
  if (n < 3 || n > 120) return { ok: false, age: null };
  return { ok: true, age: n };
}
function renderHomeProfile() {
  renderAvatar(document.getElementById("homeAvatar"), playerAvatar, playerFrame, "");
  document.getElementById("homeProfileName").textContent = playerName;
  document.getElementById("homeProfileSub").textContent = "Best " + best;
  document.getElementById("profileChip").setAttribute("aria-label",
    "Edit profile. " + playerName + ". Best " + best + " slabs");
}
function applyProfile(name, age, avatar, frame) {
  playerName = name;
  playerAge = age;
  playerAvatar = avatar;
  playerFrame = frame;
  syncPicker("login", playerAvatar, playerFrame);
  updateStartCard();
}
var profileOverlay = document.getElementById("profileOverlay");
function updateEditPreviewText() {
  var typed = document.getElementById("editPlayerName").value.trim();
  var age = parseAge(document.getElementById("editPlayerAge").value);
  document.getElementById("profilePreviewText").textContent =
    (typed || "Player") + (age.ok && age.age ? " · Age " + age.age : "") +
    " · " + AVATARS[draftAvatar].name;
}
function openProfile() {
  closeTasks(); closeLevels(); closeShop(); closeHow(); closeCredits();
  draftAvatar = playerAvatar;
  draftFrame = playerFrame;
  document.getElementById("editPlayerName").value =
    playerName === "Player" ? "" : playerName;
  document.getElementById("editPlayerAge").value = playerAge ? String(playerAge) : "";
  document.getElementById("editAgeError").hidden = true;
  syncPicker("edit", draftAvatar, draftFrame);
  updateEditPreviewText();
  profileOpen = true;
  profileOverlay.classList.remove("hide");
  profileOverlay.setAttribute("aria-hidden", "false");
  document.getElementById("closeProfileBtn").focus();
}
function closeProfile() {
  if (!profileOpen) return;
  guardUi();
  profileOpen = false;
  profileOverlay.classList.add("hide");
  profileOverlay.setAttribute("aria-hidden", "true");
  lastTime = performance.now();
}
document.getElementById("profileChip").addEventListener("click", function () {
  ensureAudio();
  tone(659, 0.1, "sine", 0.07);
  buzz(8);
  openProfile();
});
document.getElementById("closeProfileBtn").addEventListener("click", closeProfile);
document.getElementById("cancelProfileBtn").addEventListener("click", closeProfile);
profileOverlay.addEventListener("pointerdown", function (e) {
  if (e.target === profileOverlay) closeProfile();
});
document.getElementById("editPlayerName").addEventListener("input", updateEditPreviewText);
document.getElementById("editPlayerAge").addEventListener("input", function () {
  var input = document.getElementById("editPlayerAge");
  var digits = input.value.replace(/\D/g, "").slice(0, 3);
  if (input.value !== digits) input.value = digits;
  updateEditPreviewText();
});
document.getElementById("profileForm").addEventListener("submit", function (e) {
  e.preventDefault();
  var age = parseAge(document.getElementById("editPlayerAge").value);
  var error = document.getElementById("editAgeError");
  if (!age.ok) {
    error.hidden = false;
    document.getElementById("editPlayerAge").focus();
    buzz(30);
    return;
  }
  error.hidden = true;
  var typed = document.getElementById("editPlayerName").value.trim().slice(0, 18);
  applyProfile(typed || "Player", age.age, draftAvatar, draftFrame);
  ensureAudio();
  tone(740, 0.13, "sine", 0.09);
  tone(1108, 0.18, "sine", 0.09, null, 0.08);
  buzz(14);
  closeProfile();
});

/* home screen status: coins, lives, best, play target, menu subtitles */
function updateStartCard() {
  var main = document.getElementById("homePlayMain");
  if (allLevelsDone()) {
    main.textContent = "Play Endless";
  } else {
    var idx = continueLevel();
    main.textContent = idx === 0 && levelStars[0] === 0
      ? "Play · Level 1"
      : "Continue · Level " + (idx + 1);
  }
  document.getElementById("homeTag").textContent = playerName && playerName !== "Player"
    ? "Stack the glass, " + playerName + ". Claim the coins."
    : "Stack the glass. Claim the coins.";
  document.getElementById("homeCoins").textContent = String(coins);
  document.getElementById("homeCoinsBtn").setAttribute("aria-label",
    "Open shop. " + coins + " coins");
  document.getElementById("homeLives").textContent = lives + "/" + MAX_LIVES;
  renderHomeProfile();
  var stars = 0;
  for (var i = 0; i < levelStars.length; i++) stars += levelStars[i];
  document.getElementById("homeLevelsSub").textContent =
    completedLevelCount() + "/" + LEVELS.length + " cleared" + (stars ? " · ★" + stars : "");
  var waiting = claimableCount();
  var homeBadge = document.getElementById("homeTaskBadge");
  homeBadge.textContent = String(waiting);
  homeBadge.hidden = waiting === 0;
  homeBadge.classList.toggle("waiting", waiting > 0);
  document.getElementById("homeTasksSub").textContent = waiting
    ? "★" + pendingCoins() + " waiting to claim"
    : "Earn coins";
  var ownedPlaceCount = 0;
  for (var pi = 0; pi < PLACES.length; pi++) if (ownedPlaces[PLACES[pi].id]) ownedPlaceCount++;
  document.getElementById("homePlacesSub").textContent = ownedPlaceCount + "/" + PLACES.length + " owned";
  document.getElementById("homePlaySub").textContent = allLevelsDone()
    ? "Every level cleared"
    : continueLevel() === 0 && levelStars[0] === 0 ? "Start stacking" : "Keep climbing";
  document.getElementById("homeShapesSub").textContent = shapeName(equippedShape);
  document.getElementById("homeEndlessSub").textContent = best > 0
    ? "Best " + best + " slabs — beat it"
    : "How high can you stack?";
}
function syncHudAria() {
  var covered = previewOpen || homeOpen;
  var hud = document.getElementById("hud");
  hud.setAttribute("aria-hidden", covered ? "true" : "false");
  var hudBtns = hud.querySelectorAll("button");
  for (var i = 0; i < hudBtns.length; i++) hudBtns[i].tabIndex = covered ? -1 : 0;
  levelBarEl.setAttribute("aria-hidden", covered ? "true" : "false");
  levelBarEl.tabIndex = covered ? -1 : 0;
}
function showHome(resetTower) {
  closeTasks(); closeLevels(); closeShop(); closeHow(); closeCredits(); closeProfile();
  lifePromptPending = false;
  hideLifePrompt();
  overOverlay.classList.add("hide");
  overOverlay.setAttribute("aria-hidden", "true");
  completeOverlay.classList.add("hide");
  completeOverlay.setAttribute("aria-hidden", "true");
  if (resetTower) {
    mode = "level";
    currentLevel = continueLevel();
    setScenePlace(equippedPlace);
    reset();
  }
  state = "ready";
  homeOpen = true;
  document.body.classList.add("home");
  startOverlay.classList.remove("hide");
  startOverlay.removeAttribute("aria-hidden");
  syncHudAria();
  updateStartCard();
  updateHud();
}
function hideHome() {
  homeOpen = false;
  syncHudAria();
  document.body.classList.remove("home");
  startOverlay.classList.add("hide");
  startOverlay.setAttribute("aria-hidden", "true");
}

