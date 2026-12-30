/* Glass Stack — rendering: isometric slabs, procedural scenery, sprite caches,
   planar reflection, color grading and the render pass.
   Classic script, loaded in order from index.html — shares global scope
   with the other js/ files (no modules, so file:// works too). */
"use strict";

/* ---------- drawing ---------- */
function poly(points) {
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (var i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
  ctx.closePath();
}

var footprintCache = {};
function footprint(w, d) {
  var cacheKey = equippedShape + "|" + w.toFixed(3) + "|" + d.toFixed(3);
  var cached = footprintCache[cacheKey];
  if (cached) return cached;
  var pts = footprintCompute(w, d);
  if (Object.keys(footprintCache).length > 24) footprintCache = {};
  footprintCache[cacheKey] = pts;
  return pts;
}
function footprintCompute(w, d) {
  var hw = w / 2, hd = d / 2, pts = [], i, a;
  if (equippedShape === "disc") {
    for (i = 0; i < 22; i++) {
      a = (i / 22) * Math.PI * 2;
      pts.push([Math.cos(a) * hw, Math.sin(a) * hd]);
    }
    return pts;
  }
  if (equippedShape === "diamond") {
    return [[0, -hd], [hw, 0], [0, hd], [-hw, 0]];
  }
  if (equippedShape === "prism") {
    return [[-hw, 0], [-hw * 0.45, -hd], [hw * 0.45, -hd], [hw, 0], [hw * 0.45, hd], [-hw * 0.45, hd]];
  }
  if (equippedShape === "octagon") {
    var cx = Math.min(hw, hd) * 0.55, cz = Math.min(hw, hd) * 0.55;
    return [
      [-hw + cx, -hd], [hw - cx, -hd], [hw, -hd + cz], [hw, hd - cz],
      [hw - cx, hd], [-hw + cx, hd], [-hw, hd - cz], [-hw, -hd + cz]
    ];
  }
  if (equippedShape === "rounded") {
    var r = Math.min(hw, hd) * 0.62;
    var corners = [
      [hw - r, -hd + r, -Math.PI / 2], [hw - r, hd - r, 0],
      [-hw + r, hd - r, Math.PI / 2], [-hw + r, -hd + r, Math.PI]
    ];
    for (var c = 0; c < 4; c++) {
      for (i = 0; i <= 3; i++) {
        a = corners[c][2] + (i / 3) * (Math.PI / 2);
        pts.push([corners[c][0] + Math.cos(a) * r, corners[c][1] + Math.sin(a) * r]);
      }
    }
    return pts;
  }
  // classic / golden: procedurally beveled corners instead of a plain box
  var cut = Math.min(hw, hd) * 0.16;
  return [
    [-hw + cut, -hd], [hw - cut, -hd], [hw, -hd + cut], [hw, hd - cut],
    [hw - cut, hd], [-hw + cut, hd], [-hw, hd - cut], [-hw, -hd + cut]
  ];
}

/* reused scratch geometry for drawBox: no per-frame point/face
   allocations for the GC to chase in a WebView. Visible side faces
   (normals, depth order) are cached per footprint shape/size, so
   the frame loop does no sqrt or sort for slab faces. */
var boxTopPts = [], boxBotPts = [], boxTopView = [], boxBotView = [];
var boxCenter = { x: 0, y: 0 };
for (var bpi = 0; bpi < 24; bpi++) {
  boxTopPts.push({ x: 0, y: 0 });
  boxBotPts.push({ x: 0, y: 0 });
}
var faceCache = {};
function footprintFaces(w, d, fp) {
  var cacheKey = equippedShape + "|" + w.toFixed(3) + "|" + d.toFixed(3);
  var cached = faceCache[cacheKey];
  if (cached) return cached;
  var faces = [];
  for (var i = 0; i < fp.length; i++) {
    var j = (i + 1) % fp.length;
    var ex = fp[j][0] - fp[i][0], ez = fp[j][1] - fp[i][1];
    var nx = ez, nz = -ex;
    var nLen = Math.sqrt(nx * nx + nz * nz) || 1;
    nx /= nLen; nz /= nLen;
    if (nx + nz <= 0.02) continue;
    faces.push({ i: i, j: j, nx: nx, nz: nz,
      depth: (fp[i][0] + fp[i][1] + fp[j][0] + fp[j][1]) / 2 });
  }
  faces.sort(function (a, b) { return a.depth - b.depth; });
  if (Object.keys(faceCache).length > 24) faceCache = {};
  faceCache[cacheKey] = faces;
  return faces;
}
function drawBox(bx, bz, w, d, level, hue, opts) {
  opts = opts || {};
  var dy = opts.dy || 0;
  var alpha = opts.alpha == null ? 1 : opts.alpha;
  var flash = opts.flash || 0;
  var reflection = !!opts.reflection;
  var detail = !!opts.detail && !reflection;
  var fp = footprint(w, d);
  var top = boxTopView, bot = boxBotView, i;
  top.length = fp.length;
  bot.length = fp.length;
  for (i = 0; i < fp.length; i++) {
    var px = bx + fp[i][0], pz = bz + fp[i][1];
    var sx = centerX + (px - pz) * unit * 0.5;
    var sy = groundY + cam + camBounce + (px + pz) * unit * 0.25;
    var tp = boxTopPts[i], bp = boxBotPts[i];
    tp.x = sx; tp.y = sy - (level + 1) * blockH + dy;
    bp.x = sx; bp.y = sy - level * blockH + dy;
    if (reflection && !reducedMotion && !PERF) {
      // gentle water ripple across the planar reflection
      tp.x += Math.sin(tp.y * 0.055 + frameNow * 0.0022) * 1.4;
      bp.x += Math.sin(bp.y * 0.055 + frameNow * 0.0022) * 1.4;
    }
    top[i] = tp; bot[i] = bp;
  }
  var gold = equippedShape === "gold";
  var prism = equippedShape === "prism";
  var edgeStroke = gold
    ? "rgba(255,196,64," + (0.85 + flash * 0.15) + ")"
    : "rgba(255,255,255," + Math.min(1, pal.edge + flash * 0.35) + ")";

  ctx.save();
  ctx.globalAlpha = alpha;
  if (opts.rot) {
    var mid = proj(bx, bz, level + 0.5);
    ctx.translate(mid.x, mid.y + dy);
    ctx.rotate(opts.rot);
    ctx.translate(-mid.x, -(mid.y + dy));
  }

  // visible side faces, back to front (cached per footprint)
  var faces = footprintFaces(w, d, fp);
  for (var f = 0; f < faces.length; f++) {
    var face = faces[f];
    var faceHue = prism ? (hue + face.i * 42) % 360 : gold ? 42 : hue;
    var light = pal.side - 11 * (face.nx - face.nz) + flash * 13;
    poly([top[face.i], top[face.j], bot[face.j], bot[face.i]]);
    if (reflection || lowQuality || !detail) {
      ctx.fillStyle = gHSL(faceHue, pal.sat, light, 0.92);
    } else {
      var grad = ctx.createLinearGradient(0, top[face.i].y, 0, bot[face.i].y);
      grad.addColorStop(0, gHSL(faceHue, Math.min(100, pal.sat + 4), light + 6, 0.9));
      grad.addColorStop(1, gHSL(faceHue, pal.sat - 2, light - 9, 0.94));
      ctx.fillStyle = grad;
    }
    ctx.fill();
    if (detail && !PERF) {
      // procedural panel bands: bright sheen near the top edge, shade at the base
      var ti = top[face.i], tj = top[face.j], bi = bot[face.i], bj = bot[face.j];
      poly([
        ti, tj,
        { x: tj.x + (bj.x - tj.x) * 0.3, y: tj.y + (bj.y - tj.y) * 0.3 },
        { x: ti.x + (bi.x - ti.x) * 0.3, y: ti.y + (bi.y - ti.y) * 0.3 }
      ]);
      ctx.fillStyle = "rgba(255,255,255," + (0.1 + flash * 0.12) + ")";
      ctx.fill();
      poly([
        { x: ti.x + (bi.x - ti.x) * 0.78, y: ti.y + (bi.y - ti.y) * 0.78 },
        { x: tj.x + (bj.x - tj.x) * 0.78, y: tj.y + (bj.y - tj.y) * 0.78 },
        bj, bi
      ]);
      ctx.fillStyle = "rgba(8,20,45,0.1)";
      ctx.fill();
    }
  }

  // top face
  var topLight = pal.top + flash * 18;
  var minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
  for (i = 0; i < top.length; i++) {
    minX = Math.min(minX, top[i].x); maxX = Math.max(maxX, top[i].x);
    minY = Math.min(minY, top[i].y); maxY = Math.max(maxY, top[i].y);
  }
  var topHue = gold ? 44 : hue;
  var center = boxCenter;
  center.x = (minX + maxX) / 2; center.y = (minY + maxY) / 2;
  if (reflection || !detail) {
    // reflection + lower tower slabs: one flat top fill instead of
    // the seeded facet fan (the top few slabs keep full detail)
    poly(top);
    ctx.fillStyle = gHSL(topHue, Math.min(100, pal.sat + 4), reflection ? topLight - 8 : topLight - 4, 0.94);
    ctx.fill();
  } else if (fp.length <= 8) {
    // procedurally faceted top: seeded triangle fan, each facet shaded on its own
    var frng = mulberry32(opts.seed || 12345);
    for (i = 0; i < fp.length; i++) {
      var fj = (i + 1) % fp.length;
      var facetHue = prism ? (hue + i * 48) % 360
        : gold ? 44 + (frng() - 0.5) * 8
        : topHue + (frng() - 0.5) * 14;
      var facetLight = topLight + (frng() - 0.5) * 11 - (i % 2) * 2.5;
      poly([center, top[i], top[fj]]);
      ctx.fillStyle = gHSL(facetHue, Math.min(100, pal.sat + 6), facetLight, 0.94);
      ctx.fill();
      if (!lowQuality) {
        ctx.beginPath();
        ctx.moveTo(center.x, center.y);
        ctx.lineTo(top[i].x, top[i].y);
        ctx.strokeStyle = "rgba(255,255,255,0.16)";
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }
    }
  } else {
    var tgrad = ctx.createLinearGradient(minX, minY, maxX, maxY);
    if (prism) {
      tgrad.addColorStop(0, gHSL(hue, 95, topLight, 0.94));
      tgrad.addColorStop(0.35, gHSL((hue + 90) % 360, 95, topLight - 6, 0.94));
      tgrad.addColorStop(0.7, gHSL((hue + 190) % 360, 95, topLight - 10, 0.94));
      tgrad.addColorStop(1, gHSL((hue + 290) % 360, 95, topLight - 14, 0.94));
    } else {
      tgrad.addColorStop(0, gHSL(topHue, Math.min(100, pal.sat + 6), topLight, 0.94));
      tgrad.addColorStop(0.55, gHSL((topHue + 24) % 360, Math.min(100, pal.sat + 4), topLight - 9, 0.92));
      tgrad.addColorStop(1, gHSL((topHue + 48) % 360, Math.min(100, pal.sat + 2), topLight - 16, 0.94));
    }
    poly(top);
    ctx.fillStyle = tgrad;
    ctx.fill();
  }

  if (detail && !lowQuality) {
    // frosted-glass texture + seeded bubbles inside the slab (near slabs only)
    ctx.save();
    poly(top);
    ctx.clip();
    var pat = getNoisePattern();
    if (pat) {
      var ox = (opts.seed || 0) % 96, oy = ((opts.seed || 0) >> 4) % 96;
      ctx.translate(-ox, -oy);
      ctx.globalAlpha = alpha * 0.8;
      ctx.fillStyle = pat;
      ctx.fillRect(minX + ox - 4, minY + oy - 4, maxX - minX + 8, maxY - minY + 8);
      ctx.translate(ox, oy);
    }
    ctx.globalAlpha = alpha;
    var brng = mulberry32(((opts.seed || 7) ^ 0x9e3779b9) >>> 0);
    for (var b = 0; b < 7; b++) {
      var bx2 = center.x + (brng() - 0.5) * (maxX - minX) * 0.66;
      var by2 = center.y + (brng() - 0.5) * (maxY - minY) * 0.66;
      var br = 0.8 + brng() * 2.4;
      ctx.beginPath();
      ctx.arc(bx2, by2, br, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255,255,255,0.1)";
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.32)";
      ctx.lineWidth = 0.7;
      ctx.stroke();
    }
    ctx.restore();
  }

  if (!reflection && detail && !lowQuality) {
    // specular streak clipped to the top face
    ctx.save();
    poly(top);
    ctx.clip();
    var streak = ctx.createLinearGradient(minX, minY, maxX, maxY);
    streak.addColorStop(0, "rgba(255,255,255,0)");
    streak.addColorStop(0.38, "rgba(255,255,255," + (0.34 + flash * 0.3) + ")");
    streak.addColorStop(0.55, "rgba(255,255,255,0.05)");
    streak.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = streak;
    ctx.fillRect(minX - 4, minY - 4, maxX - minX + 8, maxY - minY + 8);
    ctx.restore();

    // inner inset line (footprint scaled toward centre)
    if (w > 0.42 && d > 0.42) {
      var insetPts = [];
      for (i = 0; i < fp.length; i++) {
        var ip = proj(bx + fp[i][0] * 0.84, bz + fp[i][1] * 0.84, level + 1);
        ip.y += dy;
        insetPts.push(ip);
      }
      poly(insetPts);
      ctx.strokeStyle = gold
        ? "rgba(255,214,100," + (0.75 + flash * 0.25) + ")"
        : "rgba(255,255,255," + (0.34 + flash * 0.4) + ")";
      ctx.lineWidth = gold ? 1.6 : 1;
      ctx.stroke();
    }
  }

  // edges: top outline, visible bottom outline, visible verticals
  ctx.strokeStyle = edgeStroke;
  ctx.lineWidth = gold ? 1.8 : 1.1;
  ctx.lineJoin = "round";
  poly(top);
  ctx.stroke();
  ctx.beginPath();
  for (var e = 0; e < faces.length; e++) {
    ctx.moveTo(bot[faces[e].i].x, bot[faces[e].i].y);
    ctx.lineTo(bot[faces[e].j].x, bot[faces[e].j].y);
    ctx.moveTo(top[faces[e].j].x, top[faces[e].j].y);
    ctx.lineTo(bot[faces[e].j].x, bot[faces[e].j].y);
  }
  ctx.stroke();

  if (flash > 0.02 && !reflection) {
    poly(top);
    ctx.fillStyle = "rgba(255,255,255," + flash * 0.4 + ")";
    ctx.fill();
  }
  ctx.restore();
}

function sceneHue() {
  return moving ? moving.hue : (topBlock() ? topBlock().hue : 198);
}

function wrap01(v) { return ((v % 1) + 1) % 1; }
function horizonY() { return H * 0.66 + cam * 0.3 - unit * 0.55; }
// Props live in (side, magnitude, depth) space so they always flank the
// tower on any screen width: magnitude maps to screen x, depth (s = x+z
// in iso space) maps to screen y, size and atmospheric fade.
function envPoint(item, level) {
  var maxSx = Math.max(4.6, Math.min(10.5, (W / unit) * 0.96));
  var sx = item.side * (2.5 + item.mag * (maxSx - 2.5));
  var x = (sx + item.s) / 2, z = (item.s - sx) / 2;
  var depth = 0.7 + ((item.s + 3.6) / 4.6) * 0.5;
  return {
    pt: proj(x, z, level || 0),
    scale: Math.max(0.62, Math.min(1.22, depth)),
    alpha: 0.72 + Math.max(0, Math.min(1, (item.s + 3.6) / 4.6)) * 0.28
  };
}
function fogBand(y, height, alpha) {
  if (quality >= 3) return;
  if (fogSpriteKey !== scene.fog) {
    fogSpriteKey = scene.fog;
    fogSprite = document.createElement("canvas");
    fogSprite.width = 4; fogSprite.height = 128;
    var fctx = fogSprite.getContext("2d");
    var g = fctx.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, "rgba(" + scene.fog + ",0)");
    g.addColorStop(0.5, "rgba(" + scene.fog + ",1)");
    g.addColorStop(1, "rgba(" + scene.fog + ",0)");
    fctx.fillStyle = g;
    fctx.fillRect(0, 0, 4, 128);
  }
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.drawImage(fogSprite, 0, Math.round(y - height / 2), W, Math.round(height));
  ctx.restore();
}
function drawProfile(profile, color, alpha, horizon, maxH) {
  ctx.save();
  ctx.globalAlpha = alpha;
  var pts = [];
  for (var i = 0; i < profile.length; i++) {
    pts.push({ x: -W * 0.08 + (i / (profile.length - 1)) * W * 1.16, y: horizon - profile[i] * maxH });
  }
  ctx.beginPath();
  ctx.moveTo(-W * 0.08, horizon + 4);
  ctx.lineTo(pts[0].x, pts[0].y);
  for (i = 1; i < pts.length - 1; i++) {
    var mx = (pts[i].x + pts[i + 1].x) / 2, my = (pts[i].y + pts[i + 1].y) / 2;
    ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
  }
  ctx.lineTo(W * 1.08, horizon + 4);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}
function drawSkyline(list, color, alpha, horizon, now) {
  ctx.save();
  ctx.globalAlpha = alpha;
  for (var i = 0; i < list.length; i++) {
    var b = list[i];
    var x = b.x * W, w = b.w * W, h = b.h * H * 0.55;
    ctx.fillStyle = color;
    ctx.fillRect(x, horizon - h, w, h + 4);
    ctx.fillStyle = "rgba(255,255,255,0.07)";
    ctx.fillRect(x, horizon - h, w, 2);
    if (b.antenna) {
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x + w / 2, horizon - h);
      ctx.lineTo(x + w / 2, horizon - h - H * 0.035);
      ctx.stroke();
      if (!reducedMotion && Math.sin(now / 700 + b.phase) > 0.35) {
        ctx.beginPath();
        ctx.arc(x + w / 2, horizon - h - H * 0.037, 2, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(255,80,90,0.95)";
        ctx.fill();
      }
    }
    var ww = Math.max(2, (w / b.cols) * 0.42), wh = Math.max(2.4, (h / b.rows) * 0.38);
    for (var k = 0; k < b.wins.length; k++) {
      var win = b.wins[k];
      if (lowQuality && win[2] < 0.45) continue;
      var tw = reducedMotion ? 0.85 : 0.68 + 0.32 * Math.sin(now / 1100 + win[2] * 24);
      ctx.fillStyle = win[2] < 0.72
        ? "rgba(255,205,120," + 0.85 * tw + ")"
        : "rgba(150,225,255," + 0.8 * tw + ")";
      ctx.fillRect(x + (win[0] + 0.5 / b.cols) * w - ww / 2, horizon - h + (win[1] + 0.5 / b.rows) * h - wh / 2, ww, wh);
    }
  }
  ctx.restore();
}
function drawCritters(now, inFront) {
  if (!scene.critters) return;
  var t = reducedMotion ? 0 : now / 1000;
  ctx.save();
  for (var i = 0; i < envCritters.length; i++) {
    if (PERF && i % 2 === 1) continue;
    var c = envCritters[i];
    var x = wrap01(c.x + t * c.speed) * (W + 120) - 60;
    var y;
    if (scene.critter === "fish") {
      y = H * 0.14 + wrap01(c.y + cam * 0.00035) * H * 0.56 + Math.sin(t * 1.4 + c.phase) * 5;
    } else {
      y = c.y * H + cam * 0.1 + Math.sin(t * 1.8 + c.phase) * 4;
    }
    var s = c.scale * unit * 0.16;
    var dir = c.speed >= 0 ? 1 : -1;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(dir, 1);
    if (scene.critter === "fish") {
      var wag = reducedMotion ? 0 : Math.sin(t * 7 + c.phase) * s * 0.24;
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = "#bfe8f2";
      ctx.beginPath();
      ctx.ellipse(0, 0, s * 1.15, s * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
      poly([{ x: -s * 1.05, y: 0 }, { x: -s * 1.65, y: -s * 0.55 + wag }, { x: -s * 1.65, y: s * 0.55 + wag }]);
      ctx.fill();
      ctx.globalAlpha = 0.75;
      ctx.fillStyle = "#0a3a56";
      ctx.beginPath();
      ctx.arc(s * 0.68, -s * 0.1, Math.max(1.1, s * 0.09), 0, Math.PI * 2);
      ctx.fill();
    } else {
      var flap = reducedMotion ? 0.25 : Math.sin(t * 9 + c.phase) * 0.55;
      ctx.globalAlpha = 0.55;
      ctx.strokeStyle = scene.near;
      ctx.lineWidth = Math.max(1.4, s * 0.14);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(-s, -flap * s * 0.5);
      ctx.quadraticCurveTo(-s * 0.4, s * 0.28, 0, 0);
      ctx.quadraticCurveTo(s * 0.4, s * 0.28, s, -flap * s * 0.5);
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
}

/* ---------- sprite caches: static scenery is baked once per place /
   size and blitted each frame, instead of re-pathing every tree,
   ridge and speckle at 60fps. Animated bits (clouds drifting, prop
   sway, windmill, cottage smoke, water, particles) stay live. */
function bakeCanvas(w, h, scale) {
  var c = document.createElement("canvas");
  c.width = Math.max(2, Math.round(w * scale));
  c.height = Math.max(2, Math.round(h * scale));
  var cctx = c.getContext("2d");
  cctx.setTransform(scale, 0, 0, scale, 0, 0);
  return { canvas: c, ctx: cctx, w: w, h: h };
}
function drawPropCached(p, pt, sc, alpha, now) {
  // windmill blades turn and cottage smoke rises: keep those two live
  if (p.kind === "windmill" || p.kind === "cottage") {
    drawProp(p, pt, sc, alpha, now);
    return;
  }
  var key = envGen + "|" + scenePlace + "|" + Math.round(unit);
  if (p._sprKey !== key) {
    if (spriteBudget <= 0) { drawProp(p, pt, sc, alpha, now); return; }
    spriteBudget--;
    var S = p.scale * unit * sc;
    var bw = S * 2.8, bh = S * 3.2, ox = S * 1.4, oy = S * 2.72;
    var baked = bakeCanvas(bw, bh, Math.min(DPR, PERF ? 1 : 1.5));
    var mainCtx = ctx;
    ctx = baked.ctx;
    spriteMode = true;
    drawProp(p, { x: ox, y: oy }, sc, 1, 0);
    spriteMode = false;
    ctx = mainCtx;
    p._spr = baked.canvas; p._sprKey = key;
    p._sprW = bw; p._sprH = bh; p._sprOx = ox; p._sprOy = oy; p._sprS = S;
  }
  var swayX = reducedMotion ? 0
    : Math.sin(now / 1000 * 1.15 + p.phase) * p._sprS * 0.02;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.drawImage(p._spr, Math.round(pt.x - p._sprOx + swayX), Math.round(pt.y - p._sprOy), p._sprW, p._sprH);
  ctx.restore();
}
function drawCloudCached(cl, index, cx, cy) {
  var cs = cl.scale * unit * 0.44;
  var key = envGen + "|" + scenePlace + "|" + Math.round(unit) + "|" + index;
  if (cl._sprKey !== key) {
    if (spriteBudget <= 0) return false;
    spriteBudget--;
    var bw = cs * 3.6, bh = cs * 1.9;
    var baked = bakeCanvas(bw, bh, Math.min(DPR, PERF ? 1 : 1.5));
    var mainCtx = ctx;
    ctx = baked.ctx;
    var ccx = bw / 2, ccy = bh / 2;
    var crng = mulberry32(1000 + index * 131);
    var cgrad = ctx.createLinearGradient(0, ccy - cs * 0.55, 0, ccy + cs * 0.4);
    cgrad.addColorStop(0, "rgba(" + scene.cloud + "," + scene.cloudAlpha * cl.alpha + ")");
    cgrad.addColorStop(1, "rgba(" + scene.cloud + "," + scene.cloudAlpha * cl.alpha * 0.45 + ")");
    blobPath(ccx, ccy, cs * 1.35, cs * 0.42, crng, 0.66);
    ctx.fillStyle = cgrad;
    ctx.fill();
    blobPath(ccx - cs * 0.35, ccy - cs * 0.24, cs * 0.62, cs * 0.34, crng, 0.5);
    ctx.fill();
    blobPath(ccx + cs * 0.42, ccy - cs * 0.16, cs * 0.5, cs * 0.28, crng, 0.5);
    ctx.fill();
    ctx = mainCtx;
    cl._spr = baked.canvas; cl._sprKey = key;
    cl._sprW = bw; cl._sprH = bh;
  }
  ctx.drawImage(cl._spr, Math.round(cx - cl._sprW / 2), Math.round(cy - cl._sprH / 2), cl._sprW, cl._sprH);
  return true;
}
var LAND_PAD = 280;
function ensureBackdrop() {
  var key = envGen + "|" + scenePlace + "|" + (darkMq.matches ? "d" : "l") +
    "|" + W + "x" + H + "|" + DPR.toFixed(2) + "|" + Math.round(unit);
  if (backdropCache && backdropKey === key) return;
  backdropKey = key;
  var scale = DPR * (PERF ? 0.75 : 1); // soft sky/land bakes smaller, blits cheaper
  // sky layer: gradient + seabed surface glow (never moves)
  var skyB = bakeCanvas(W, H, scale);
  var mainCtx = ctx;
  ctx = skyB.ctx;
  var sky = ctx.createLinearGradient(0, 0, 0, H);
  for (var i = 0; i < scene.sky.length; i++) {
    sky.addColorStop(i / (scene.sky.length - 1), scene.sky[i]);
  }
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);
  if (scene.seabed) {
    var surf = ctx.createRadialGradient(W / 2, -H * 0.12, 10, W / 2, -H * 0.12, W * 0.85);
    surf.addColorStop(0, "rgba(190,245,255,0.55)");
    surf.addColorStop(1, "rgba(190,245,255,0)");
    ctx.fillStyle = surf;
    ctx.fillRect(0, 0, W, H * 0.6);
  }
  // land layer: landmark, ridges/skyline, ground to the horizon.
  // Baked taller than the screen so it can parallax down as the
  // camera climbs without revealing an edge.
  var landB = bakeCanvas(W, H + LAND_PAD, scale);
  ctx = landB.ctx;
  ctx.translate(0, LAND_PAD);
  var horizon = H * 0.66 - unit * 0.55;
  if (scene.city) {
    drawSkyline(farBuildings, scene.far, 0.8, horizon, 0);
  } else {
    if (scene.fuji) {
      var fw = W * 1.25, fh = H * 0.34, fx = W * 0.5;
      ctx.save();
      ctx.globalAlpha = 0.82;
      ctx.beginPath();
      ctx.moveTo(fx - fw / 2, horizon + 4);
      ctx.bezierCurveTo(fx - fw * 0.3, horizon - fh * 0.42, fx - fw * 0.13, horizon - fh * 0.88, fx - fw * 0.055, horizon - fh);
      ctx.quadraticCurveTo(fx, horizon - fh * 1.03, fx + fw * 0.055, horizon - fh);
      ctx.bezierCurveTo(fx + fw * 0.13, horizon - fh * 0.88, fx + fw * 0.3, horizon - fh * 0.42, fx + fw / 2, horizon + 4);
      ctx.closePath();
      ctx.fillStyle = scene.far;
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(fx - fw * 0.115, horizon - fh * 0.8);
      ctx.bezierCurveTo(fx - fw * 0.085, horizon - fh * 0.92, fx - fw * 0.06, horizon - fh * 0.99, fx - fw * 0.055, horizon - fh);
      ctx.quadraticCurveTo(fx, horizon - fh * 1.03, fx + fw * 0.055, horizon - fh);
      ctx.bezierCurveTo(fx + fw * 0.06, horizon - fh * 0.99, fx + fw * 0.085, horizon - fh * 0.92, fx + fw * 0.115, horizon - fh * 0.8);
      ctx.quadraticCurveTo(fx + fw * 0.05, horizon - fh * 0.86, fx, horizon - fh * 0.79);
      ctx.quadraticCurveTo(fx - fw * 0.05, horizon - fh * 0.86, fx - fw * 0.115, horizon - fh * 0.8);
      ctx.quadraticCurveTo(fx - fw * 0.05, horizon - fh * 0.86, fx - fw * 0.115, horizon - fh * 0.8);
      ctx.closePath();
      ctx.fillStyle = "rgba(255,255,255,0.92)";
      ctx.fill();
      ctx.restore();
    }
    drawProfile(farProfile, scene.far, scene.fuji ? 0.5 : 0.58, horizon, H * 0.34);
  }
  if (scene.city) drawSkyline(nearBuildings, scene.near, 0.95, horizon + unit * 0.12, 0);
  else drawProfile(nearProfile, scene.near, 0.88, horizon + unit * 0.1, H * 0.25);
  var ground = ctx.createLinearGradient(0, horizon, 0, H);
  ground.addColorStop(0, scene.groundFar[0]);
  ground.addColorStop(1, scene.groundFar[1]);
  ctx.fillStyle = ground;
  ctx.fillRect(0, horizon + unit * 0.08, W, H - horizon + LAND_PAD);
  ctx = mainCtx;
  // sun / moon sprite with halo
  var orb = scene.sun || scene.moon;
  var orbSprite = null, orbRad = 0;
  if (orb) {
    orbRad = Math.max(17, Math.min(62, orb.r * W));
    var size = orbRad * 10.4;
    var orbB = bakeCanvas(size, size, Math.min(DPR, PERF ? 1 : 1.5));
    ctx = orbB.ctx;
    var oc = size / 2;
    var glowRgb = scene.sun ? scene.sun.glow : "190,205,255";
    var glow = ctx.createRadialGradient(oc, oc, orbRad * 0.4, oc, oc, orbRad * 5.2);
    glow.addColorStop(0, "rgba(" + glowRgb + ",0.5)");
    glow.addColorStop(1, "rgba(" + glowRgb + ",0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(oc, oc, orbRad * 5.2, 0, Math.PI * 2);
    ctx.fill();
    var disc = ctx.createRadialGradient(oc - orbRad * 0.35, oc - orbRad * 0.35, orbRad * 0.15, oc, oc, orbRad);
    if (scene.sun) {
      disc.addColorStop(0, "#ffffff");
      disc.addColorStop(0.55, scene.sun.color);
      disc.addColorStop(1, "rgba(" + scene.sun.glow + ",0.92)");
    } else {
      disc.addColorStop(0, "#ffffff");
      disc.addColorStop(0.7, "#dfe8fa");
      disc.addColorStop(1, "#b9c8e4");
    }
    ctx.fillStyle = disc;
    ctx.beginPath();
    ctx.arc(oc, oc, orbRad, 0, Math.PI * 2);
    ctx.fill();
    if (scene.moon) {
      ctx.fillStyle = "rgba(150,168,200,0.4)";
      var craters = [[-0.32, -0.18, 0.17], [0.24, 0.3, 0.13], [0.4, -0.34, 0.1], [-0.08, 0.46, 0.09]];
      for (i = 0; i < craters.length; i++) {
        ctx.beginPath();
        ctx.arc(oc + craters[i][0] * orbRad, oc + craters[i][1] * orbRad, craters[i][2] * orbRad, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx = mainCtx;
    orbSprite = orbB.canvas;
  }
  backdropCache = { sky: skyB.canvas, land: landB.canvas, orb: orbSprite, orbRad: orbRad };
}
function drawSkyBackdrop(now) {
  var t = reducedMotion ? 0 : now / 1000;
  var horizon = horizonY();
  ensureBackdrop();
  ctx.drawImage(backdropCache.sky, 0, 0, W, H);

  // stars (night places), drifting down slowly as the tower climbs
  if (envStars.length && quality < 3) {
    ctx.save();
    ctx.fillStyle = "#eaf2ff";
    for (var i = 0; i < envStars.length; i++) {
      if (quality === 1 && i % 2 === 1) continue;
      if (quality >= 2 && i % 4 !== 0) continue;
      var st = envStars[i];
      var sy = ((st.y * H + cam * 0.12) % (H * 0.7) + H * 0.7) % (H * 0.7);
      var tw = reducedMotion ? 0.8 : 0.45 + 0.55 * Math.abs(Math.sin(t * 1.3 + st.phase));
      ctx.globalAlpha = tw * 0.9;
      ctx.beginPath();
      ctx.arc(st.x * W, sy, st.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // sun or moon sprite with its halo, slow parallax
  var orb = scene.sun || scene.moon;
  if (orb && backdropCache.orb) {
    var ox = orb.x * W, oy = orb.y * H + cam * 0.06;
    var osize = backdropCache.orbRad * 10.4;
    ctx.drawImage(backdropCache.orb, Math.round(ox - osize / 2), Math.round(oy - osize / 2), osize, osize);
  }
  // clouds: baked sprites drifting across, parallax down as you climb
  for (i = 0; i < envClouds.length; i++) {
    var cl = envClouds[i];
    var cx = wrap01(cl.x + t * cl.speed) * (W + 280) - 140;
    var range = H * 0.72 + 140;
    var cy = ((cl.y * H + cam * 0.16 + 70) % range + range) % range - 70;
    drawCloudCached(cl, i, cx, cy);
  }
  if (scene.critter === "bird") drawCritters(now);

  // baked landmark / ridge / ground layer, parallaxing down
  var landDy = -LAND_PAD + Math.min(cam * 0.3, LAND_PAD);
  ctx.drawImage(backdropCache.land, 0, Math.round(landDy), W, H + LAND_PAD);
  if (scene.city && !reducedMotion) {
    // rooftop beacons stay alive over the baked skyline
    ctx.save();
    ctx.fillStyle = "rgba(255,80,90,0.95)";
    var lists = [farBuildings, nearBuildings];
    for (var li = 0; li < 2; li++) {
      var list = lists[li];
      var baseY = horizon + (li === 0 ? 0 : unit * 0.12);
      for (i = 0; i < list.length; i++) {
        var b = list[i];
        if (!b.antenna || Math.sin(now / 700 + b.phase) <= 0.35) continue;
        ctx.beginPath();
        ctx.arc(b.x * W + b.w * W / 2, baseY - b.h * H * 0.55 - H * 0.037, 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }
  fogBand(horizon - unit * 0.2, unit * 1.5, 0.32);

  if (scene.water) {
    ctx.save();
    ctx.lineCap = "round";
    for (i = 0; i < envWaves.length; i++) {
      if (lowQuality && i % 2 === 1) continue;
      var wv = envWaves[i];
      var wy = horizon + unit * 0.14 + wv.y * (H - horizon);
      var wx = wrap01(wv.x + t * 0.006) * W;
      var wa = 0.1 + 0.16 * Math.abs(Math.sin(t * 1.4 + wv.phase));
      ctx.strokeStyle = "rgba(255,225,200," + wa + ")";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(wx, wy);
      ctx.lineTo(wx + wv.len * W, wy);
      ctx.stroke();
    }
    // sun glitter path on the bay
    if (scene.sun) {
      var sunX = scene.sun.x * W;
      for (i = 0; i < envWaves.length; i++) {
        if (lowQuality && i % 2 === 1) continue;
        var gv = envWaves[i];
        var gy = horizon + unit * 0.12 + gv.y * (H - horizon) * 0.92;
        var spread = unit * (0.35 + gv.y * 1.7);
        var gx = sunX + (gv.x - 0.5) * 2 * spread + Math.sin(t * 2 + gv.phase) * 4;
        ctx.strokeStyle = "rgba(255,214,150," + (0.16 + 0.3 * Math.abs(Math.sin(t * 2.4 + gv.phase))) + ")";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(gx - gv.len * W * 0.4, gy);
        ctx.lineTo(gx + gv.len * W * 0.4, gy);
        ctx.stroke();
      }
    }
    // a little sailboat crossing the bay
    var boatX = wrap01(0.18 + t * 0.004) * (W + 160) - 80;
    var boatY = horizon + unit * 0.52 + Math.sin(t * 1.6) * 2.5;
    var bs = unit * 0.34;
    ctx.fillStyle = "rgba(70,35,60,0.85)";
    poly([
      { x: boatX - bs, y: boatY }, { x: boatX + bs, y: boatY },
      { x: boatX + bs * 0.68, y: boatY + bs * 0.34 }, { x: boatX - bs * 0.68, y: boatY + bs * 0.34 }
    ]);
    ctx.fill();
    ctx.strokeStyle = "rgba(70,35,60,0.9)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(boatX, boatY);
    ctx.lineTo(boatX, boatY - bs * 1.9);
    ctx.stroke();
    ctx.fillStyle = "rgba(255,244,230,0.94)";
    poly([{ x: boatX + 2, y: boatY - bs * 1.85 }, { x: boatX + 2, y: boatY - bs * 0.15 }, { x: boatX + bs * 0.85, y: boatY - bs * 0.15 }]);
    ctx.fill();
    ctx.fillStyle = "rgba(255,190,170,0.9)";
    poly([{ x: boatX - 2, y: boatY - bs * 1.6 }, { x: boatX - 2, y: boatY - bs * 0.15 }, { x: boatX - bs * 0.62, y: boatY - bs * 0.15 }]);
    ctx.fill();
    ctx.restore();
  } else if (scene.cloudSea) {
    ctx.save();
    for (var row = 0; row < 4; row++) {
      var rowY = horizon + row * unit * 0.52 + ((cam * 0.3) % (unit * 0.52));
      ctx.beginPath();
      ctx.moveTo(-20, rowY + unit * 0.3);
      for (var wx2 = 0; wx2 <= 8; wx2++) {
        var hash = Math.sin(row * 37.7 + wx2 * 91.3) * 0.5 + 0.5;
        var px2 = (wx2 / 8) * (W + 40) - 20 + Math.sin(t * 0.12 + row + wx2) * 8;
        ctx.quadraticCurveTo(px2 - W / 16, rowY - unit * (0.12 + hash * 0.22), px2, rowY + unit * 0.08);
      }
      ctx.lineTo(W + 20, rowY + unit * 0.34);
      ctx.closePath();
      ctx.fillStyle = "rgba(" + scene.cloud + "," + (0.2 + row * 0.1) + ")";
      ctx.fill();
    }
    ctx.restore();
  } else if (scene.city) {
    // plaza streets converging toward the skyline, neon sheen on wet stone
    ctx.save();
    ctx.strokeStyle = "rgba(140,170,255,0.14)";
    ctx.lineWidth = 1.2;
    for (i = -5; i <= 5; i++) {
      ctx.beginPath();
      ctx.moveTo(W / 2 + i * unit * 0.34, horizon + unit * 0.1);
      ctx.lineTo(W / 2 + i * unit * 1.5, H);
      ctx.stroke();
    }
    for (i = 0; i < 6; i++) {
      var ly = horizon + Math.pow(i / 5, 1.7) * (H - horizon);
      ctx.beginPath();
      ctx.moveTo(0, ly);
      ctx.lineTo(W, ly);
      ctx.stroke();
    }
    var neonCols = ["255,79,216", "64,224,255", "255,190,80"];
    for (i = 0; i < envWaves.length; i += 2) {
      var nv = envWaves[i];
      var nx = nv.x * W, ny = horizon + nv.y * (H - horizon);
      if (PERF) {
        ctx.fillStyle = "rgba(" + neonCols[i % 3] + ",0.13)";
      } else {
        var ng = ctx.createLinearGradient(0, ny, 0, ny + unit * 0.7);
        ng.addColorStop(0, "rgba(" + neonCols[i % 3] + ",0.2)");
        ng.addColorStop(1, "rgba(" + neonCols[i % 3] + ",0)");
        ctx.fillStyle = ng;
      }
      ctx.fillRect(nx, ny, 3, unit * 0.7);
    }
    ctx.restore();
  } else {
    // field / seabed contour texture rolling to the horizon
    ctx.save();
    ctx.lineCap = "round";
    for (i = 0; i < envWaves.length; i++) {
      if (lowQuality && i % 2 === 1) continue;
      var fv = envWaves[i];
      var fy = horizon + unit * 0.16 + fv.y * (H - horizon);
      ctx.strokeStyle = scene.seabed
        ? "rgba(190,245,255," + (0.06 + 0.08 * Math.abs(Math.sin(t * 1.2 + fv.phase))) + ")"
        : "rgba(255,255,255,0.13)";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(fv.x * W, fy);
      ctx.quadraticCurveTo(fv.x * W + fv.len * W * 0.5, fy - 3, fv.x * W + fv.len * W, fy);
      ctx.stroke();
    }
    ctx.restore();
  }
  fogBand(horizon + unit * 0.3, unit * 1.1, 0.22);
  if (scene.critter === "fish") drawCritters(now);
}

function smoothClosed(pts) {
  ctx.beginPath();
  var n = pts.length;
  var mx = (pts[n - 1].x + pts[0].x) / 2, my = (pts[n - 1].y + pts[0].y) / 2;
  ctx.moveTo(mx, my);
  for (var i = 0; i < n; i++) {
    var q = pts[(i + 1) % n];
    ctx.quadraticCurveTo(pts[i].x, pts[i].y, (pts[i].x + q.x) / 2, (pts[i].y + q.y) / 2);
  }
  ctx.closePath();
}
function terrainPoints(cx, cy, rx, ry) {
  var pts = [];
  for (var i = 0; i < terrainEdge.length; i++) {
    var a = (i / terrainEdge.length) * Math.PI * 2;
    pts.push({ x: cx + Math.cos(a) * rx * terrainEdge[i], y: cy + Math.sin(a) * ry * terrainEdge[i] });
  }
  return pts;
}
function ensureTerrain() {
  var key = envGen + "|" + scenePlace + "|" + (darkMq.matches ? "d" : "l") +
    "|" + W + "x" + H + "|" + DPR.toFixed(2) + "|" + Math.round(unit);
  if (terrainCache && terrainKey === key) return terrainCache;
  terrainKey = key;
  var rx = Math.max(W * 0.62, unit * 3.5), ry = unit * 1.66;
  var cliffH = scene.city ? unit * 0.12 : unit * 0.2;
  var boxH = ry * 2 + cliffH + unit * 1.6;
  var cy = ry + unit * 0.8;
  var baked = bakeCanvas(W, boxH, DPR * (PERF ? 0.8 : 1));
  var mainCtx = ctx;
  ctx = baked.ctx;
  // soft shadow pool the glass platform floats over (sprite, stretched)
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.drawImage(radialSprite("8,18,40", 0.3),
    centerX - rx * 0.72, cy + unit * 0.55 - rx * 0.72 * 0.36,
    rx * 1.44, rx * 1.44 * 0.36);
  ctx.restore();
  var sidePts = terrainPoints(centerX, cy + cliffH, rx, ry);
  var topPts = terrainPoints(centerX, cy, rx, ry);
  var sideGrad = ctx.createLinearGradient(0, cy, 0, cy + ry + cliffH);
  sideGrad.addColorStop(0, scene.cliff);
  sideGrad.addColorStop(1, scene.cliff2);
  smoothClosed(sidePts.concat(topPts.slice().reverse()));
  ctx.fillStyle = sideGrad;
  ctx.fill();
  var topGrad = ctx.createLinearGradient(0, cy - ry, 0, cy + ry);
  topGrad.addColorStop(0, scene.ground);
  topGrad.addColorStop(1, scene.ground2);
  smoothClosed(topPts);
  ctx.fillStyle = topGrad;
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.28)";
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.save();
  smoothClosed(topPts);
  ctx.clip();
  for (var i = 0; i < envSpeckles.length; i++) {
    var sp = envSpeckles[i];
    var sx = centerX + sp.u * rx * 0.95, sy = cy + sp.v * ry * 0.95;
    var dx = Math.abs(sx - centerX), dy = Math.abs(sy - (cy - unit * 0.22));
    if (dx / (3.55 * unit) + dy / (1.78 * unit) < 0.44) continue;
    ctx.globalAlpha = 0.28;
    ctx.fillStyle = sp.k < 0.5 ? scene.ground2 : scene.leaf2;
    ctx.beginPath();
    ctx.ellipse(sx, sy, sp.r * 1.15, sp.r * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  ctx = mainCtx;
  terrainCache = { canvas: baked.canvas, boxH: boxH, cy: cy, rx: rx, ry: ry };
  return terrainCache;
}
function drawTerrain(now) {
  var t = reducedMotion ? 0 : now / 1000;
  var center = proj(0, 0, 0);
  var cy = center.y + unit * 0.22;
  var rx = Math.max(W * 0.62, unit * 3.5), ry = unit * 1.66;
  if (cy - ry > H + 90) return;
  var tc = ensureTerrain();
  ctx.drawImage(tc.canvas, 0, Math.round(cy - tc.cy), W, tc.boxH);
  if ((scene.seabed || scene.city) && quality < 3) {
    ctx.save();
    smoothClosed(terrainPoints(centerX, cy, rx, ry));
    ctx.clip();
    if (scene.seabed) {
      ctx.strokeStyle = "rgba(190,245,255,0.2)";
      ctx.lineWidth = 1.6;
      for (var i = 0; i < envWaves.length; i += PERF ? 4 : 2) {
        var wv = envWaves[i];
        var wx = centerX + (wv.x - 0.5) * rx * 1.7 + Math.sin(t * 1.1 + wv.phase) * 5;
        var wy = cy + (wv.y - 0.5) * ry * 1.6;
        ctx.beginPath();
        ctx.ellipse(wx, wy, wv.len * unit * 1.6, wv.len * unit * 0.5, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    if (scene.city) {
      var cols = ["255,79,216", "64,224,255", "255,190,80"];
      for (i = 0; i < envWaves.length; i += PERF ? 6 : 3) {
        var nv = envWaves[i];
        var nx = centerX + (nv.x - 0.5) * rx * 1.8;
        var ny = cy + (nv.y - 0.5) * ry * 1.2;
        ctx.save();
        ctx.globalAlpha = 0.22;
        ctx.drawImage(radialSprite(cols[i % 3], 1), nx - 2, ny, 7, unit * 0.55);
        ctx.restore();
      }
    }
    ctx.restore();
  }
  if (!PERF) fogBand(cy - ry * 0.5, unit * 0.9, 0.13);
}


function radialSprite(rgb, peak) {
  var key = rgb + "|" + peak;
  if (glowSprites[key]) return glowSprites[key];
  var c = document.createElement("canvas");
  c.width = c.height = 128;
  var cctx = c.getContext("2d");
  var g = cctx.createRadialGradient(64, 64, 2, 64, 64, 64);
  g.addColorStop(0, "rgba(" + rgb + "," + peak + ")");
  g.addColorStop(1, "rgba(" + rgb + ",0)");
  cctx.fillStyle = g;
  cctx.fillRect(0, 0, 128, 128);
  glowSprites[key] = c;
  return c;
}
function shadowEllipse(pt, radius, alpha) {
  if (!shadowSprite) shadowSprite = radialSprite("8,18,40", 0.42);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.drawImage(shadowSprite, Math.round(pt.x - radius), Math.round(pt.y - radius * 0.34), radius * 2, radius * 0.68);
  ctx.restore();
}
function glowDot(x, y, r, rgb, alpha) {
  ctx.save();
  ctx.globalAlpha = Math.min(1, alpha);
  ctx.drawImage(radialSprite(rgb, 1), x - r, y - r, r * 2, r * 2);
  ctx.restore();
}
/* Organic foliage: irregular scalloped silhouettes with vertical shading
   and leaf-stroke texture — no plain circles, triangles or flat discs. */
function shadeHex(hex, amt) {
  var r, g, b, m = /^rgb\((\d+),(\d+),(\d+)\)$/.exec(hex);
  if (m) { r = +m[1]; g = +m[2]; b = +m[3]; }
  else {
    var n = parseInt(hex.slice(1), 16);
    r = n >> 16; g = (n >> 8) & 255; b = n & 255;
  }
  r = Math.max(0, Math.min(255, r + amt));
  g = Math.max(0, Math.min(255, g + amt));
  b = Math.max(0, Math.min(255, b + amt));
  return "rgb(" + r + "," + g + "," + b + ")";
}
function blobPath(cx, cy, rx, ry, rng, wobble) {
  var pts = [], n = 14, i, a, rr;
  for (i = 0; i < n; i++) {
    a = (i / n) * Math.PI * 2;
    rr = 1 - wobble / 2 + rng() * wobble;
    pts.push({ x: cx + Math.cos(a) * rx * rr, y: cy + Math.sin(a) * ry * rr });
  }
  ctx.beginPath();
  var mx = (pts[n - 1].x + pts[0].x) / 2, my = (pts[n - 1].y + pts[0].y) / 2;
  ctx.moveTo(mx, my);
  for (i = 0; i < n; i++) {
    var q = pts[(i + 1) % n];
    ctx.quadraticCurveTo(pts[i].x, pts[i].y, (pts[i].x + q.x) / 2, (pts[i].y + q.y) / 2);
  }
  ctx.closePath();
  return pts;
}
function foliage(cx, cy, rx, ry, base, light, rng, alpha) {
  var grad = ctx.createLinearGradient(0, cy - ry, 0, cy + ry);
  grad.addColorStop(0, light);
  grad.addColorStop(0.45, base);
  grad.addColorStop(1, shadeHex(base, -38));
  blobPath(cx, cy, rx, ry, rng, 0.58);
  ctx.fillStyle = grad;
  ctx.fill();
  // leaf texture clipped inside the canopy: short curved strokes,
  // lit on top, shadowed underneath
  ctx.save();
  blobPath(cx, cy, rx * 0.98, ry * 0.98, rng, 0.4);
  ctx.clip();
  var strokes = lowQuality ? 16 : 38;
  for (var i = 0; i < strokes; i++) {
    var lx = cx + (rng() - 0.5) * rx * 1.7;
    var ly = cy + (rng() - 0.5) * ry * 1.7;
    var ll = rx * (0.1 + rng() * 0.14);
    var la = rng() * Math.PI * 2;
    ctx.strokeStyle = ly < cy
      ? "rgba(255,255,255," + (0.1 + rng() * 0.16) + ")"
      : "rgba(0,40,18," + (0.1 + rng() * 0.18) + ")";
    ctx.lineWidth = Math.max(1, rx * 0.035);
    ctx.beginPath();
    ctx.moveTo(lx, ly);
    ctx.quadraticCurveTo(lx + Math.cos(la) * ll * 0.5, ly + Math.sin(la) * ll * 0.5 - ll * 0.22,
      lx + Math.cos(la) * ll, ly + Math.sin(la) * ll);
    ctx.stroke();
  }
  ctx.restore();
  void alpha;
}
function drawProp(p, pt, sc, alpha, now) {
  var S = p.scale * unit * sc;
  var t = reducedMotion || spriteMode ? 0 : now / 1000;
  var sway = reducedMotion || spriteMode ? 0 : Math.sin(t * 1.15 + p.phase) * S * 0.022;
  var i, part;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (p.kind === "pine") {
    var prng = mulberry32(p.seed ^ 0x51ab);
    ctx.strokeStyle = scene.trunk;
    ctx.lineWidth = S * 0.085;
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    ctx.quadraticCurveTo(pt.x + sway * 0.4, pt.y - S * 0.55, pt.x + sway, pt.y - S * 1.1);
    ctx.stroke();
    // conifer canopy: irregular foliage clusters narrowing upward,
    // each offset and shaded — a tree silhouette, never a triangle
    var tiers = [
      [0.0, -0.42, 0.52, 0.3], [-0.3, -0.52, 0.34, 0.24], [0.3, -0.5, 0.34, 0.24],
      [0.02, -0.72, 0.44, 0.28], [-0.24, -0.82, 0.28, 0.21], [0.25, -0.8, 0.28, 0.21],
      [0.0, -1.0, 0.34, 0.25], [-0.15, -1.12, 0.22, 0.18], [0.14, -1.1, 0.22, 0.18],
      [0.0, -1.28, 0.2, 0.2]
    ];
    for (i = 0; i < tiers.length; i++) {
      var tr = tiers[i];
      foliage(pt.x + (tr[0] + (prng() - 0.5) * 0.07) * S + sway * (0.4 + i * 0.07),
        pt.y + tr[1] * S, tr[2] * S, tr[3] * S,
        i % 3 === 0 ? scene.leaf : shadeHex(scene.leaf, -12),
        scene.leaf2, prng, alpha);
    }
  } else if (p.kind === "leafTree" || p.kind === "sakuraTree") {
    var trng = mulberry32(p.seed ^ 0x77c3);
    var topY = pt.y - S * 0.8;
    ctx.strokeStyle = scene.trunk;
    ctx.lineWidth = S * 0.1;
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    ctx.quadraticCurveTo(pt.x + p.flip * S * 0.09, pt.y - S * 0.44, pt.x + sway, topY);
    ctx.stroke();
    ctx.lineWidth = S * 0.045;
    for (i = 0; i < 4; i++) {
      part = p.parts[i * 2];
      ctx.beginPath();
      ctx.moveTo(pt.x + sway * 0.6, pt.y - S * 0.56);
      ctx.quadraticCurveTo(pt.x + part[0] * S * 0.6, pt.y - S * 0.8,
        pt.x + part[0] * S + sway, pt.y + part[1] * S);
      ctx.stroke();
    }
    // back layer darker, front layer lit — irregular canopies, not circles
    for (i = 0; i < p.parts.length; i++) {
      part = p.parts[i];
      foliage(pt.x + part[0] * S + sway, pt.y + part[1] * S,
        part[2] * S * 1.15, part[2] * S * 0.92,
        shadeHex(scene.leaf, -18), scene.leaf, trng, alpha);
    }
    for (i = 0; i < p.parts.length; i += 2) {
      part = p.parts[i];
      foliage(pt.x + (part[0] - 0.07) * S + sway, pt.y + (part[1] - 0.1) * S,
        part[2] * S * 0.82, part[2] * S * 0.66,
        scene.leaf, scene.leaf2, trng, alpha);
    }
    if (p.kind === "sakuraTree") {
      // sparse tiny blossoms tucked into the canopy
      ctx.fillStyle = "rgba(255,240,246,0.85)";
      for (i = 0; i < 14; i++) {
        part = p.parts[i % p.parts.length];
        ctx.beginPath();
        ctx.arc(pt.x + (part[0] + (trng() - 0.5) * 0.4) * S + sway,
          pt.y + (part[1] + (trng() - 0.5) * 0.34) * S,
          Math.max(1.1, S * 0.02), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (p.kind === "bush") {
    var brng = mulberry32(p.seed ^ 0x31d7);
    // raised leafy mound sitting on the ground, layered back to front
    foliage(pt.x - S * 0.3 + sway * 0.4, pt.y - S * 0.2, S * 0.34, S * 0.27,
      shadeHex(scene.leaf, -16), scene.leaf, brng, alpha);
    foliage(pt.x + S * 0.3 + sway * 0.4, pt.y - S * 0.2, S * 0.34, S * 0.27,
      shadeHex(scene.leaf, -10), scene.leaf, brng, alpha);
    foliage(pt.x + sway * 0.5, pt.y - S * 0.34, S * 0.42, S * 0.33,
      scene.leaf, scene.leaf2, brng, alpha);
    foliage(pt.x - S * 0.12 + sway * 0.5, pt.y - S * 0.46, S * 0.27, S * 0.21,
      scene.leaf, scene.leaf2, brng, alpha);
    // a few grass blades poking out at the base
    ctx.strokeStyle = scene.leaf2;
    ctx.lineWidth = Math.max(1.1, S * 0.026);
    for (i = 0; i < 7; i++) {
      var bgx = pt.x + (brng() - 0.5) * S * 1.05;
      ctx.beginPath();
      ctx.moveTo(bgx, pt.y + S * 0.02);
      ctx.quadraticCurveTo(bgx + S * 0.03, pt.y - S * 0.12, bgx + (brng() - 0.5) * S * 0.16, pt.y - S * (0.16 + brng() * 0.1));
      ctx.stroke();
    }
  } else if (p.kind === "palm") {
    var lean = p.flip * S * 0.3;
    var crownX = pt.x + lean + sway, crownY = pt.y - S * 1.12;
    for (i = 0; i < 4; i++) {
      var f0 = i / 4, f1 = (i + 1) / 4;
      ctx.strokeStyle = i % 2 ? "#7d4f36" : scene.trunk;
      ctx.lineWidth = S * (0.11 - i * 0.018);
      ctx.beginPath();
      ctx.moveTo(pt.x + lean * f0 * f0, pt.y - S * 1.12 * f0);
      ctx.lineTo(pt.x + lean * f1 * f1 + sway * f1, pt.y - S * 1.12 * f1);
      ctx.stroke();
    }
    for (i = 0; i < p.parts.length; i++) {
      part = p.parts[i];
      var dx = Math.cos(part[0]), dy = Math.sin(part[0]) * 0.42 - 0.3;
      var ex = crownX + dx * part[1] * S * 0.78, ey = crownY + dy * part[1] * S * 0.62 + S * 0.24;
      ctx.strokeStyle = i % 2 ? scene.leaf2 : scene.leaf;
      ctx.lineWidth = S * 0.05;
      ctx.beginPath();
      ctx.moveTo(crownX, crownY);
      ctx.quadraticCurveTo(crownX + dx * part[1] * S * 0.44, crownY + dy * part[1] * S * 0.5 - S * 0.13, ex, ey);
      ctx.stroke();
      if (!lowQuality) {
        ctx.lineWidth = S * 0.022;
        for (var lf = 1; lf <= (PERF ? 2 : 3); lf++) {
          var q = lf / 4;
          var qx = crownX + (ex - crownX) * q, qy = crownY + (ey - crownY) * q - Math.sin(q * Math.PI) * S * 0.1;
          ctx.beginPath();
          ctx.moveTo(qx, qy);
          ctx.lineTo(qx + dx * S * 0.1, qy + S * 0.13);
          ctx.stroke();
        }
      }
    }
    ctx.fillStyle = "#5d3d24";
    for (i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.arc(crownX + i * S * 0.09, crownY + S * 0.07, S * 0.06, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (p.kind === "flowers" || p.kind === "anemone") {
    var frng = mulberry32(p.seed ^ 0x9e21);
    // grass tuft base first
    ctx.strokeStyle = p.kind === "anemone" ? scene.leaf : scene.leaf2;
    ctx.lineWidth = Math.max(1.1, S * 0.026);
    for (i = 0; i < 9; i++) {
      var ggx = pt.x + (frng() - 0.5) * S * 0.95;
      ctx.beginPath();
      ctx.moveTo(ggx, pt.y + S * 0.02);
      ctx.quadraticCurveTo(ggx + S * 0.02, pt.y - S * 0.14,
        ggx + (frng() - 0.5) * S * 0.22, pt.y - S * (0.2 + frng() * 0.14));
      ctx.stroke();
    }
    for (i = 0; i < p.parts.length; i += 2) {
      part = p.parts[i];
      var fx = pt.x + part[0] * S + sway * 0.7, fy = pt.y + part[1] * S - S * 0.16;
      ctx.strokeStyle = p.kind === "anemone" ? "#e58bb4" : scene.leaf;
      ctx.lineWidth = Math.max(1.1, S * 0.024);
      ctx.beginPath();
      ctx.moveTo(pt.x + part[0] * S, pt.y);
      ctx.quadraticCurveTo(fx, (pt.y + fy) / 2, fx, fy);
      ctx.stroke();
      if (p.kind === "anemone") {
        // tentacle crown: fine curved strokes, not a blob
        ctx.strokeStyle = part[3] < 0.5 ? "#ff9ec4" : "#c77dff";
        ctx.lineWidth = Math.max(1.1, S * 0.028);
        for (var tn = 0; tn < 7; tn++) {
          var ta = (tn / 7) * Math.PI * 2 + frng() * 0.5;
          ctx.beginPath();
          ctx.moveTo(fx, fy);
          ctx.quadraticCurveTo(fx + Math.cos(ta) * S * 0.07, fy + Math.sin(ta) * S * 0.05 - S * 0.04,
            fx + Math.cos(ta) * S * 0.11, fy + Math.sin(ta) * S * 0.08 - S * 0.02);
          ctx.stroke();
        }
      } else {
        // five small petals around a centre
        var petalCol = part[3] < 0.4 ? scene.accent : part[3] < 0.7 ? "#ffffff" : "#ffd98a";
        ctx.fillStyle = petalCol;
        var pr = Math.max(2.2, S * 0.045);
        for (var pt2 = 0; pt2 < 5; pt2++) {
          var pa = (pt2 / 5) * Math.PI * 2 - Math.PI / 2;
          ctx.beginPath();
          ctx.ellipse(fx + Math.cos(pa) * pr, fy + Math.sin(pa) * pr, pr * 0.72, pr * 0.46, pa, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = "#e8a33d";
        ctx.beginPath();
        ctx.arc(fx, fy, pr * 0.42, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (p.kind === "grass" || p.kind === "wheat") {
    for (i = 0; i < p.parts.length; i++) {
      part = p.parts[i];
      var gx = pt.x + part[0] * S, gh = part[1] * S * (p.kind === "grass" ? 0.62 : 1);
      var tipX = gx + part[2] * S + sway * 1.6, tipY = pt.y - gh;
      ctx.strokeStyle = p.kind === "wheat" ? "#d9a83e" : scene.leaf;
      ctx.lineWidth = Math.max(1.1, S * 0.024);
      ctx.beginPath();
      ctx.moveTo(gx, pt.y);
      ctx.quadraticCurveTo(gx + part[2] * S * 0.3, pt.y - gh * 0.6, tipX, tipY);
      ctx.stroke();
      if (p.kind === "wheat") {
        ctx.fillStyle = "#eec96e";
        for (var g = 0; g < 3; g++) {
          ctx.save();
          ctx.translate(tipX + (g - 1) * S * 0.045, tipY + g * S * 0.07);
          ctx.rotate(part[2] + (g - 1) * 0.5);
          ctx.beginPath();
          ctx.ellipse(0, 0, S * 0.035, S * 0.085, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
    }
  } else if (p.kind === "coral") {
    var coralCols = ["#ff7a8a", "#ff9e64", "#c77dff", "#ff5d8f"];
    var col = coralCols[p.seed % 4];
    for (i = 0; i < p.parts.length; i++) {
      part = p.parts[i];
      var bx = pt.x + part[0] * S, bh = part[1] * S;
      var tx = bx + part[2] * S * 0.5 + sway, ty = pt.y - bh;
      ctx.strokeStyle = col;
      ctx.lineWidth = S * 0.085;
      ctx.beginPath();
      ctx.moveTo(bx, pt.y);
      ctx.quadraticCurveTo(bx + part[2] * S * 0.16, pt.y - bh * 0.55, tx, ty);
      ctx.stroke();
      ctx.lineWidth = S * 0.05;
      ctx.beginPath();
      ctx.moveTo(bx + part[2] * S * 0.1, pt.y - bh * 0.45);
      ctx.lineTo(tx - S * 0.2, ty + bh * 0.24);
      ctx.moveTo(bx + part[2] * S * 0.16, pt.y - bh * 0.62);
      ctx.lineTo(tx + S * 0.18, ty + bh * 0.18);
      ctx.stroke();
      ctx.fillStyle = "rgba(255,255,255,0.75)";
      ctx.beginPath();
      ctx.arc(tx, ty, S * 0.045, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (p.kind === "kelp") {
    for (i = 0; i < p.parts.length; i++) {
      part = p.parts[i];
      var kx = pt.x + part[0] * S, kh = part[1] * S;
      var ksway = reducedMotion ? 0 : Math.sin(t * 0.9 + p.phase + part[2]) * S * 0.14;
      ctx.strokeStyle = i % 2 ? scene.leaf2 : scene.leaf;
      ctx.globalAlpha = alpha * 0.88;
      ctx.lineWidth = S * 0.1;
      ctx.beginPath();
      ctx.moveTo(kx, pt.y);
      ctx.bezierCurveTo(kx - ksway, pt.y - kh * 0.36, kx + ksway, pt.y - kh * 0.68, kx + ksway * 1.3, pt.y - kh);
      ctx.stroke();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = "#ffd166";
      ctx.beginPath();
      ctx.arc(kx + ksway * 0.5, pt.y - kh * 0.55, S * 0.045, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (p.kind === "shell") {
    if (p.seed % 2 === 0) {
      ctx.fillStyle = "#ff9e5e";
      for (i = 0; i < 5; i++) {
        var aa = -Math.PI / 2 + (i / 5) * Math.PI * 2;
        ctx.save();
        ctx.translate(pt.x, pt.y - S * 0.12);
        ctx.rotate(aa + Math.PI / 2);
        ctx.beginPath();
        ctx.ellipse(0, -S * 0.2, S * 0.11, S * 0.24, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = "#ffc48a";
      ctx.beginPath();
      ctx.arc(pt.x, pt.y - S * 0.12, S * 0.13, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = "#ffd9c9";
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, S * 0.42, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#e89a8a";
      ctx.lineWidth = Math.max(1.2, S * 0.035);
      for (i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo(pt.x, pt.y);
        ctx.lineTo(pt.x + i * S * 0.18, pt.y - S * (0.42 - Math.abs(i) * 0.07));
        ctx.stroke();
      }
    }
  } else if (p.kind === "mushroom") {
    var caps = [[0, 1], [-0.34, 0.62], [0.36, 0.74]];
    for (i = 0; i < caps.length; i++) {
      var mx = pt.x + caps[i][0] * S, ms = caps[i][1] * S;
      ctx.fillStyle = "#fff4e0";
      poly([{ x: mx - ms * 0.11, y: pt.y }, { x: mx + ms * 0.11, y: pt.y }, { x: mx + ms * 0.07, y: pt.y - ms * 0.34 }, { x: mx - ms * 0.07, y: pt.y - ms * 0.34 }]);
      ctx.fill();
      ctx.fillStyle = i === 0 ? "#e84f5e" : "#2fbfa8";
      ctx.beginPath();
      ctx.arc(mx, pt.y - ms * 0.32, ms * 0.34, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.9)";
      ctx.beginPath();
      ctx.arc(mx - ms * 0.14, pt.y - ms * 0.5, ms * 0.06, 0, Math.PI * 2);
      ctx.arc(mx + ms * 0.12, pt.y - ms * 0.42, ms * 0.045, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (p.kind === "fence") {
    ctx.strokeStyle = scene.trunk;
    ctx.lineWidth = S * 0.055;
    for (var rail = 0; rail < 2; rail++) {
      ctx.beginPath();
      ctx.moveTo(pt.x - S * 0.62, pt.y - S * (0.3 - rail * 0.17));
      ctx.lineTo(pt.x + S * 0.62, pt.y - S * (0.3 - rail * 0.17) - p.flip * S * 0.1);
      ctx.stroke();
    }
    ctx.fillStyle = scene.trunk;
    for (i = 0; i < 5; i++) {
      var px = pt.x - S * 0.58 + i * S * 0.29;
      var py = pt.y - p.flip * (i - 2) * S * 0.025;
      ctx.fillRect(px - S * 0.035, py - S * 0.42, S * 0.07, S * 0.42);
      poly([{ x: px - S * 0.05, y: py - S * 0.42 }, { x: px + S * 0.05, y: py - S * 0.42 }, { x: px, y: py - S * 0.52 }]);
      ctx.fill();
    }
  } else if (p.kind === "hay") {
    var hrng = mulberry32(p.seed ^ 0x44aa);
    var hayGrad = ctx.createLinearGradient(0, pt.y - S * 0.66, 0, pt.y);
    hayGrad.addColorStop(0, "#f7dc8a");
    hayGrad.addColorStop(1, "#c9973f");
    blobPath(pt.x, pt.y - S * 0.3, S * 0.5, S * 0.34, hrng, 0.22);
    ctx.fillStyle = hayGrad;
    ctx.fill();
    ctx.save();
    blobPath(pt.x, pt.y - S * 0.3, S * 0.49, S * 0.33, hrng, 0.2);
    ctx.clip();
    ctx.strokeStyle = "rgba(150,105,35,0.5)";
    ctx.lineWidth = Math.max(1, S * 0.024);
    for (i = 0; i < 16; i++) {
      var hx = pt.x + (hrng() - 0.5) * S * 0.9;
      var hy = pt.y - S * 0.3 + (hrng() - 0.5) * S * 0.55;
      ctx.beginPath();
      ctx.moveTo(hx, hy);
      ctx.quadraticCurveTo(hx + S * 0.08, hy - S * 0.05, hx + S * (0.12 + hrng() * 0.1), hy + (hrng() - 0.5) * S * 0.08);
      ctx.stroke();
    }
    ctx.restore();
  } else if (p.kind === "lantern") {
    ctx.fillStyle = scene.rock;
    ctx.fillRect(pt.x - S * 0.2, pt.y - S * 0.1, S * 0.4, S * 0.1);
    ctx.fillRect(pt.x - S * 0.07, pt.y - S * 0.52, S * 0.14, S * 0.44);
    ctx.fillRect(pt.x - S * 0.22, pt.y - S * 0.88, S * 0.44, S * 0.38);
    glowDot(pt.x, pt.y - S * 0.69, S * 0.42, "255,190,90", 0.4 * alpha);
    ctx.fillStyle = "#ffd98a";
    ctx.fillRect(pt.x - S * 0.12, pt.y - S * 0.8, S * 0.24, S * 0.22);
    ctx.fillStyle = scene.rock;
    poly([{ x: pt.x - S * 0.34, y: pt.y - S * 0.88 }, { x: pt.x + S * 0.34, y: pt.y - S * 0.88 }, { x: pt.x + S * 0.16, y: pt.y - S * 1.08 }, { x: pt.x - S * 0.16, y: pt.y - S * 1.08 }]);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(pt.x, pt.y - S * 1.14, S * 0.07, 0, Math.PI * 2);
    ctx.fill();
  } else if (p.kind === "lamp") {
    ctx.strokeStyle = "#232c4a";
    ctx.lineWidth = S * 0.055;
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    ctx.lineTo(pt.x, pt.y - S * 1.02);
    ctx.quadraticCurveTo(pt.x, pt.y - S * 1.14, pt.x + p.flip * S * 0.24, pt.y - S * 1.12);
    ctx.stroke();
    var lampRgb = p.seed % 2 ? "255,205,120" : "150,230,255";
    glowDot(pt.x + p.flip * S * 0.26, pt.y - S * 1.08, S * 0.5, lampRgb, 0.55 * alpha);
    ctx.fillStyle = "#fff6da";
    ctx.beginPath();
    ctx.arc(pt.x + p.flip * S * 0.26, pt.y - S * 1.08, S * 0.09, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#232c4a";
    ctx.fillRect(pt.x - S * 0.11, pt.y - S * 0.06, S * 0.22, S * 0.06);
  } else if (p.kind === "cottage") {
    var cw = S * 1.05, ch = S * 0.66;
    ctx.fillStyle = "#fff6e6";
    ctx.fillRect(pt.x - cw / 2, pt.y - ch, cw, ch);
    ctx.fillStyle = "rgba(160,110,70,0.35)";
    ctx.fillRect(pt.x - cw / 2, pt.y - ch, cw * 0.16, ch);
    ctx.strokeStyle = "#a86a42";
    ctx.lineWidth = S * 0.045;
    ctx.strokeRect(pt.x - cw / 2, pt.y - ch, cw, ch);
    // chimney smoke
    if (!reducedMotion) {
      for (i = 0; i < 3; i++) {
        var smokeF = wrap01(t * 0.14 + i / 3 + p.phase);
        ctx.fillStyle = "rgba(255,255,255," + (0.5 * (1 - smokeF)) + ")";
        ctx.beginPath();
        ctx.arc(pt.x + cw * 0.3 + smokeF * S * 0.24, pt.y - ch - S * 0.42 - smokeF * S * 0.5, S * (0.07 + smokeF * 0.11), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.fillStyle = "#8a5a44";
    ctx.fillRect(pt.x + cw * 0.24, pt.y - ch - S * 0.44, S * 0.15, S * 0.34);
    ctx.fillStyle = "#d96a4a";
    poly([
      { x: pt.x - cw * 0.62, y: pt.y - ch }, { x: pt.x, y: pt.y - ch - S * 0.52 },
      { x: pt.x + cw * 0.62, y: pt.y - ch }, { x: pt.x + cw * 0.44, y: pt.y - ch },
      { x: pt.x, y: pt.y - ch - S * 0.36 }, { x: pt.x - cw * 0.44, y: pt.y - ch }
    ]);
    ctx.fill();
    ctx.fillStyle = "#7a4a2e";
    ctx.beginPath();
    ctx.arc(pt.x - cw * 0.22, pt.y - S * 0.34, S * 0.13, Math.PI, 0);
    ctx.lineTo(pt.x - cw * 0.22 + S * 0.13, pt.y);
    ctx.lineTo(pt.x - cw * 0.22 - S * 0.13, pt.y);
    ctx.closePath();
    ctx.fill();
    glowDot(pt.x + cw * 0.26, pt.y - S * 0.4, S * 0.3, "255,200,110", 0.45 * alpha);
    ctx.fillStyle = "#ffd98a";
    ctx.fillRect(pt.x + cw * 0.14, pt.y - S * 0.52, S * 0.24, S * 0.24);
    ctx.strokeStyle = "#a86a42";
    ctx.lineWidth = S * 0.03;
    ctx.strokeRect(pt.x + cw * 0.14, pt.y - S * 0.52, S * 0.24, S * 0.24);
    ctx.beginPath();
    ctx.moveTo(pt.x + cw * 0.26, pt.y - S * 0.52);
    ctx.lineTo(pt.x + cw * 0.26, pt.y - S * 0.28);
    ctx.stroke();
  } else if (p.kind === "torii") {
    var tw = S * 0.62, th = S * 1.18;
    ctx.fillStyle = "#c22e24";
    poly([{ x: pt.x - tw - S * 0.07, y: pt.y }, { x: pt.x - tw + S * 0.07, y: pt.y }, { x: pt.x - tw + S * 0.05, y: pt.y - th }, { x: pt.x - tw - S * 0.05, y: pt.y - th }]);
    ctx.fill();
    poly([{ x: pt.x + tw - S * 0.07, y: pt.y }, { x: pt.x + tw + S * 0.07, y: pt.y }, { x: pt.x + tw + S * 0.05, y: pt.y - th }, { x: pt.x + tw - S * 0.05, y: pt.y - th }]);
    ctx.fill();
    ctx.fillStyle = "rgba(0,0,0,0.18)";
    ctx.fillRect(pt.x + tw - S * 0.01, pt.y - th, S * 0.06, th);
    ctx.strokeStyle = "#d9382e";
    ctx.lineWidth = S * 0.13;
    ctx.beginPath();
    ctx.moveTo(pt.x - tw - S * 0.34, pt.y - th - S * 0.1);
    ctx.quadraticCurveTo(pt.x, pt.y - th + S * 0.04, pt.x + tw + S * 0.34, pt.y - th - S * 0.1);
    ctx.stroke();
    ctx.lineWidth = S * 0.09;
    ctx.beginPath();
    ctx.moveTo(pt.x - tw - S * 0.16, pt.y - th * 0.8);
    ctx.lineTo(pt.x + tw + S * 0.16, pt.y - th * 0.8);
    ctx.stroke();
    ctx.fillStyle = "#8a1f18";
    ctx.fillRect(pt.x - S * 0.055, pt.y - th - S * 0.02, S * 0.11, S * 0.24);
  } else if (p.kind === "lighthouse") {
    var lh = S * 1.5, lw2 = S * 0.3;
    ctx.fillStyle = scene.ground2;
    ctx.beginPath();
    ctx.ellipse(pt.x, pt.y + S * 0.02, S * 0.68, S * 0.17, 0, Math.PI, Math.PI * 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = scene.leaf;
    for (i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.ellipse(pt.x + i * S * 0.26, pt.y - S * 0.1, S * 0.16, S * 0.09, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.save();
    poly([
      { x: pt.x - lw2, y: pt.y }, { x: pt.x + lw2, y: pt.y },
      { x: pt.x + lw2 * 0.66, y: pt.y - lh }, { x: pt.x - lw2 * 0.66, y: pt.y - lh }
    ]);
    ctx.clip();
    for (i = 0; i < 5; i++) {
      ctx.fillStyle = i % 2 ? "#e84f5e" : "#fff6ea";
      ctx.fillRect(pt.x - lw2, pt.y - lh + (i / 5) * lh, lw2 * 2, lh / 5 + 1);
    }
    ctx.fillStyle = "rgba(90,40,70,0.2)";
    ctx.fillRect(pt.x, pt.y - lh, lw2, lh);
    ctx.restore();
    ctx.fillStyle = "#3a2a44";
    ctx.fillRect(pt.x - lw2 * 0.95, pt.y - lh - S * 0.07, lw2 * 1.9, S * 0.08);
    glowDot(pt.x, pt.y - lh - S * 0.18, S * 0.55, "255,230,160", 0.6 * alpha);
    ctx.fillStyle = "#ffe9a8";
    ctx.fillRect(pt.x - lw2 * 0.55, pt.y - lh - S * 0.3, lw2 * 1.1, S * 0.23);
    ctx.fillStyle = "#3a2a44";
    poly([{ x: pt.x - lw2 * 0.85, y: pt.y - lh - S * 0.3 }, { x: pt.x + lw2 * 0.85, y: pt.y - lh - S * 0.3 }, { x: pt.x, y: pt.y - lh - S * 0.56 }]);
    ctx.fill();
    ctx.fillStyle = "#3a2a44";
    ctx.fillRect(pt.x - S * 0.07, pt.y - S * 0.3, S * 0.14, S * 0.3);
  } else if (p.kind === "windmill") {
    var wh = S * 1.35;
    ctx.fillStyle = "#f2e2c4";
    poly([
      { x: pt.x - S * 0.34, y: pt.y }, { x: pt.x + S * 0.34, y: pt.y },
      { x: pt.x + S * 0.2, y: pt.y - wh }, { x: pt.x - S * 0.2, y: pt.y - wh }
    ]);
    ctx.fill();
    ctx.fillStyle = "rgba(150,100,50,0.28)";
    poly([{ x: pt.x, y: pt.y }, { x: pt.x + S * 0.34, y: pt.y }, { x: pt.x + S * 0.2, y: pt.y - wh }, { x: pt.x, y: pt.y - wh }]);
    ctx.fill();
    ctx.fillStyle = "#a85a38";
    poly([{ x: pt.x - S * 0.3, y: pt.y - wh }, { x: pt.x + S * 0.3, y: pt.y - wh }, { x: pt.x, y: pt.y - wh - S * 0.34 }]);
    ctx.fill();
    ctx.fillStyle = "#6b4232";
    ctx.fillRect(pt.x - S * 0.09, pt.y - S * 0.36, S * 0.18, S * 0.36);
    ctx.fillStyle = "#ffd98a";
    ctx.fillRect(pt.x - S * 0.08, pt.y - wh * 0.68, S * 0.16, S * 0.18);
    var hubX = pt.x, hubY = pt.y - wh - S * 0.06;
    var rot = (reducedMotion ? 0.6 : t * 0.32) + p.phase;
    for (i = 0; i < 4; i++) {
      var ba = rot + (i / 4) * Math.PI * 2;
      var bx2 = hubX + Math.cos(ba) * S * 0.78, by2 = hubY + Math.sin(ba) * S * 0.78;
      ctx.strokeStyle = "#7a5230";
      ctx.lineWidth = S * 0.045;
      ctx.beginPath();
      ctx.moveTo(hubX, hubY);
      ctx.lineTo(bx2, by2);
      ctx.stroke();
      ctx.save();
      ctx.translate(bx2, by2);
      ctx.rotate(ba + Math.PI / 2);
      ctx.fillStyle = "rgba(255,248,230,0.92)";
      ctx.fillRect(-S * 0.02, -S * 0.3, S * 0.17, S * 0.58);
      ctx.strokeStyle = "rgba(122,82,48,0.6)";
      ctx.lineWidth = Math.max(1, S * 0.02);
      ctx.strokeRect(-S * 0.02, -S * 0.3, S * 0.17, S * 0.58);
      ctx.restore();
    }
    ctx.fillStyle = "#7a5230";
    ctx.beginPath();
    ctx.arc(hubX, hubY, S * 0.07, 0, Math.PI * 2);
    ctx.fill();
  } else if (p.kind === "building") {
    var bh2 = S * 1.62;
    var B = { x: pt.x, y: pt.y - S * 0.24 }, R = { x: pt.x + S * 0.5, y: pt.y };
    var F = { x: pt.x, y: pt.y + S * 0.24 }, L = { x: pt.x - S * 0.5, y: pt.y };
    function up(q) { return { x: q.x, y: q.y - bh2 }; }
    poly([L, F, up(F), up(L)]);
    ctx.fillStyle = "#121a36";
    ctx.fill();
    poly([F, R, up(R), up(F)]);
    ctx.fillStyle = "#1d2749";
    ctx.fill();
    poly([up(B), up(R), up(F), up(L)]);
    ctx.fillStyle = "#2c3866";
    ctx.fill();
    ctx.strokeStyle = "rgba(150,180,255,0.35)";
    ctx.lineWidth = 1.2;
    poly([up(B), up(R), up(F), up(L)]);
    ctx.stroke();
    var cols = p.parts[p.parts.length - 1][0], rows = p.parts[p.parts.length - 1][1];
    for (i = 0; i < p.parts.length - 1; i++) {
      part = p.parts[i];
      if (lowQuality && part[2] < 0.35) continue;
      var leftFace = part[2] < 0.5;
      var a0 = leftFace ? up(L) : up(F), a1 = leftFace ? up(F) : up(R);
      var b0 = leftFace ? L : F, b1 = leftFace ? F : R;
      var u = part[0] + 0.5 / cols;
      var v = part[1] + 0.5 / rows;
      var wx = (a0.x + (a1.x - a0.x) * u) * (1 - v) + (b0.x + (b1.x - b0.x) * u) * v;
      var wy = (a0.y + (a1.y - a0.y) * u) * (1 - v) + (b0.y + (b1.y - b0.y) * u) * v;
      var tw2 = reducedMotion ? 0.85 : 0.65 + 0.35 * Math.sin(t * 1.1 + part[2] * 26);
      ctx.fillStyle = part[2] < 0.34 ? "rgba(255,205,120," + 0.9 * tw2 + ")" : "rgba(150,225,255," + 0.85 * tw2 + ")";
      ctx.fillRect(wx - S * 0.035, wy - S * 0.05, S * 0.07, S * 0.1);
    }
    // neon corner strip + rooftop beacon
    var stripCols = ["255,79,216", "64,224,255", "255,190,80"];
    var scol = stripCols[p.seed % 3];
    ctx.strokeStyle = "rgba(" + scol + ",0.28)";
    ctx.lineWidth = S * 0.09;
    ctx.beginPath();
    ctx.moveTo(F.x, F.y);
    ctx.lineTo(F.x, F.y - bh2);
    ctx.stroke();
    ctx.strokeStyle = "rgba(" + scol + ",0.95)";
    ctx.lineWidth = S * 0.03;
    ctx.beginPath();
    ctx.moveTo(F.x, F.y);
    ctx.lineTo(F.x, F.y - bh2);
    ctx.stroke();
    ctx.strokeStyle = "#2c3866";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y - S * 0.24 - bh2);
    ctx.lineTo(pt.x, pt.y - S * 0.24 - bh2 - S * 0.34);
    ctx.stroke();
    if (reducedMotion || Math.sin(t * 2.4 + p.phase) > 0.2) {
      ctx.fillStyle = "rgba(255,80,90,0.95)";
      ctx.beginPath();
      ctx.arc(pt.x, pt.y - S * 0.24 - bh2 - S * 0.36, Math.max(1.8, S * 0.035), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}
function drawEnvironment(now) {
  var i;
  // the place itself: trees, palms, coral, buildings... back to front,
  // each grounded with a soft contact shadow
  for (i = 0; i < envProps.length; i++) {
    var p = envProps[i];
    var pp = envPoint(p, 0);
    var S = p.scale * unit * pp.scale;
    if (pp.pt.y < -S * 2.4 || pp.pt.y > H + S * 1.2 || pp.pt.x < -S * 1.8 || pp.pt.x > W + S * 1.8) continue;
    if (p.kind === "building") {
      shadowEllipse(pp.pt, S * 0.85, pp.alpha * 0.8);
    } else {
      shadowEllipse(pp.pt, S * 0.52, pp.alpha * 0.85);
    }
    drawPropCached(p, pp.pt, pp.scale, pp.alpha, now);
  }
}

// Near-camera silhouettes framing the bottom corners. They slide away
// fastest as the camera climbs, which reads as real foreground depth.
function drawForeground(now) {
  var fade = Math.max(0, 1 - cam / (blockH * 5));
  if (fade <= 0.02 || quality >= 3) return;
  var t = reducedMotion ? 0 : now / 1000;
  var drop = cam * 0.85;
  ctx.save();
  ctx.lineCap = "round";
  for (var side = -1; side <= 1; side += 2) {
    var ox = side < 0 ? -unit * 0.25 : W + unit * 0.25;
    var oy = H + unit * 0.3 + drop;
    if (scene.city) {
      var bw = W * 0.15, bh = H * 0.3;
      ctx.globalAlpha = 0.62 * fade;
      ctx.fillStyle = "#070b1c";
      ctx.fillRect(side < 0 ? -bw * 0.35 : W - bw * 0.65, H - bh + drop, bw, bh + unit);
      ctx.globalAlpha = 0.8 * fade;
      for (var wi = 0; wi < 14; wi++) {
        var hash = Math.sin(wi * 47.3 + side * 13.7) * 0.5 + 0.5;
        if (hash < 0.4) continue;
        ctx.fillStyle = hash < 0.75 ? "rgba(255,205,120,0.9)" : "rgba(150,225,255,0.9)";
        ctx.fillRect(
          (side < 0 ? 0 : W - bw * 0.65) + (wi % 3) * bw * 0.24 + 6,
          H - bh + drop + Math.floor(wi / 3) * bh * 0.19 + 12, 5, 7);
      }
      continue;
    }
    for (var i = 0; i < (PERF ? 4 : 7); i++) {
      var hash2 = Math.sin(i * 61.7 + side * 29.3) * 0.5 + 0.5;
      var len = unit * (1.15 + hash2 * 1.15);
      var ang = -Math.PI / 2 + side * (0.25 + hash2 * 0.75);
      var sway = reducedMotion ? 0 : Math.sin(t * 1.05 + i * 1.3 + side) * unit * 0.05;
      var ex = ox - side * len * (0.16 + hash2 * 0.34) + sway;
      var ey = oy - len;
      ctx.globalAlpha = (0.2 + hash2 * 0.14) * fade;
      ctx.strokeStyle = scene.near;
      ctx.lineWidth = unit * 0.055;
      ctx.beginPath();
      ctx.moveTo(ox, oy);
      ctx.quadraticCurveTo(ox + (ex - ox) * 0.35, oy - len * 0.62, ex, ey);
      ctx.stroke();
      ctx.fillStyle = scene.leaf;
      for (var lf = 1; lf <= (PERF ? 2 : 3); lf++) {
        var q = lf / 4;
        var qx = ox + (ex - ox) * q, qy = oy + (ey - oy) * q;
        var llen = unit * (0.34 - lf * 0.05), lwid = unit * 0.09;
        ctx.save();
        ctx.translate(qx, qy);
        ctx.rotate(ang + side * 0.7);
        ctx.beginPath();
        ctx.moveTo(-llen / 2, 0);
        ctx.quadraticCurveTo(0, -lwid, llen / 2, 0);
        ctx.quadraticCurveTo(0, lwid, -llen / 2, 0);
        ctx.fill();
        ctx.restore();
      }
      if (scenePlace === "sakura") {
        ctx.fillStyle = scene.leaf2;
        ctx.globalAlpha = 0.55 * fade;
        for (var bl = 0; bl < (PERF ? 3 : 6); bl++) {
          var ba2 = bl * 1.15 + side;
          ctx.beginPath();
          ctx.ellipse(ex + Math.cos(ba2) * unit * 0.1, ey + Math.sin(ba2) * unit * 0.08,
            unit * 0.055, unit * 0.035, ba2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }
  ctx.restore();
}

// Ambient life of the place: petals, bubbles, rain, pollen, butterflies.
function drawParticles(now) {
  if (quality >= 3) return;
  var t = reducedMotion ? 0 : now / 1000;
  ctx.save();
  for (var i = 0; i < envParticles.length; i++) {
    if (quality === 1 && i % 2 === 1) continue;
    if (quality >= 2 && i % 4 !== 0) continue;
    var p = envParticles[i];
    var x, y, alpha;
    if (p.type === "bubble") {
      y = wrap01(p.y - t * p.speed * 2.4) * H;
      x = wrap01(p.x + Math.sin(t * 1.6 + p.phase) * 0.012) * W;
      alpha = 0.55;
      ctx.strokeStyle = "rgba(" + scene.particleColor + "," + alpha + ")";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(x, y, p.r * 3.4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = "rgba(255,255,255,0.75)";
      ctx.beginPath();
      ctx.arc(x - p.r * 1.1, y - p.r * 1.1, Math.max(0.8, p.r * 0.7), 0, Math.PI * 2);
      ctx.fill();
    } else if (p.type === "rain") {
      y = wrap01(p.y + t * p.speed * 11) * H;
      x = wrap01(p.x - t * 0.035) * W;
      ctx.strokeStyle = "rgba(" + scene.particleColor + ",0.3)";
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - 4, y + 15);
      ctx.stroke();
    } else if (p.type === "petal" || p.type === "leaf") {
      y = wrap01(p.y + t * p.speed * 1.5) * H;
      x = wrap01(p.x + Math.sin(t * 0.8 + p.phase) * 0.03 + t * p.drift) * W;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(p.rot + (reducedMotion ? 0 : t * 0.9 + Math.sin(t * 2 + p.phase) * 0.6));
      ctx.fillStyle = p.type === "petal"
        ? (p.hueOff < 0.5 ? "rgba(255,183,213,0.85)" : "rgba(255,225,238,0.9)")
        : "rgba(238,201,110,0.85)";
      ctx.beginPath();
      ctx.ellipse(0, 0, p.r * 3.1, p.r * 1.7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (p.type === "butterfly") {
      y = (0.2 + wrap01(p.y + Math.sin(t * 0.35 + p.phase) * 0.08) * 0.55) * H;
      x = wrap01(p.x + t * p.speed * 0.8) * W;
      var flap = reducedMotion ? 0.7 : Math.abs(Math.sin(t * 11 + p.phase));
      ctx.save();
      ctx.translate(x, y + Math.sin(t * 2.2 + p.phase) * 7);
      ctx.fillStyle = p.hueOff < 0.5 ? "rgba(255,143,178,0.9)" : "rgba(120,200,255,0.9)";
      for (var wside = -1; wside <= 1; wside += 2) {
        ctx.save();
        ctx.scale(wside * (0.3 + flap * 0.7), 1);
        ctx.beginPath();
        ctx.ellipse(6, -2, 7, 4.6, -0.5, 0, Math.PI * 2);
        ctx.ellipse(5, 3.4, 5.4, 3.6, 0.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = "rgba(60,40,60,0.85)";
      ctx.beginPath();
      ctx.ellipse(0, 0, 1.8, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else {
      var rise = p.type === "ember" ? -0.7 : 0.55;
      y = wrap01(p.y + t * p.speed * rise) * H;
      x = wrap01(p.x + Math.sin(t * 0.55 + p.phase) * 0.02 + t * p.drift) * W;
      alpha = reducedMotion ? 0.55 : 0.3 + 0.5 * Math.abs(Math.sin(t * 1.4 + p.phase));
      ctx.fillStyle = p.type === "ember"
        ? "rgba(255,170,90," + alpha + ")"
        : "rgba(" + scene.particleColor + "," + alpha * 0.8 + ")";
      ctx.beginPath();
      ctx.arc(x, y, p.r * (p.type === "spark" ? 1.1 : 1.5), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

// Planar reflection: the tower mirrored across the floor
// plane, clipped to the mirror surface. Flat-shaded, capped at 12 slabs,
// so it costs a fraction of a second full render.
function drawPlanarReflection(fade, plane) {
  if (quality >= 3) return;
  ctx.save();
  poly(plane);
  ctx.clip();
  var i;
  // the place reflected in the mirror platform: palms, trees, lamps and
  // buildings flipped under their bases, faint and rippled by the surface
  for (i = 0; i < envProps.length; i++) {
    var p = envProps[i];
    if (p.s < -3.1) continue;
    if (quality >= 2) continue;
    if (lowQuality && p.kind !== "lamp" && p.scale < 1.1) continue;
    var pp = envPoint(p, 0);
    if (pp.pt.y < -60 || pp.pt.y > H + 80) continue;
    ctx.save();
    ctx.translate(pp.pt.x, pp.pt.y);
    ctx.scale(1, -0.58);
    ctx.translate(-pp.pt.x, -pp.pt.y);
    drawPropCached(p, pp.pt, pp.scale, 0.17 * fade * pp.alpha, frameNow);
    ctx.restore();
  }
  var maxLvl = Math.min(blocks.length, quality >= 2 ? 3 : lowQuality ? 6 : 10);
  for (var lvl = maxLvl - 1; lvl >= 0; lvl--) {
    var blk = blocks[lvl];
    var a = fade * 0.38 * Math.pow(0.82, lvl);
    if (a < 0.02) continue;
    drawBox(blk.x, blk.z, blk.w, blk.d, -lvl - 1, blk.hue, { alpha: a, reflection: true, seed: blk.seed });
  }
  if (moving && blocks.length <= 12) {
    var top = topBlock();
    var mcx = top.x + (moving.axis === "x" ? moving.offset : 0);
    var mcz = top.z + (moving.axis === "z" ? moving.offset : 0);
    drawBox(mcx, mcz, moving.w, moving.d, -blocks.length - 1, moving.hue, { alpha: fade * 0.24, reflection: true, seed: moving.seed });
  }
  ctx.restore();
}

// The sliding slab reflected in the glossy top face of the tower:
// a ghost footprint that brightens as the slab lines up.
function drawTopReflection() {
  if (!moving || state !== "playing") return;
  var top = topBlock();
  var level = blocks.length;
  var topFp = footprint(top.w, top.d);
  var topPts = [], i;
  for (i = 0; i < topFp.length; i++) topPts.push(proj(top.x + topFp[i][0], top.z + topFp[i][1], level));
  var cx = top.x + (moving.axis === "x" ? moving.offset : 0);
  var cz = top.z + (moving.axis === "z" ? moving.offset : 0);
  var ghostFp = footprint(moving.w, moving.d);
  var ghostPts = [];
  for (i = 0; i < ghostFp.length; i++) ghostPts.push(proj(cx + ghostFp[i][0], cz + ghostFp[i][1], level - 1));
  var align = 1 - Math.min(1, Math.abs(moving.offset) / 1.2);
  ctx.save();
  smoothClosed(topPts);
  ctx.clip();
  poly(ghostPts);
  ctx.fillStyle = gHSL(moving.hue, Math.min(100, pal.sat + 6), Math.min(92, pal.top + 9), 0.1 + 0.24 * align);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255," + (0.18 + 0.4 * align) + ")";
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.restore();
}

function drawFloor() {
  if (cam > blockH * 6) return;
  var fade = Math.max(0, 1 - cam / (blockH * 6));
  var baseHue = sceneHue();
  var R = 3.15;
  var plane = [proj(-R, -R, 0), proj(R, -R, 0), proj(R, R, 0), proj(-R, R, 0)];
  var base = proj(0, 0, 0);

  // place-coloured wash pooling past the mirror, so its edge lands in
  // ground/water tones instead of sitting on top of the scene
  if (PERF) {
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.drawImage(radialSprite(hexRgb(scene.ground2), 0.34),
      base.x - unit * 4.15, base.y - unit * 2.075, unit * 8.3, unit * 4.15);
    ctx.restore();
  } else {
    ctx.save();
    ctx.translate(base.x, base.y);
    ctx.scale(1, 0.5);
    ctx.translate(-base.x, -base.y);
    var wash = ctx.createRadialGradient(base.x, base.y, unit * 0.4, base.x, base.y, unit * 4.15);
    wash.addColorStop(0, hexA(scene.ground2, 0.34 * fade));
    wash.addColorStop(0.62, hexA(scene.ground, 0.2 * fade));
    wash.addColorStop(1, hexA(scene.ground, 0));
    ctx.fillStyle = wash;
    ctx.beginPath();
    ctx.arc(base.x, base.y, unit * 4.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawPlanarReflection(fade, plane);

  // sheer surface tint over the reflection, radial so it thins to
  // nothing at the edges — no rim, no hard square outline
  if (PERF) {
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.drawImage(radialSprite("255,255,255", 0.16),
      base.x - R * unit * 1.04, base.y - R * unit * 0.52, R * unit * 2.08, R * unit * 1.04);
    ctx.restore();
  } else {
    ctx.save();
    ctx.translate(base.x, base.y);
    ctx.scale(1, 0.5);
    ctx.translate(-base.x, -base.y);
    var surf = ctx.createRadialGradient(base.x, base.y, unit * 0.3, base.x, base.y, R * unit * 1.04);
    surf.addColorStop(0, gHSL(baseHue, 85, 82, 0.15 * fade));
    surf.addColorStop(0.55, gHSL(baseHue + 25, 85, 66, 0.09 * fade));
    surf.addColorStop(0.85, gHSL(baseHue + 40, 85, 56, 0.035 * fade));
    surf.addColorStop(1, gHSL(baseHue + 40, 85, 56, 0));
    poly(plane);
    ctx.fillStyle = surf;
    ctx.fill();
    ctx.restore();
  }

  ctx.save();
  poly(plane);
  ctx.clip();
  // place-matched pattern: soft ripples/contours, not a grid — bright
  // on water and seabed, ground-toned on grass/field, neon-kissed in
  // the city
  for (var ring = 1; ring <= 3; ring++) {
    var rrx = unit * (0.95 + ring * 0.72);
    var ra = (0.15 - ring * 0.034) * fade;
    ctx.strokeStyle = (scene.water || scene.seabed)
      ? "rgba(220,250,255," + ra + ")"
      : scene.city
        ? "rgba(150,220,255," + ra * 0.8 + ")"
        : hexA(scene.ground2, ra * 1.5);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(base.x, base.y, rrx, rrx * 0.5, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  // soft sheen across the mirror (flat fill: a fresh gradient every
  // frame bought nothing at this alpha)
  ctx.fillStyle = "rgba(255,255,255," + 0.045 * fade + ")";
  ctx.fillRect(0, plane[0].y, W, plane[2].y - plane[0].y);
  ctx.restore();

  // feathered shore: concentric strokes in the place's ground colours,
  // strongest at the mirror edge and melting both ways, so the
  // reflection dissolves into the terrain instead of ending at a line
  ctx.save();
  ctx.lineJoin = "round";
  for (var s = 1.14; s >= 0.76; s -= PERF ? 0.085 : 0.038) {
    var off = (s - 1) / 0.09;
    var ea = 0.4 * fade * Math.exp(-off * off);
    if (ea < 0.012) continue;
    var pts = [];
    for (var pi = 0; pi < plane.length; pi++) {
      pts.push({ x: base.x + (plane[pi].x - base.x) * s, y: base.y + (plane[pi].y - base.y) * s });
    }
    poly(pts);
    ctx.strokeStyle = hexA(s > 0.94 ? scene.ground : scene.ground2, ea);
    ctx.lineWidth = unit * (PERF ? 0.18 : 0.13);
    ctx.stroke();
  }
  ctx.restore();

  // soft shadow pool under the tower
  if (PERF) {
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.drawImage(radialSprite("10,25,55", 0.2),
      base.x - unit * 2.5, base.y - unit * 1.05, unit * 5, unit * 2.1);
    ctx.restore();
  } else {
    var shadow = ctx.createRadialGradient(base.x, base.y, 6, base.x, base.y, unit * 2.5);
    shadow.addColorStop(0, "rgba(10,25,55," + 0.2 * fade + ")");
    shadow.addColorStop(1, "rgba(10,25,55,0)");
    ctx.save();
    ctx.translate(base.x, base.y);
    ctx.scale(1, 0.42);
    ctx.translate(-base.x, -base.y);
    ctx.fillStyle = shadow;
    ctx.beginPath();
    ctx.arc(base.x, base.y, unit * 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawGuide() {
  if (!moving || state !== "playing") return;
  var top = topBlock();
  var cx = top.x + (moving.axis === "x" ? moving.offset : 0);
  var cz = top.z + (moving.axis === "z" ? moving.offset : 0);
  var level = blocks.length;
  var corners = [
    [cx - moving.w / 2, cz + moving.d / 2],
    [cx + moving.w / 2, cz + moving.d / 2],
    [cx + moving.w / 2, cz - moving.d / 2]
  ];
  ctx.save();
  ctx.setLineDash([3, 6]);
  ctx.strokeStyle = "rgba(255,255,255,0.4)";
  ctx.lineWidth = 1;
  for (var i = 0; i < corners.length; i++) {
    var from = proj(corners[i][0], corners[i][1], level);
    var to = proj(corners[i][0], corners[i][1], level - 0.02);
    to.y = proj(top.x, top.z, level).y + (corners[i][0] + corners[i][1] - top.x - top.z) * unit * 0.25;
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y + blockH * 0.92);
    ctx.stroke();
  }
  ctx.restore();
}

function render(now) {
  frameNow = now;
  spriteBudget = PERF ? 2 : 3; // bake at most a few new sprites per frame, no hitch
  if (!PERF) ctx.clearRect(0, 0, W, H); // perf: opaque sky blit covers the canvas

  // the place: sky, landmark backdrop, fog, ground/water to the horizon
  drawSkyBackdrop(now);

  // glow behind tower top
  var top = topBlock();
  if (top && quality < 3) {
    var glowPt = proj(top.x, top.z, blocks.length);
    var glowHue = Math.round(((moving ? moving.hue : top.hue) % 360) / 15) * 15;
    var glowKey = "tower|" + glowHue + "|" + scenePlace;
    if (!glowSprites[glowKey] && Object.keys(glowSprites).length > 40) glowSprites = {};
    if (!glowSprites[glowKey]) {
      var gc = document.createElement("canvas");
      gc.width = gc.height = 160;
      var gctx = gc.getContext("2d");
      var gg = gctx.createRadialGradient(80, 80, 4, 80, 80, 80);
      gg.addColorStop(0, gHSL(glowHue, Math.min(100, pal.sat + 5), Math.min(84, pal.side + 16), 0.34));
      gg.addColorStop(1, gHSL(glowHue, Math.min(100, pal.sat + 5), Math.min(84, pal.side + 16), 0));
      gctx.fillStyle = gg;
      gctx.fillRect(0, 0, 160, 160);
      glowSprites[glowKey] = gc;
    }
    var glowSize = unit * (PERF ? 4.4 : 6.2);
    ctx.drawImage(glowSprites[glowKey], Math.round(glowPt.x - glowSize / 2), Math.round(glowPt.y - glowSize / 2), glowSize, glowSize);
  }

  drawTerrain(now);
  drawFloor();
  drawEnvironment(now);

  for (var lvl = 0; lvl < blocks.length; lvl++) {
    var blk = blocks[lvl];
    var screenY = proj(blk.x, blk.z, lvl).y;
    if (screenY > H + blockH * 2.5) continue;
    if (screenY < -blockH * 4) continue;
    drawBox(blk.x, blk.z, blk.w, blk.d, lvl, blk.hue, {
      flash: blk.flash, seed: blk.seed,
      dy: blk.settle ? blk.settle * 2.2 : 0,
      detail: lvl >= blocks.length - (quality >= 3 ? 1 : quality >= 2 ? 2 : 6)
    });
  }

  // perfect rings
  for (var r = 0; r < rings.length; r++) {
    var ring = rings[r];
    var grow = 1 + ring.t * 0.85;
    var rw = ring.w * grow, rd = ring.d * grow;
    var ra = proj(ring.x - rw / 2, ring.z - rd / 2, ring.level);
    var rb = proj(ring.x + rw / 2, ring.z - rd / 2, ring.level);
    var rc = proj(ring.x + rw / 2, ring.z + rd / 2, ring.level);
    var rdPt = proj(ring.x - rw / 2, ring.z + rd / 2, ring.level);
    poly([ra, rb, rc, rdPt]);
    ctx.strokeStyle = gHSL(ring.hue, 100, 82, Math.max(0, 0.85 * (1 - ring.t)));
    ctx.lineWidth = 2.2 * (1 - ring.t) + 0.4;
    ctx.stroke();
  }

  drawTopReflection();
  drawGuide();

  if (moving && (state === "playing" || state === "ready")) {
    var mcx = top.x + (moving.axis === "x" ? moving.offset : 0);
    var mcz = top.z + (moving.axis === "z" ? moving.offset : 0);
    var spawnEase = 1 - Math.pow(1 - Math.min(1, moving.spawn || 0), 3);
    drawBox(mcx, mcz, moving.w, moving.d, blocks.length + (1 - spawnEase) * 0.5, moving.hue, {
      flash: 0.12 + (1 - spawnEase) * 0.35, seed: moving.seed, detail: true,
      alpha: 0.35 + spawnEase * 0.65
    });
  }

  for (var f = 0; f < fragments.length; f++) {
    var fr = fragments[f];
    drawBox(fr.x, fr.z, fr.w, fr.d, fr.level, fr.hue, { dy: fr.dy, rot: fr.rot, alpha: fr.alpha, seed: fr.seed, detail: !PERF });
  }

  // shards
  for (var s = 0; s < shards.length; s++) {
    var sh = shards[s];
    var a = Math.max(0, 1 - sh.life / sh.ttl);
    ctx.save();
    ctx.translate(sh.x, sh.y);
    ctx.rotate(sh.rot);
    ctx.beginPath();
    ctx.ellipse(0, 0, sh.size * 0.55, sh.size * 0.34, 0, 0, Math.PI * 2);
    ctx.fillStyle = gHSL(sh.hue, 92, 76, a * 0.9);
    ctx.fill();
    if (!PERF) {
      ctx.beginPath();
      ctx.ellipse(-sh.size * 0.16, -sh.size * 0.12, sh.size * 0.18, sh.size * 0.1, 0, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255,255,255," + a * 0.75 + ")";
      ctx.fill();
    }
    ctx.restore();
  }

  // nearest depth layer + the place's ambient life, over the tower
  drawForeground(now);
  drawParticles(now);
}
