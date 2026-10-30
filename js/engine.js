/* Verb Valley - engine.js: game loop, physics, entities and rendering (VV.Game). */
(function () {
  'use strict';
  var VV = window.VV;
  var C = VV.C;
  var T = C.TILE;

  var STEP_MS = 1000 / C.FPS;
  var MAX_DT = 100;              // ms; a long stall never becomes a burst of steps
  var COYOTE_FRAMES = 6;
  var SAFE_SPOT_FRAMES = 30;
  var KNOCK_FRAMES = 14;
  var HURT_POSE_FRAMES = 20;
  var BUMP_FRAMES = 12;
  var REFILL_FRAMES = 120;       // boss "?" blocks refill ~2 s after an answer
  var SQUASH_FRAMES = 20;
  var STOMP_DEPTH = 8;           // max overlap (px) of player feet into a slime to count as a stomp
  var SLIME_SPEED = 0.5;
  var BOSS_HP = 4;
  var BOSS_SPEED = 0.5;
  var BOSS_FLASH = 36;
  var BOSS_DYING = 45;
  var MAX_PARTICLES = 64;

  /* tile kinds in the collision grid (every non-zero kind is solid) */
  var K_EMPTY = 0, K_TOP = 1, K_FILL = 2, K_BRICK = 3, K_BLOCK = 4;
  var TILE_SPRITE = [null, 'ground_top', 'ground_fill', 'brick'];
  var COIN_SPRITE = ['coin_0', 'coin_1', 'coin_2', 'coin_3'];
  var RUN_SPRITE = ['tobi_run0', 'tobi_run1'];
  var SLIME_SPRITE = ['slime_0', 'slime_1'];
  var OPT_NONE = {};
  var OPT_FLIP = { flip: true };
  var OPT_FACE = { flip: false };

  var LAYER = {
    star: { sprite: 'star', w: 8, f: 0.08, gap: 40, y: 8, spread: 70, ground: false },
    cloud: { sprite: 'cloud', w: 32, f: 0.2, gap: 110, y: 10, spread: 40, ground: false },
    hill: { sprite: 'hill', w: 48, f: 0.35, gap: 120, y: -26, spread: 0, ground: true },
    bush: { sprite: 'bush', w: 32, f: 0.6, gap: 90, y: -12, spread: 0, ground: true }
  };
  var SCENERY = {
    meadow: [LAYER.cloud, LAYER.hill, LAYER.bush],
    sunset: [LAYER.cloud, LAYER.hill, LAYER.bush],
    cave: [LAYER.star, LAYER.hill],
    night: [LAYER.star, LAYER.cloud, LAYER.hill],
    castle: [LAYER.star, LAYER.hill, LAYER.bush]
  };

  var ctx;
  var g = null;                  // state of the current run (null before the first level)
  var rafId = 0, last = -1, acc = 0;
  var runToken = 0;              // bumped on every start/quit; late question results compare against it
  var lastLevelId = null;
  var camX = 0;
  var showBoxes = false;
  var ready = false;

  /* ---------- small helpers ---------- */

  function sfx(name) { VV.Audio.sfx(name); }

  function live() { return g.active && !g.asking; }

  function overlaps(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  function noise(n) { return ((((n * 2654435761) >>> 0) % 1000) / 1000); }

  function body(x, y, w, h) {
    return { x: x, y: y, w: w, h: h, vx: 0, vy: 0, onGround: false, hitWall: false, ceilC: -1, ceilR: 0 };
  }

  function hud() {
    var b = g.boss;
    VV.UI.updateHUD({
      levelId: g.level.id, levelName: g.level.name,
      hearts: g.hearts, maxHearts: C.MAX_HEARTS, coins: g.coinCount, score: g.score,
      bossName: b ? b.name : null, bossHp: b ? b.hp : null, bossMax: b ? BOSS_HP : null
    });
  }

  /* ---------- particles (fixed pool, no allocation while playing) ---------- */

  var pool = (function () {
    var list = [];
    for (var i = 0; i < MAX_PARTICLES; i++) list.push({ x: 0, y: 0, vx: 0, vy: 0, life: 0, size: 2, color: '#fff' });
    return list;
  })();
  var poolNext = 0;

  function resetParticles() {
    for (var i = 0; i < pool.length; i++) pool[i].life = 0;
  }

  function burst(x, y, n, color, speed) {
    for (var i = 0; i < n; i++) {
      var q = pool[poolNext];
      poolNext = (poolNext + 1) % MAX_PARTICLES;
      var a = Math.random() * Math.PI * 2;
      var v = speed * (0.4 + Math.random() * 0.6);
      q.x = x; q.y = y;
      q.vx = Math.cos(a) * v; q.vy = Math.sin(a) * v - 1;
      q.life = 20 + ((Math.random() * 15) | 0);
      q.size = Math.random() < 0.5 ? 2 : 3;
      q.color = color;
    }
  }

  function updateParticles() {
    for (var i = 0; i < pool.length; i++) {
      var q = pool[i];
      if (q.life <= 0) continue;
      q.life--;
      q.x += q.vx; q.y += q.vy; q.vy += 0.15;
    }
  }

  /* ---------- tile collision ---------- */

  function solidAt(c, r) {
    if (c < 0 || c >= g.cols) return true;       // level edges are walls
    if (r < 0 || r >= g.rows) return false;      // open above, pits below
    return g.kind[r * g.cols + c] !== K_EMPTY;
  }

  function solidInCol(c, r0, r1) {
    for (var r = r0; r <= r1; r++) if (solidAt(c, r)) return true;
    return false;
  }

  function nearestSolidCol(r, c0, c1, b) {
    var cx = b.x + b.w / 2, best = -1, bestD = 1e9;
    for (var c = c0; c <= c1; c++) {
      if (!solidAt(c, r)) continue;
      var d = Math.abs(cx - (c * T + T / 2));
      if (d < bestD) { bestD = d; best = c; }
    }
    return best;
  }

  /* Axis-separated AABB movement. Per-frame speeds (<= MAX_FALL 6 px) are far below TILE, so no tunnelling. */
  function moveX(b) {
    b.hitWall = false;
    b.x += b.vx;
    if (b.vx === 0) return;
    var r0 = Math.floor(b.y / T), r1 = Math.ceil((b.y + b.h) / T) - 1;
    var c = b.vx > 0 ? Math.ceil((b.x + b.w) / T) - 1 : Math.floor(b.x / T);
    if (!solidInCol(c, r0, r1)) return;
    b.x = b.vx > 0 ? c * T - b.w : (c + 1) * T;
    b.vx = 0;
    b.hitWall = true;
  }

  function moveY(b) {
    var down = b.vy > 0, up = b.vy < 0;
    b.y += b.vy;
    b.onGround = false;
    b.ceilC = -1;
    if (!down && !up) return;
    var c0 = Math.floor(b.x / T), c1 = Math.ceil((b.x + b.w) / T) - 1;
    var r = down ? Math.ceil((b.y + b.h) / T) - 1 : Math.floor(b.y / T);
    var hit = false;
    for (var c = c0; c <= c1 && !hit; c++) hit = solidAt(c, r);
    if (!hit) return;
    if (down) {
      b.y = r * T - b.h;
      b.onGround = true;
    } else {
      b.y = (r + 1) * T;
      b.ceilC = nearestSolidCol(r, c0, c1, b);
      b.ceilR = r;
    }
    b.vy = 0;
  }

  function applyGravity(b) { b.vy = Math.min(b.vy + C.GRAVITY, C.MAX_FALL); }

  function settle(b) {
    for (var i = 0; i < 400 && !b.onGround; i++) { applyGravity(b); moveY(b); }
    b.vy = 0;
  }

  /* ---------- level parsing ---------- */

  function makeSlime(c, r) {
    var s = body(c * T + 2, (r + 1) * T - 10, 12, 10);
    s.dir = -1; s.alive = true; s.squash = 0;
    return s;
  }

  function makeBoss(level, c, r, cols) {
    var b = body(c * T - 6, (r + 1) * T - 28, 28, 28);
    var n = 'boss_' + level.world;
    b.name = level.name; b.hp = BOSS_HP; b.alive = true; b.dying = 0; b.flash = 0; b.dir = -1;
    b.minX = cols * T / 2; b.maxX = cols * T - T - b.w;
    b.sprites = [n + '_0', n + '_1', n + '_hurt'];
    return b;
  }

  function scanTile(s, map, ch, c, r) {
    var i = r * s.cols + c;
    switch (ch) {
      case '#':
        var above = r > 0 ? map[r - 1].charAt(c) : '';
        s.kind[i] = above === '#' || above === 'B' ? K_FILL : K_TOP;
        break;
      case 'B': s.kind[i] = K_BRICK; break;
      case '?':
        s.kind[i] = K_BLOCK;
        s.blocks.push({ c: c, r: r, ready: true, bump: 0, refill: 0, q: null });
        break;
      case 'C': s.coins.push({ x: c * T + 3, y: r * T + 2, w: 10, h: 12, c: c, r: r, taken: false }); break;
      case 'S': s.slimes.push(makeSlime(c, r)); break;
      case 'P': s.p = body(c * T + 2, r * T + 2, C.PLAYER_W, C.PLAYER_H); break;
      case 'F': s.flag = { x: c * T + 4, y: (r + 1) * T - 48, w: 8, h: 48, c: c, r: r, visible: true }; break;
      case 'X': s.boss = makeBoss(s.level, c, r, s.cols); break;
    }
  }

  function buildState(level) {
    var map = level.map;
    var s = {
      level: level, rows: map.length, cols: map[0].length, kind: null, tileOpts: { theme: level.theme },
      blocks: [], coins: [], slimes: [], boss: null, flag: null, p: null, queue: null,
      start: null, safe: null, safePrev: null, safeAge: 0, horizon: 9 * T, sky: null, scenery: SCENERY[level.theme] || SCENERY.meadow,
      cam: 0, tick: 0, hearts: C.MAX_HEARTS, score: 0, coinCount: 0, asked: 0, correct: 0,
      active: true, paused: false, asking: false, done: false
    };
    s.kind = new Uint8Array(s.cols * s.rows);
    g = s;
    for (var r = 0; r < s.rows; r++) {
      for (var c = 0; c < s.cols; c++) scanTile(s, map, map[r].charAt(c), c, r);
    }
    settleBodies(s);
    assignQuestions(s);
    return s;
  }

  function settleBodies(s) {
    settle(s.p);
    s.p.facing = 1; s.p.coyote = 0; s.p.jumping = false; s.p.knock = 0; s.p.invuln = 0; s.p.hurtPose = 0; s.p.runT = 0;
    s.start = { x: s.p.x, y: s.p.y };
    s.horizon = s.p.y + s.p.h;
    for (var i = 0; i < s.slimes.length; i++) settle(s.slimes[i]);
    if (s.boss) {
      settle(s.boss);
      s.boss.x = Math.min(s.boss.maxX, Math.max(s.boss.minX, s.boss.x));
      s.flag.visible = false;
    }
  }

  function assignQuestions(s) {
    var qs = VV.questionsFor(s.level);
    s.blocks.sort(function (a, b) { return a.c - b.c || a.r - b.r; });
    if (s.boss) s.queue = qs.slice();
    else for (var i = 0; i < s.blocks.length; i++) s.blocks[i].q = qs[i] || null;
  }

  function makeSky(theme) {
    var th = VV.Sprites.THEMES[theme];
    var grad = ctx.createLinearGradient(0, 0, 0, C.H);
    grad.addColorStop(0, th.skyTop);
    grad.addColorStop(1, th.skyBottom);
    return grad;
  }

  /* ---------- run flow ---------- */

  function finishRun() {
    g.done = true;
    g.active = false;
    stopLoop();
    VV.Input.captureKeys = false;
    VV.Input.clear();
    VV.Audio.music(null);
  }

  function gameOver() {
    if (g.done) return;
    finishRun();
    sfx('gameover');
    VV.UI.onGameOver({ levelId: g.level.id });
  }

  function starsFor() {
    if (g.asked === 0) return 1;
    var ratio = g.correct / g.asked;
    return ratio === 1 ? 3 : ratio >= 0.75 ? 2 : 1;
  }

  function complete(stars) {
    if (g.done) return;
    finishRun();
    sfx('win');
    VV.UI.onLevelComplete({
      levelId: g.level.id, correct: g.correct, asked: g.asked,
      score: g.score, coins: g.coinCount, stars: stars
    });
  }

  /* Returns true while the player still has hearts. */
  function loseHeart() {
    g.hearts--;
    hud();
    if (g.hearts > 0) return true;
    gameOver();
    return false;
  }

  /* Remember firm ground (solid under both sides) every ~0.5 s; a pit fall respawns on the older spot. */
  function recordSafeSpot(p) {
    if (!p.onGround || ++g.safeAge < SAFE_SPOT_FRAMES) return;
    var row = Math.floor((p.y + p.h) / T);
    var l = Math.floor((p.x - T / 2) / T), r = Math.floor((p.x + p.w + T / 2) / T);
    if (!solidAt(l, row) || !solidAt(r, row)) return;
    g.safeAge = 0;
    g.safePrev = g.safe;
    g.safe = { x: p.x, y: p.y };
  }

  function respawn() {
    var p = g.p, at = g.safePrev || g.safe || g.start;
    p.x = at.x; p.y = at.y; p.vx = 0; p.vy = 0;
    p.knock = 0; p.coyote = 0; p.jumping = false;
    p.invuln = C.INVULN_FRAMES;
  }

  function hurtPlayer(srcX) {
    var p = g.p;
    if (p.invuln > 0) return;
    p.invuln = C.INVULN_FRAMES;
    p.hurtPose = HURT_POSE_FRAMES;
    p.knock = KNOCK_FRAMES;
    p.vx = (p.x + p.w / 2 < srcX ? -1 : 1) * 1.8;
    p.vy = -2.5;
    p.jumping = false;
    if (loseHeart()) sfx('hurt');
  }

  /* ---------- questions ---------- */

  function openQuestion(block, q) {
    var token = runToken;
    g.asking = true;
    g.asked++;
    function settleAnswer(res) {
      if (token !== runToken) return;            // level restarted or abandoned meanwhile
      g.asking = false;
      onAnswer(block, q, res);
    }
    VV.UI.askQuestion(q, { seconds: C.QUESTION_SECONDS }).then(settleAnswer, settleAnswer);
  }

  function onAnswer(block, q, res) {
    if (res && res.correct) rewardAnswer(block, res);
    else {
      if (g.boss) g.queue.push(q);
      loseHeart();
    }
    if (g.boss && g.active) block.refill = REFILL_FRAMES;
  }

  function rewardAnswer(block, res) {
    g.correct++;
    g.score += C.CORRECT_POINTS + C.TIME_BONUS_PER_SEC * Math.floor(res.timeLeft || 0);
    burst(block.c * T + T / 2, block.r * T, 10, '#ffcd75', 2.5);
    if (g.boss) damageBoss();
    hud();
  }

  function damageBoss() {
    var b = g.boss;
    b.hp--;
    b.flash = BOSS_FLASH;
    if (b.hp > 0) { sfx('boss_hit'); return; }
    sfx('boss_defeat');
    b.dying = BOSS_DYING;
    for (var i = 0; i < g.blocks.length; i++) g.blocks[i].ready = false;
  }

  function blockAt(c, r) {
    for (var i = 0; i < g.blocks.length; i++) {
      if (g.blocks[i].c === c && g.blocks[i].r === r) return g.blocks[i];
    }
    return null;
  }

  function hitBlock(c, r) {
    var block = blockAt(c, r);
    if (!block || !block.ready || g.asking) return;
    block.ready = false;
    block.bump = BUMP_FRAMES;
    sfx('block');
    var q = g.boss ? g.queue.shift() : block.q;
    if (q) openQuestion(block, q);
  }

  /* ---------- update ---------- */

  function startJump(p) {
    p.vy = C.JUMP_V;
    p.jumping = true;
    p.coyote = 0;
    sfx('jump');
  }

  function updatePlayer() {
    var p = g.p, dir = 0;
    if (p.invuln > 0) p.invuln--;
    if (p.hurtPose > 0) p.hurtPose--;
    if (p.knock > 0) p.knock--;
    else {
      dir = (VV.Input.right() ? 1 : 0) - (VV.Input.left() ? 1 : 0);
      p.vx = dir * C.MOVE_SPEED;
      if (dir) p.facing = dir;
    }
    p.coyote = p.onGround ? COYOTE_FRAMES : Math.max(0, p.coyote - 1);
    if (p.coyote > 0 && VV.Input.jumpPressed()) startJump(p);
    if (p.jumping && p.vy < 0 && !VV.Input.jumpHeld()) { p.vy *= C.JUMP_CUT; p.jumping = false; }
    applyGravity(p);
    var impact = p.vy, wasAir = !p.onGround;
    moveX(p);
    moveY(p);
    if (p.onGround) p.jumping = false;
    if (wasAir && p.onGround && impact > 3) burst(p.x + p.w / 2, p.y + p.h, 3, '#9aa0b8', 1.2);
    p.runT = p.onGround && p.vx !== 0 ? p.runT + 1 : 0;
    recordSafeSpot(p);
    if (p.ceilC >= 0) { p.jumping = false; hitBlock(p.ceilC, p.ceilR); }
    if (p.y > g.rows * T) {
      respawn();
      if (loseHeart()) sfx('hurt');
    }
  }

  function updateSlime(s) {
    if (s.squash > 0) {
      if (--s.squash === 0) s.alive = false;
      return;
    }
    s.vx = s.dir * SLIME_SPEED;
    applyGravity(s);
    moveX(s);
    if (s.hitWall) s.dir = -s.dir;
    moveY(s);
    var footX = s.x + s.w / 2 + s.dir * (s.w / 2 + 1);
    if (s.onGround && !solidAt(Math.floor(footX / T), Math.floor((s.y + s.h + 1) / T))) s.dir = -s.dir;
    if (s.y > g.rows * T) s.alive = false;
  }

  function updateSlimes() {
    for (var i = 0; i < g.slimes.length; i++) {
      var s = g.slimes[i];
      // only simulate slimes near the screen, so they don't wander off before being seen
      if (s.alive && s.x + s.w > g.cam - 64 && s.x < g.cam + C.W + 64) updateSlime(s);
    }
  }

  function updateBoss() {
    var b = g.boss;
    if (!b || !b.alive) return;
    if (b.flash > 0) b.flash--;
    if (b.dying > 0) { updateBossDeath(b); return; }
    b.vx = b.dir * (BOSS_SPEED + 0.15 * (BOSS_HP - b.hp));
    applyGravity(b);
    moveX(b);
    if (b.hitWall) b.dir = -b.dir;
    moveY(b);
    if (b.x < b.minX) { b.x = b.minX; b.dir = 1; }
    else if (b.x > b.maxX) { b.x = b.maxX; b.dir = -1; }
  }

  function updateBossDeath(b) {
    var cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    if (b.dying % 8 === 0) burst(cx, cy, 6, b.dying % 16 === 0 ? '#ffcd75' : '#f4f4f4', 3);
    if (--b.dying > 0) return;
    b.alive = false;
    burst(cx, cy, 20, '#b13e53', 3.5);
    burst(cx, cy, 20, '#ffcd75', 2.5);
    g.flag.visible = true;
    hud();
  }

  function updateBlocks() {
    for (var i = 0; i < g.blocks.length; i++) {
      var b = g.blocks[i];
      if (b.bump > 0) b.bump--;
      if (b.refill > 0 && --b.refill === 0 && g.boss.hp > 0) b.ready = true;
    }
  }

  function stomp(s) {
    var p = g.p;
    s.squash = SQUASH_FRAMES;
    p.vy = C.STOMP_BOUNCE;
    p.jumping = false;
    g.score += C.STOMP_POINTS;
    burst(s.x + s.w / 2, s.y + s.h, 4, '#9aa0b8', 1.5);
    sfx('stomp');
    hud();
  }

  function checkSlimes() {
    var p = g.p, falling = p.vy > 0;   // sampled once: a stomp bounce must not turn the next slime into a hit
    for (var i = 0; i < g.slimes.length; i++) {
      var s = g.slimes[i];
      if (!s.alive || s.squash > 0 || !overlaps(p, s)) continue;
      if (falling && p.y + p.h - s.y <= STOMP_DEPTH) stomp(s);
      else hurtPlayer(s.x + s.w / 2);
      if (!live()) return;
    }
  }

  function checkBoss() {
    var b = g.boss;
    if (b && b.alive && b.dying === 0 && overlaps(g.p, b)) hurtPlayer(b.x + b.w / 2);
  }

  function checkCoins() {
    var p = g.p;
    for (var i = 0; i < g.coins.length; i++) {
      var k = g.coins[i];
      if (k.taken || !overlaps(p, k)) continue;
      k.taken = true;
      g.coinCount++;
      g.score += C.COIN_POINTS;
      burst(k.x + k.w / 2, k.y + k.h / 2, 4, '#ffcd75', 1.5);
      sfx('coin');
      hud();
    }
  }

  function checkFlag() {
    var f = g.flag;
    if (f && f.visible && overlaps(g.p, f)) complete(starsFor());
  }

  var PHASES = [updateBlocks, updateParticles, updatePlayer, updateSlimes, updateBoss,
    checkSlimes, checkBoss, checkCoins, checkFlag];

  function step() {
    g.tick++;
    for (var i = 0; i < PHASES.length; i++) {
      PHASES[i]();
      if (!live()) return;       // a block hit, game over or the flag ends this step
    }
  }

  function followCamera() {
    var target = g.p.x + g.p.w / 2 - C.W / 2;
    g.cam = Math.min(Math.max(0, g.cols * T - C.W), Math.max(0, target));
    camX = Math.round(g.cam);
  }

  /* ---------- rendering ---------- */

  function spr(name, x, y, opts) {
    VV.Sprites.draw(ctx, name, Math.round(x) - camX, Math.round(y), opts);
  }

  function inView(x, w) { return x + w > camX && x < camX + C.W; }

  function drawLayer(L, salt) {
    var off = camX * L.f;
    var y = L.ground ? g.horizon + L.y : L.y;
    for (var i = Math.floor((off - L.w - L.gap / 2) / L.gap); ; i++) {
      var x = i * L.gap + noise(i + salt) * L.gap / 2 - off;
      if (x >= C.W) return;
      var yy = y + (L.spread ? noise(i + salt + 977) * L.spread : 0);
      VV.Sprites.draw(ctx, L.sprite, Math.round(x), Math.round(yy), OPT_NONE);
    }
  }

  function drawScenery() {
    for (var i = 0; i < g.scenery.length; i++) drawLayer(g.scenery[i], i * 61);
  }

  function drawTiles() {
    var c0 = Math.floor(camX / T), c1 = Math.min(g.cols - 1, Math.floor((camX + C.W - 1) / T));
    for (var r = 0; r < g.rows; r++) {
      for (var c = c0; c <= c1; c++) {
        var k = g.kind[r * g.cols + c];
        if (k !== K_EMPTY && k !== K_BLOCK) VV.Sprites.draw(ctx, TILE_SPRITE[k], c * T - camX, r * T, g.tileOpts);
      }
    }
  }

  function drawBlocks() {
    for (var i = 0; i < g.blocks.length; i++) {
      var b = g.blocks[i];
      if (!inView(b.c * T, T)) continue;
      var lift = b.bump > 0 ? 6 - Math.abs(b.bump - 6) : 0;
      spr(b.ready ? 'qblock' : 'qblock_empty', b.c * T, b.r * T - lift, OPT_NONE);
    }
  }

  function drawFlag() {
    var f = g.flag;
    if (f && f.visible && inView(f.c * T, T)) spr('flag', f.c * T, f.y, OPT_NONE);
  }

  function drawCoins() {
    var frame = g.tick >> 3;
    for (var i = 0; i < g.coins.length; i++) {
      var k = g.coins[i];
      if (!k.taken && inView(k.c * T, T)) spr(COIN_SPRITE[(frame + k.c) & 3], k.c * T, k.r * T, OPT_NONE);
    }
  }

  function drawSlimes() {
    var frame = (g.tick >> 4) & 1;
    for (var i = 0; i < g.slimes.length; i++) {
      var s = g.slimes[i];
      if (!s.alive || !inView(s.x, s.w)) continue;
      spr(s.squash > 0 ? 'slime_flat' : SLIME_SPRITE[frame], s.x - 2, s.y - 6, OPT_NONE);
    }
  }

  function drawBoss() {
    var b = g.boss;
    if (!b || !b.alive) return;
    var name = b.sprites[(g.tick >> 4) & 1];
    if (b.dying > 0) {
      if ((b.dying >> 1) & 1) return;
      name = b.sprites[2];
    } else if (b.flash > 0 && ((b.flash >> 2) & 1)) {
      name = b.sprites[2];
    }
    spr(name, b.x - 2, b.y - 4, OPT_NONE);
  }

  function playerSprite(p) {
    if (p.hurtPose > 0) return 'tobi_hurt';
    if (!p.onGround) return 'tobi_jump';
    return p.vx !== 0 ? RUN_SPRITE[(p.runT >> 3) & 1] : 'tobi_idle';
  }

  function drawPlayer() {
    var p = g.p;
    if (p.invuln > 0 && ((p.invuln >> 2) & 1)) return;     // blink while invulnerable
    OPT_FACE.flip = p.facing < 0;
    spr(playerSprite(p), p.x - 2, p.y - 2, OPT_FACE);
  }

  function drawParticles() {
    for (var i = 0; i < pool.length; i++) {
      var q = pool[i];
      if (q.life <= 0) continue;
      ctx.fillStyle = q.color;
      ctx.fillRect(Math.round(q.x) - camX, Math.round(q.y), q.size, q.size);
    }
  }

  function strokeBody(b) { ctx.strokeRect(Math.round(b.x) - camX + 0.5, Math.round(b.y) + 0.5, b.w - 1, b.h - 1); }

  function drawBoxes() {
    var i;
    ctx.strokeStyle = '#ff00ff';
    strokeBody(g.p);
    for (i = 0; i < g.slimes.length; i++) if (g.slimes[i].alive) strokeBody(g.slimes[i]);
    if (g.boss && g.boss.alive) strokeBody(g.boss);
    if (g.flag && g.flag.visible) strokeBody(g.flag);
  }

  function render() {
    ctx.fillStyle = g.sky;
    ctx.fillRect(0, 0, C.W, C.H);
    drawScenery();
    drawTiles();
    drawBlocks();
    drawFlag();
    drawCoins();
    drawSlimes();
    drawBoss();
    drawPlayer();
    drawParticles();
    if (showBoxes) drawBoxes();
  }

  /* ---------- loop ---------- */

  function loopWanted() { return g !== null && g.active && !g.paused; }

  function stopLoop() {
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
  }

  function startLoop() {
    stopLoop();
    last = -1;
    acc = 0;
    rafId = requestAnimationFrame(frame);
  }

  function frame(now) {
    rafId = 0;
    if (!loopWanted()) return;
    if (last < 0) last = now;
    var dt = Math.min(Math.max(now - last, 0), MAX_DT);
    last = now;
    if (g.asking) acc = 0;
    else acc += dt;
    while (acc >= STEP_MS && live()) {
      step();
      acc -= STEP_MS;
    }
    followCamera();
    render();
    if (!rafId && loopWanted()) rafId = requestAnimationFrame(frame);
  }

  /* ---------- public API ---------- */

  function startLevel(id) {
    var level = VV.levelById(id);
    if (!level) return;
    stopLoop();
    runToken++;
    lastLevelId = id;
    buildState(level);
    g.sky = makeSky(level.theme);
    ctx.imageSmoothingEnabled = false;
    resetParticles();
    VV.Input.captureKeys = true;
    VV.UI.hideScreen();
    VV.Audio.music(level.kind === 'boss' ? 'boss' : 'overworld');
    hud();
    followCamera();
    startLoop();
  }

  function restartLevel() {
    if (lastLevelId) startLevel(lastLevelId);
  }

  function pause() {
    if (!g || !g.active || g.paused || g.asking) return;
    g.paused = true;
    stopLoop();
    VV.UI.showScreen('pause');
  }

  function resume() {
    if (!g || !g.active || !g.paused) return;
    g.paused = false;
    VV.UI.hideScreen();
    startLoop();
  }

  function togglePause() {
    if (!g || !g.active || g.asking) return;
    if (!g.paused) pause();
    else if (!document.hidden) resume();      // a hidden tab only ever pauses
  }

  function quitToMap() {
    runToken++;
    stopLoop();
    if (g) { g.active = false; g.asking = false; }
    VV.Input.captureKeys = false;
    VV.Input.clear();
    VV.Audio.music(null);
    VV.UI.showScreen('map');
  }

  function isRunning() { return !!(g && g.active); }

  function onDebugKey(e) {
    if (!g || !g.active || g.asking || e.repeat) return;
    if (e.code === 'KeyH') showBoxes = !showBoxes;
    else if (e.code === 'KeyK') complete(3);
  }

  function init(canvas) {
    canvas.width = C.W;
    canvas.height = C.H;
    ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    VV.Input.onPause = togglePause;
    if (!ready && VV.debug) window.addEventListener('keydown', onDebugKey);
    ready = true;
  }

  VV.Game = {
    init: init,
    startLevel: startLevel,
    restartLevel: restartLevel,
    pause: pause,
    resume: resume,
    quitToMap: quitToMap,
    isRunning: isRunning
  };

  if (VV.debug) {   // read-only view for automated playtests (?debug=1 only)
    VV.Game.debugState = function () {
      return g && { p: g.p, slimes: g.slimes, boss: g.boss, hearts: g.hearts, done: g.done, asking: g.asking, active: g.active };
    };
  }
})();
