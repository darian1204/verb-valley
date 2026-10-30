/* Verb Valley - ui.js: screens, HUD, quiz modal, touch controls. DOM only; the game lives in the canvas. */
(function () {
  'use strict';
  var VV = (window.VV = window.VV || {});

  var DESIGN_W = 320, DESIGN_H = 192;
  var OPT_LETTERS = ['A', 'B', 'C', 'D'];
  var KEY_TO_OPT = {
    Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3, Numpad1: 0, Numpad2: 1, Numpad3: 2, Numpad4: 3,
    KeyA: 0, KeyB: 1, KeyC: 2, KeyD: 3
  };
  var WORLD_COLOR = { meadow: '#38b764', sunset: '#ef7d57', cave: '#94b0c2', night: '#b4a0ff', castle: '#b13e53' };
  var ANSWER_GRACE_MS = 350; // ignore answer keys right after a question opens (A/D/1-4 were just movement keys)
  var armed = {};            // Space/Enter presses that began while the current screen or quiz was open
  var ANSWER_LOCK_MS = 300; // ignore Continue right after the answer (stops key-repeat / double taps skipping feedback)
  var TICK_FROM = 10;       // seconds left when the tick sound starts

  var STAR_ROWS = ['....#....', '...###...', '...###...', '#########', '.#######.', '..#####..', '..#####..', '.###.###.', '.##...##.'];
  var LOCK_ROWS = ['..###..', '.#...#.', '.#...#.', '#######', '#######', '###.###', '#######', '#######'];

  var root, stage, hudEl, screenLayer, quizLayer, touchLayer, rotateLayer;
  var hudParts = {};
  var current = null;           // name of the open screen, or null while playing
  var hudOn = false;
  var quiz = null;              // the open question, or null
  var audioUnlocked = false;
  var isTouch = false;
  var rotateDismissed = false;
  var spriteCache = {};
  var iconCache = {};
  var inited = false;

  /* ---------- small helpers ---------- */

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }

  function pad6(n) { return ('000000' + Math.max(0, Math.floor(n) || 0)).slice(-6); }

  function sfx(name) {
    try { if (VV.Audio && VV.Audio.sfx) VV.Audio.sfx(name); } catch (e) { /* audio must never break the UI */ }
  }

  function spriteURL(name, scale) {
    var k = name + '@' + scale;
    if (spriteCache[k]) return spriteCache[k];
    var url = '';
    try { url = (VV.Sprites && VV.Sprites.toDataURL(name, scale)) || ''; } catch (e) { url = ''; }
    if (url) spriteCache[k] = url;
    return url;
  }

  function sprite(name, cls) {
    var img = new Image();
    img.className = 'pix ' + (cls || '');
    img.alt = '';
    img.draggable = false;
    img.src = spriteURL(name, 4);
    return img;
  }

  /* Pixel icon from '#' rows, drawn as crisp SVG rects with a 1px dark outline. */
  function pixelIcon(key, rows, fill, line) {
    if (iconCache[key]) return iconCache[key];
    var w = rows[0].length, h = rows.length, rects = '';
    function on(x, y) { return y >= 0 && y < h && x >= 0 && x < w && rows[y].charAt(x) === '#'; }
    for (var y = -1; y <= h; y++) {
      for (var x = -1; x <= w; x++) {
        var color = null;
        if (on(x, y)) color = fill;
        else if (on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1) ||
                 on(x - 1, y - 1) || on(x + 1, y - 1) || on(x - 1, y + 1) || on(x + 1, y + 1)) color = line;
        if (color) rects += '<rect x="' + (x + 1) + '" y="' + (y + 1) + '" width="1" height="1" fill="' + color + '"/>';
      }
    }
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + (w + 2) + '" height="' + (h + 2) +
      '" viewBox="0 0 ' + (w + 2) + ' ' + (h + 2) + '" shape-rendering="crispEdges">' + rects + '</svg>';
    iconCache[key] = 'data:image/svg+xml,' + encodeURIComponent(svg);
    return iconCache[key];
  }

  function starImg(filled, cls) {
    var img = new Image();
    img.className = 'star ' + (filled ? 'on ' : 'off ') + (cls || '');
    img.alt = '';
    img.draggable = false;
    img.src = filled ? pixelIcon('star-on', STAR_ROWS, '#ffcd75', '#1a1c2c')
                     : pixelIcon('star-off', STAR_ROWS, '#29366f', '#1a1c2c');
    return img;
  }

  function lockImg() {
    var img = new Image();
    img.className = 'lock';
    img.alt = '';
    img.draggable = false;
    img.src = pixelIcon('lock', LOCK_ROWS, '#94b0c2', '#1a1c2c');
    return img;
  }

  /* ---------- audio glue ---------- */

  function unlockAudio() {
    try {
      if (!VV.Audio) return;
      VV.Audio.init();
      if (!audioUnlocked) {
        audioUnlocked = true;
        if (isMenuScreen(current)) VV.Audio.music('menu');
      }
    } catch (e) { /* ignore */ }
  }

  function isMenuScreen(name) {
    return name === 'title' || name === 'map' || name === 'howto' || name === 'victory';
  }

  function isMuted() {
    try { return !!(VV.Audio && VV.Audio.isMuted()); } catch (e) { return false; }
  }

  /* ---------- buttons ---------- */

  function btn(label, cls, onClick) {
    var b = el('button', 'btn ' + (cls || ''), label);
    b.type = 'button';
    b.addEventListener('click', function () {
      unlockAudio();
      sfx('click');
      onClick(b);
    });
    return b;
  }

  function soundBtn() {
    function label() { return 'Sound: ' + (isMuted() ? 'OFF' : 'ON'); }
    var b = btn(label(), 'btn-small', function () {
      try { VV.Audio.setMuted(!isMuted()); } catch (e) { /* ignore */ }
      b.textContent = label();
      b.setAttribute('aria-pressed', String(isMuted()));
    });
    b.setAttribute('aria-pressed', String(isMuted()));
    return b;
  }

  function levelName(id) {
    var l = VV.levelById && VV.levelById(id);
    return l ? l.id + '  ' + l.name : String(id || '');
  }

  function nextLevelId(id) {
    var list = VV.LEVELS || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i + 1] ? list[i + 1].id : null;
    return null;
  }

  /* Game actions behind the buttons. */
  function startLevel(id) {
    hideScreen();
    VV.Game.startLevel(id);
  }

  function toMap() {
    if (VV.Game && VV.Game.quitToMap) VV.Game.quitToMap();
    if (current !== 'map') showScreen('map');
  }

  /* ---------- screens ---------- */

  function panel(cls) { return el('div', 'panel ' + (cls || '')); }

  function buildTitle() {
    var s = el('div', 'screen screen-title');
    s.appendChild(el('div', 'sky-stars'));
    var body = el('div', 'title-body');
    body.appendChild(sprite('logo_tobi', 'title-logo'));
    body.appendChild(el('h1', 'title-name', 'VERB VALLEY'));
    body.appendChild(el('p', 'title-tag', 'Jump, answer, learn English!'));
    var play = btn('Play', 'btn-gold btn-big', function () { showScreen('map'); });
    play.setAttribute('data-focus', '');
    body.appendChild(play);
    var row = el('div', 'btn-row');
    row.appendChild(btn('How to play', 'btn-small', function () { showScreen('howto'); }));
    row.appendChild(soundBtn());
    body.appendChild(row);
    s.appendChild(body);
    s.appendChild(el('div', 'ground'));
    return s;
  }

  function levelButton(level, label) {
    var unlocked = VV.Save.isUnlocked(level.id);
    var stars = VV.Save.stars(level.id);
    var b = el('button', 'lvl' + (level.kind === 'boss' ? ' lvl-boss' : '') + (stars ? ' done' : ''));
    b.type = 'button';
    b.appendChild(el('span', 'lvl-label', label));
    var foot = el('span', 'lvl-foot');
    if (!unlocked) {
      b.disabled = true;
      foot.appendChild(lockImg());
    } else {
      for (var i = 0; i < 3; i++) foot.appendChild(starImg(i < stars));
    }
    b.appendChild(foot);
    b.setAttribute('aria-label', (level.kind === 'boss' ? 'Boss ' + level.name : 'Level ' + level.id) +
      (unlocked ? ', ' + stars + ' of 3 stars' : ', locked'));
    b.addEventListener('click', function () {
      unlockAudio();
      sfx('click');
      startLevel(level.id);
    });
    return b;
  }

  function buildMap() {
    var s = el('div', 'screen screen-map');
    var head = el('div', 'map-head');
    head.appendChild(btn('Back', 'btn-small', function () { showScreen('title'); }));
    head.appendChild(el('h2', 'screen-title-text', 'World map'));
    head.appendChild(el('span', 'map-score', 'Score ' + pad6(VV.Save.get().totalScore)));
    s.appendChild(head);

    var list = el('div', 'map-list');
    var first = null;
    VV.WORLDS.forEach(function (w) {
      var row = el('div', 'world');
      row.style.setProperty('--accent', WORLD_COLOR[w.theme] || '#ffcd75');
      var info = el('div', 'world-info');
      info.appendChild(el('span', 'world-name', w.id + '. ' + w.name));
      var topic = el('span', 'world-topic', w.topic);
      topic.title = w.topic;
      info.appendChild(topic);
      row.appendChild(info);
      var levels = el('div', 'world-levels');
      (VV.LEVELS || []).filter(function (l) { return l.world === w.id; }).forEach(function (l) {
        var b = levelButton(l, l.kind === 'boss' ? 'BOSS' : String(l.slot + 1));
        if (!first && !b.disabled && !VV.Save.stars(l.id)) first = b; // next level to play
        levels.appendChild(b);
      });
      row.appendChild(levels);
      list.appendChild(row);
    });
    if (first) first.setAttribute('data-focus', '');
    s.appendChild(list);
    return s;
  }

  function keycap(text) { return el('kbd', 'key', text); }

  function ctrlRow(label, keys) {
    var r = el('div', 'ctrl');
    r.appendChild(el('span', 'ctrl-label', label));
    var k = el('span', 'ctrl-keys');
    keys.forEach(function (t) { k.appendChild(t === 'or' ? el('span', 'or', 'or') : keycap(t)); });
    r.appendChild(k);
    return r;
  }

  function buildHowto() {
    var s = el('div', 'screen screen-howto');
    var head = el('div', 'map-head');
    head.appendChild(el('h2', 'screen-title-text', 'How to play'));
    s.appendChild(head);

    var talk = el('div', 'owl-talk');
    talk.appendChild(sprite('owl', 'owl-img'));
    var bubble = el('div', 'bubble');
    bubble.appendChild(el('p', 'bubble-name', 'Professor Owl'));
    var ul = el('ul', 'rules');
    [
      'Hit a ? block from below to get a question.',
      'You have ' + VV.C.QUESTION_SECONDS + ' seconds. A wrong answer costs a heart.',
      'Stomp the Typo Slimes. Reach the flag to win!'
    ].forEach(function (t) { ul.appendChild(el('li', null, t)); });
    bubble.appendChild(ul);
    talk.appendChild(bubble);
    s.appendChild(talk);

    var ctrls = el('div', 'ctrls');
    ctrls.appendChild(ctrlRow('Move', ['←', '→', 'or', 'A', 'D']));
    ctrls.appendChild(ctrlRow('Jump', ['Space', 'or', '↑', 'or', 'W']));
    ctrls.appendChild(ctrlRow('Answer', ['1-4', 'or', 'A-D']));
    ctrls.appendChild(ctrlRow('Pause', ['Esc', 'or', 'P']));
    s.appendChild(ctrls);
    s.appendChild(el('p', 'touch-note', 'On a phone, use the on-screen buttons.'));

    var ok = btn('Got it!', 'btn-gold', function () { showScreen('title'); });
    ok.setAttribute('data-focus', '');
    s.appendChild(ok);
    return s;
  }

  function buildPause() {
    var s = el('div', 'screen screen-dim');
    var p = panel('panel-narrow');
    p.appendChild(el('h2', 'panel-title', 'Paused'));
    var resume = btn('Resume', 'btn-gold', function () {
      hideScreen();
      VV.Game.resume();
    });
    resume.setAttribute('data-focus', '');
    p.appendChild(resume);
    p.appendChild(btn('Restart level', '', function () {
      hideScreen();
      VV.Game.restartLevel();
    }));
    p.appendChild(btn('Quit to map', '', toMap));
    p.appendChild(soundBtn());
    s.appendChild(p);
    return s;
  }

  function buildLevelComplete(d) {
    var s = el('div', 'screen screen-dim');
    var p = panel('panel-wide');
    var level = VV.levelById && VV.levelById(d.levelId);
    p.appendChild(el('h2', 'panel-title good', level && level.kind === 'boss' ? 'Boss defeated!' : 'Level clear!'));
    p.appendChild(el('p', 'panel-sub', levelName(d.levelId)));

    var stars = el('div', 'big-stars');
    stars.setAttribute('role', 'img');
    stars.setAttribute('aria-label', d.stars + ' of 3 stars');
    for (var i = 0; i < 3; i++) {
      var st = starImg(i < d.stars, 'pop');
      st.style.animationDelay = (0.15 + i * 0.18) + 's';
      stars.appendChild(st);
    }
    p.appendChild(stars);

    var stats = el('dl', 'stats');
    function stat(k, v, extra) {
      stats.appendChild(el('dt', null, k));
      var dd = el('dd', null, v);
      if (extra) dd.appendChild(el('span', 'tag', extra));
      stats.appendChild(dd);
    }
    stat('Score', String(d.score), d.newBest ? 'New best!' : '');
    stat('Coins', String(d.coins));
    stat('Correct', d.correct + ' / ' + d.asked);
    p.appendChild(stats);

    var next = nextLevelId(d.levelId);
    var main = btn(next ? 'Next level' : 'Finish', 'btn-gold', function () {
      if (next) startLevel(next); else showScreen('victory');
    });
    main.setAttribute('data-focus', '');
    p.appendChild(main);
    var row = el('div', 'btn-row');
    row.appendChild(btn('Replay', 'btn-small', function () { startLevel(d.levelId); }));
    row.appendChild(btn('Map', 'btn-small', toMap));
    p.appendChild(row);
    s.appendChild(p);
    return s;
  }

  function buildGameOver(d) {
    var s = el('div', 'screen screen-dim');
    var p = panel('panel-narrow');
    p.appendChild(el('h2', 'panel-title bad', 'Game over'));
    if (d.levelId) p.appendChild(el('p', 'panel-sub', levelName(d.levelId)));
    var talk = el('div', 'owl-mini');
    talk.appendChild(sprite('owl', 'owl-img'));
    talk.appendChild(el('p', null, 'Read the explanations and try again!'));
    p.appendChild(talk);
    var retry = btn('Retry', 'btn-gold', function () {
      hideScreen();
      VV.Game.restartLevel();
    });
    retry.setAttribute('data-focus', '');
    p.appendChild(retry);
    p.appendChild(btn('Map', '', toMap));
    s.appendChild(p);
    return s;
  }

  function buildVictory() {
    var s = el('div', 'screen screen-victory');
    var colors = ['#ffcd75', '#38b764', '#41a6f6', '#ef7d57', '#f4f4f4', '#b13e53'];
    for (var i = 0; i < 16; i++) {
      var c = el('span', 'confetti');
      c.style.left = (3 + i * 6) + '%';
      c.style.background = colors[i % colors.length];
      c.style.animationDelay = ((i * 0.37) % 2.4) + 's';
      c.style.animationDuration = (2.6 + (i % 4) * 0.5) + 's';
      s.appendChild(c);
    }
    var body = el('div', 'victory-body');
    var heroes = el('div', 'heroes');
    heroes.appendChild(sprite('logo_tobi', 'title-logo'));
    heroes.appendChild(sprite('owl', 'owl-img owl-big'));
    body.appendChild(heroes);
    body.appendChild(el('h2', 'victory-title', 'YOU DID IT!'));
    var total = 0;
    (VV.LEVELS || []).forEach(function (l) { total += VV.Save.stars(l.id); });
    var max = (VV.LEVELS || []).length * 3;
    body.appendChild(el('p', 'victory-score', 'Total score ' + pad6(VV.Save.get().totalScore)));
    var starsLine = el('p', 'victory-stars');
    starsLine.appendChild(starImg(true));
    starsLine.appendChild(document.createTextNode(' ' + total + ' / ' + max));
    body.appendChild(starsLine);
    var bubble = el('div', 'bubble');
    bubble.appendChild(el('p', null, 'Wonderful, Tobi! You beat all five worlds. Your English is getting strong. Keep practising!'));
    body.appendChild(bubble);
    var back = btn('Back to title', 'btn-gold', function () { showScreen('title'); });
    back.setAttribute('data-focus', '');
    body.appendChild(back);
    s.appendChild(body);
    return s;
  }

  var BUILDERS = {
    title: buildTitle, map: buildMap, howto: buildHowto, pause: buildPause,
    levelComplete: buildLevelComplete, gameOver: buildGameOver, victory: buildVictory
  };

  function showScreen(name, data) {
    var build = BUILDERS[name];
    if (!build || !root) return;
    abortQuiz();
    armed = {};
    current = name;
    if (isMenuScreen(name)) hudOn = false;
    clear(screenLayer);
    screenLayer.appendChild(build(data || {}));
    refreshChrome();
    if (audioUnlocked && isMenuScreen(name) && VV.Audio) {
      try { VV.Audio.music('menu'); } catch (e) { /* ignore */ }
    }
    var target = screenLayer.querySelector('[data-focus]') || screenLayer.querySelector('button:not([disabled])');
    if (target) target.focus({ preventScroll: true });
  }

  function hideScreen() {
    if (!root) return;
    abortQuiz();
    current = null;
    clear(screenLayer);
    refreshChrome();
  }

  /* ---------- HUD ---------- */

  function buildHUD() {
    hudEl = el('div', 'hud');
    hudEl.hidden = true;
    var row = el('div', 'hud-row');

    var left = el('div', 'hud-left');
    hudParts.hearts = el('div', 'hud-hearts');
    hudParts.hearts.setAttribute('role', 'img');
    left.appendChild(hudParts.hearts);
    var coins = el('div', 'hud-coins');
    coins.appendChild(sprite('coin_icon', 'hud-ico'));
    hudParts.coins = el('span', 'hud-num', '0');
    coins.appendChild(hudParts.coins);
    left.appendChild(coins);
    row.appendChild(left);

    hudParts.level = el('div', 'hud-level');
    row.appendChild(hudParts.level);

    var right = el('div', 'hud-right');
    hudParts.score = el('span', 'hud-num', pad6(0));
    right.appendChild(hudParts.score);
    var pause = el('button', 'hud-pause');
    pause.type = 'button';
    pause.tabIndex = -1; // never keep focus: Space (jump) must not re-click it
    pause.setAttribute('aria-label', 'Pause');
    pause.appendChild(el('i'));
    pause.appendChild(el('i'));
    pause.addEventListener('mousedown', function (e) { e.preventDefault(); });
    pause.addEventListener('click', function () {
      unlockAudio();
      sfx('click');
      if (VV.Game) VV.Game.pause();
      if (current !== 'pause') showScreen('pause');
      pause.blur();
    });
    right.appendChild(pause);
    row.appendChild(right);
    hudEl.appendChild(row);

    var boss = el('div', 'hud-boss');
    boss.hidden = true;
    hudParts.bossName = el('span', 'hud-boss-name');
    hudParts.bossBar = el('div', 'hud-boss-bar');
    boss.appendChild(hudParts.bossName);
    boss.appendChild(hudParts.bossBar);
    hudParts.boss = boss;
    hudEl.appendChild(boss);
    return hudEl;
  }

  function updateHUD(s) {
    if (!root) return;
    s = s || {};
    hudOn = true;
    var max = s.maxHearts || VV.C.MAX_HEARTS;
    var hearts = Math.max(0, Math.min(max, s.hearts == null ? max : s.hearts));
    var box = hudParts.hearts;
    if (box.childNodes.length !== max) {
      clear(box);
      for (var i = 0; i < max; i++) box.appendChild(sprite('heart_full', 'hud-ico'));
    }
    for (var h = 0; h < max; h++) {
      var url = spriteURL(h < hearts ? 'heart_full' : 'heart_empty', 4);
      if (box.childNodes[h].getAttribute('src') !== url) box.childNodes[h].src = url;
    }
    box.setAttribute('aria-label', 'Hearts: ' + hearts + ' of ' + max);
    hudParts.coins.textContent = String(s.coins || 0);
    hudParts.score.textContent = pad6(s.score);
    var name = s.levelName ? (s.levelId ? s.levelId + ' ' : '') + s.levelName : (s.levelId || '');
    if (hudParts.level.textContent !== name) hudParts.level.textContent = name;

    var hasBoss = s.bossHp != null;
    hudParts.boss.hidden = !hasBoss;
    if (hasBoss) {
      var total = Math.max(1, s.bossMax || s.bossHp);
      hudParts.bossName.textContent = s.bossName || 'Boss';
      if (hudParts.bossBar.childNodes.length !== total) {
        clear(hudParts.bossBar);
        for (var j = 0; j < total; j++) hudParts.bossBar.appendChild(el('i'));
      }
      for (var k = 0; k < total; k++) hudParts.bossBar.childNodes[k].className = k < s.bossHp ? 'full' : '';
      hudParts.bossBar.setAttribute('role', 'img');
      hudParts.bossBar.setAttribute('aria-label', 'Boss health ' + Math.max(0, s.bossHp) + ' of ' + total);
    }
    refreshChrome();
  }

  /* ---------- quiz modal ---------- */

  function shuffledOrder(n) {
    var a = [], i, j, t;
    for (i = 0; i < n; i++) a.push(i);
    for (i = n - 1; i > 0; i--) {
      j = Math.floor(Math.random() * (i + 1));
      t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function fillPrompt(node, text) {
    var parts = String(text).split('___');
    parts.forEach(function (part, i) {
      if (i > 0) node.appendChild(el('span', 'blank', '___'));
      if (part) node.appendChild(document.createTextNode(part));
    });
  }

  function settle(z, result) {
    if (z.done) return;
    z.done = true;
    if (quiz === z) quiz = null;
    clearInterval(z.timer);
    if (z.node.parentNode) z.node.parentNode.removeChild(z.node);
    refreshChrome();
    z.resolve(result);
  }

  function abortQuiz() {
    if (quiz) settle(quiz, { correct: false, timedOut: false, chosen: -1, timeLeft: 0, aborted: true });
  }

  function showFeedback(z, kind) {
    var verdicts = { ok: 'Correct!', bad: 'Not quite', time: "Time's up!" };
    var foot = z.foot;
    clear(foot);
    foot.className = 'quiz-foot answered ' + kind;
    var text = el('div', 'feedback');
    text.appendChild(el('strong', 'verdict', verdicts[kind]));
    text.appendChild(el('span', 'explain', z.q.explain || ''));
    foot.appendChild(text);
    var cont = el('button', 'btn btn-gold quiz-continue', 'Continue');
    cont.type = 'button';
    cont.addEventListener('click', function () { proceed(z); });
    foot.appendChild(cont);
    cont.focus({ preventScroll: true });
  }

  function lockAnswer(z, chosenPos, timedOut) {
    z.answered = true;
    clearInterval(z.timer);
    z.lockUntil = performance.now() + ANSWER_LOCK_MS;
    var orig = chosenPos < 0 ? -1 : z.order[chosenPos];
    var correct = orig === z.q.answer;
    z.node.classList.add('is-answered');
    z.buttons.forEach(function (b, pos) {
      var isRight = z.order[pos] === z.q.answer;
      b.classList.add('locked');
      b.setAttribute('aria-disabled', 'true');
      if (isRight) {
        b.classList.add('is-correct');
        b.firstChild.textContent = '✓';
      } else if (pos === chosenPos) {
        b.classList.add('is-wrong');
        b.firstChild.textContent = '✗';
      } else {
        b.classList.add('dim');
      }
    });
    z.result = { correct: correct, timedOut: !!timedOut, chosen: orig, timeLeft: timedOut ? 0 : Math.max(0, z.remaining / 1000) };
    sfx(correct ? 'correct' : 'wrong');
    showFeedback(z, timedOut ? 'time' : correct ? 'ok' : 'bad');
  }

  function choose(z, pos) {
    if (z.done || z.answered) return;
    lockAnswer(z, pos, false);
  }

  function proceed(z) {
    if (z.done || !z.answered || performance.now() < z.lockUntil) return;
    settle(z, z.result);
  }

  function renderTimer(z) {
    var secs = Math.max(0, Math.ceil(z.remaining / 1000));
    var ratio = Math.max(0, Math.min(1, z.remaining / z.total));
    z.fill.style.width = (ratio * 100).toFixed(1) + '%';
    z.fill.className = 'quiz-fill' + (ratio <= 0.2 ? ' low' : ratio <= 0.5 ? ' mid' : '');
    z.secs.textContent = String(secs);
    z.secs.classList.toggle('low', ratio <= 0.2);
    if (secs !== z.lastSecs) {
      z.lastSecs = secs;
      if (secs > 0 && secs <= TICK_FROM) sfx('tick');
    }
  }

  function tickQuiz(z) {
    var now = performance.now();
    var dt = now - z.last;
    z.last = now;
    if (document.hidden || !rotateLayer.hidden || z.answered || z.done) return; // never punish a background tab
    z.remaining -= Math.min(dt, 500);
    if (z.remaining <= 0) {
      z.remaining = 0;
      renderTimer(z);
      lockAnswer(z, -1, true);
      return;
    }
    renderTimer(z);
  }

  function buildQuiz(z) {
    var q = z.q;
    var node = el('div', 'quiz');
    node.tabIndex = -1;
    node.setAttribute('role', 'dialog');
    node.setAttribute('aria-modal', 'true');
    node.setAttribute('aria-label', 'Question');
    var p = el('div', 'quiz-panel');

    var timer = el('div', 'quiz-timer');
    var bar = el('div', 'quiz-bar');
    z.fill = el('i', 'quiz-fill');
    bar.appendChild(z.fill);
    z.secs = el('span', 'quiz-secs');
    timer.appendChild(bar);
    timer.appendChild(z.secs);
    p.appendChild(timer);

    var prompt = el('p', 'quiz-prompt' + (String(q.prompt).length > 70 ? ' long' : ''));
    fillPrompt(prompt, q.prompt);
    p.appendChild(prompt);

    var grid = el('div', 'quiz-opts');
    z.buttons = z.order.map(function (orig, pos) {
      var b = el('button', 'opt');
      b.type = 'button';
      b.appendChild(el('span', 'opt-key', OPT_LETTERS[pos]));
      b.appendChild(el('span', 'opt-text', String(q.options[orig])));
      b.addEventListener('click', function () { choose(z, pos); });
      grid.appendChild(b);
      return b;
    });
    p.appendChild(grid);

    z.foot = el('div', 'quiz-foot');
    z.foot.setAttribute('aria-live', 'polite');
    z.foot.appendChild(el('p', 'quiz-hint', isTouch ? 'Tap an answer' : 'Press 1-4 or A-D to answer'));
    p.appendChild(z.foot);
    node.appendChild(p);
    return node;
  }

  function askQuestion(q, opts) {
    return new Promise(function (resolve) {
      abortQuiz();
      armed = {};
      if (!root || !q || !q.options || !q.options.length) {
        resolve({ correct: false, timedOut: false, chosen: -1, timeLeft: 0, aborted: true });
        return;
      }
      var seconds = opts && opts.seconds > 0 ? opts.seconds : VV.C.QUESTION_SECONDS;
      var z = {
        q: q, resolve: resolve, done: false, answered: false, result: null, lockUntil: 0,
        order: shuffledOrder(q.options.length), total: seconds * 1000, remaining: seconds * 1000,
        last: performance.now(), lastSecs: -1, timer: 0, readyAt: performance.now() + ANSWER_GRACE_MS
      };
      z.node = buildQuiz(z);
      quiz = z;
      quizLayer.appendChild(z.node);
      renderTimer(z);
      z.lastSecs = Math.ceil(z.remaining / 1000); // no tick sound on the very first frame
      z.timer = setInterval(function () { tickQuiz(z); }, 100);
      refreshChrome();
      z.node.focus({ preventScroll: true });   // not an option: a held Space must not click it
    });
  }

  /* A Space/Enter held down since before a screen or quiz appeared (the jump that hit a block, the
     jump onto the flag) must not click the focused button when it is released or repeats. */
  function onActivationKey(e) {
    var code = e.code;
    if (code !== 'Space' && code !== 'Enter' && code !== 'NumpadEnter') return;
    if (e.type === 'keydown' && !e.repeat) { armed[code] = true; return; }
    if (!armed[code]) e.preventDefault();
    if (e.type === 'keyup') delete armed[code];
  }

  function onQuizKey(e) {
    var z = quiz;
    if (!z || e.ctrlKey || e.metaKey || e.altKey) return;
    var code = e.code;
    if (KEY_TO_OPT.hasOwnProperty(code)) {
      // capture phase: keep core.js from turning A/D into movement
      e.stopImmediatePropagation();
      e.preventDefault();
      if (!e.repeat && performance.now() >= z.readyAt && KEY_TO_OPT[code] < z.buttons.length) choose(z, KEY_TO_OPT[code]);
    } else if (code === 'Enter' || code === 'NumpadEnter' || code === 'Space') {
      e.stopImmediatePropagation();
      if (z.answered) {
        e.preventDefault();
        if (!e.repeat) proceed(z);
      } else if (e.repeat || code === 'Space') {
        e.preventDefault();
      }
    }
  }

  /* ---------- touch controls and rotate hint ---------- */

  /* Each pointer (finger) maps to the button under it; sliding between buttons switches them.
     The first button keeps the pointer captured, so moves are tracked by hit-testing the rects. */
  var touchBtns = {};
  var touchDown = { left: false, right: false, jump: false };
  var pointerBtn = {};

  function buttonAt(x, y) {
    for (var name in touchBtns) {
      var r = touchBtns[name].getBoundingClientRect();
      if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return name;
    }
    return null;
  }

  function syncTouch() {
    var want = { left: false, right: false, jump: false };
    for (var id in pointerBtn) if (pointerBtn[id]) want[pointerBtn[id]] = true;
    for (var name in want) {
      if (want[name] === touchDown[name]) continue;
      touchDown[name] = want[name];
      touchBtns[name].classList.toggle('down', want[name]);
      VV.Input.set(name, want[name]);
    }
  }

  function touchButton(name, label) {
    var b = el('button', 'tbtn tbtn-' + name);
    b.type = 'button';
    b.tabIndex = -1;
    b.setAttribute('aria-label', label);
    touchBtns[name] = b;
    function track(e) {
      pointerBtn[e.pointerId] = buttonAt(e.clientX, e.clientY);
      syncTouch();
    }
    function lift(e) {
      delete pointerBtn[e.pointerId];
      syncTouch();
    }
    b.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      if (b.setPointerCapture) b.setPointerCapture(e.pointerId);
      track(e);
    });
    b.addEventListener('pointermove', function (e) { if (e.pointerId in pointerBtn) track(e); });
    b.addEventListener('pointerup', lift);
    b.addEventListener('pointercancel', lift);
    b.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    return b;
  }

  function releaseTouch() {
    pointerBtn = {};
    syncTouch();
  }

  function buildTouch() {
    touchLayer = el('div', 'touch');
    touchLayer.hidden = true;
    var pad = el('div', 'touch-pad');
    pad.appendChild(touchButton('left', 'Move left'));
    pad.appendChild(touchButton('right', 'Move right'));
    touchLayer.appendChild(pad);
    touchLayer.appendChild(touchButton('jump', 'Jump'));
    return touchLayer;
  }

  function buildRotate() {
    rotateLayer = el('div', 'rotate');
    rotateLayer.hidden = true;
    rotateLayer.setAttribute('role', 'alertdialog');
    rotateLayer.setAttribute('aria-label', 'Rotate your phone');
    var inner = el('div', 'rotate-body');
    inner.appendChild(el('div', 'rotate-phone'));
    inner.appendChild(el('p', 'rotate-title', 'Rotate your phone'));
    inner.appendChild(el('p', 'rotate-sub', 'Verb Valley plays best sideways.'));
    var any = btn('Play anyway', 'btn-small', function () {
      rotateDismissed = true;
      refreshChrome();
    });
    inner.appendChild(any);
    rotateLayer.appendChild(inner);
    return rotateLayer;
  }

  function isPortrait() { return window.innerHeight > window.innerWidth; }

  /* Single place that decides what is visible. */
  function refreshChrome() {
    if (!root) return;
    hudEl.hidden = !hudOn;
    var playing = hudOn && !current && !quiz;
    var showTouch = isTouch && playing;
    if (touchLayer.hidden === showTouch) {
      touchLayer.hidden = !showTouch;
      if (!showTouch) releaseTouch();
    }
    if (!isPortrait()) rotateDismissed = false;
    rotateLayer.hidden = !(isTouch && isPortrait() && !rotateDismissed);
    if (!rotateLayer.hidden && VV.Game && VV.Game.isRunning()) VV.Game.pause();   // no-op while a question is open
    root.classList.toggle('is-touch', isTouch);
    root.classList.toggle('has-quiz', !!quiz);
  }

  /* ---------- layout ---------- */

  /* Fit the 320:192 stage into the window and publish one logical pixel as --u (in CSS px). */
  function layout() {
    var w = Math.max(1, window.innerWidth), h = Math.max(1, window.innerHeight);
    var sw = Math.min(w, Math.floor(h * DESIGN_W / DESIGN_H));
    var sh = Math.floor(sw * DESIGN_H / DESIGN_W);
    stage.style.width = sw + 'px';
    stage.style.height = sh + 'px';
    var u = sw / DESIGN_W;
    var rs = document.documentElement.style;
    rs.setProperty('--u', u.toFixed(4) + 'px');
    rs.setProperty('--b', Math.max(2, Math.min(6, Math.round(u))) + 'px');
    refreshChrome();
  }

  function detectTouch() {
    return 'ontouchstart' in window || (navigator.maxTouchPoints || 0) > 0 ||
      !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  }

  /* ---------- init ---------- */

  function init(rootEl) {
    if (inited) return;
    inited = true;
    root = rootEl || document.getElementById('ui');
    stage = document.getElementById('stage') || root.parentNode;
    root.classList.add('vv-ui');
    clear(root);
    isTouch = detectTouch();

    root.appendChild(buildHUD());
    screenLayer = el('div', 'layer layer-screens');
    root.appendChild(screenLayer);
    quizLayer = el('div', 'layer layer-quiz');
    root.appendChild(quizLayer);
    root.appendChild(buildTouch());
    root.appendChild(buildRotate());

    ['keydown', 'keyup'].forEach(function (type) {
      window.addEventListener(type, onActivationKey, true);
    });
    window.addEventListener('keydown', onQuizKey, true);
    window.addEventListener('resize', layout);
    window.addEventListener('orientationchange', layout);
    window.addEventListener('blur', releaseTouch);
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) releaseTouch();
      else if (quiz) quiz.last = performance.now();
    });
    window.addEventListener('touchstart', function () {
      if (!isTouch) { isTouch = true; refreshChrome(); }
    }, { passive: true });
    root.addEventListener('pointerdown', unlockAudio, true);
    layout();
  }

  VV.UI = {
    init: init,
    showScreen: showScreen,
    hideScreen: hideScreen,
    updateHUD: updateHUD,
    askQuestion: askQuestion,
    onLevelComplete: function (d) {
      d = d || {};
      if (current === 'levelComplete') return; // duplicate call
      var stars = Math.max(1, Math.min(3, d.stars || 1));
      var score = d.score || 0;
      var newBest = score > VV.Save.bestScore(d.levelId);
      VV.Save.completeLevel(d.levelId, { stars: stars, score: score });
      showScreen('levelComplete', {
        levelId: d.levelId, stars: stars, score: score, coins: d.coins || 0,
        correct: d.correct || 0, asked: d.asked || 0, newBest: newBest
      });
    },
    onGameOver: function (d) { showScreen('gameOver', d || {}); }
  };
})();
