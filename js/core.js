/* Verb Valley - core.js
 * Shared namespace, constants, world list, input. Loaded FIRST. Do not edit from other modules. */
(function () {
  'use strict';
  var VV = (window.VV = window.VV || {});

  VV.debug = /[?&]debug=1/.test(location.search);

  /* Physics / sizes. Units: logical pixels and frames (fixed 60 fps step). */
  VV.C = {
    W: 320, H: 192, TILE: 16, FPS: 60,
    GRAVITY: 0.28, JUMP_V: -5.6, JUMP_CUT: 0.5, MOVE_SPEED: 2.0, MAX_FALL: 6,
    PLAYER_W: 12, PLAYER_H: 14,
    STOMP_BOUNCE: -3.5, INVULN_FRAMES: 90,
    MAX_HEARTS: 3, QUESTION_SECONDS: 60,
    COIN_POINTS: 10, CORRECT_POINTS: 100, STOMP_POINTS: 50, TIME_BONUS_PER_SEC: 2
  };

  VV.WORLDS = [
    { id: 1, name: 'To Be Meadow',   topic: 'Verb to be',                    boss: 'Big Be',      theme: 'meadow' },
    { id: 2, name: 'Present Plains', topic: 'Present simple, I / you / he / she / it / we / they', boss: 'Duke Does', theme: 'sunset' },
    { id: 3, name: 'Noun Caves',     topic: 'Articles, plurals, basic vocabulary', boss: 'Sir Plural', theme: 'cave' },
    { id: 4, name: 'Place Peaks',    topic: 'There is / there are, prepositions',  boss: 'Lady Where', theme: 'night' },
    { id: 5, name: 'Past Castle',    topic: 'Past simple, questions',        boss: 'Lord Was',    theme: 'castle' }
  ];

  /* Level ids: '1-1','1-2','1-B', ... '5-B'. Order = VV.LEVELS array order (set in levels.js). */
  VV.questionsFor = function (level) {
    var w = VV.QUESTIONS[level.world];
    return level.kind === 'boss' ? w.boss.questions : w.levels[level.slot];
  };
  VV.levelById = function (id) {
    for (var i = 0; i < VV.LEVELS.length; i++) if (VV.LEVELS[i].id === id) return VV.LEVELS[i];
    return null;
  };

  /* Input: keyboard here; touch buttons call VV.Input.set(name, bool). */
  var kb = { left: false, right: false, jump: false };
  var touch = { left: false, right: false, jump: false };
  var jumpAt = -1e9;
  var JUMP_BUFFER_MS = 120;

  VV.Input = {
    captureKeys: false,          // engine sets true while a level is active (blocks page scroll)
    onPause: null,               // engine assigns
    left: function () { return kb.left || touch.left; },
    right: function () { return kb.right || touch.right; },
    jumpHeld: function () { return kb.jump || touch.jump; },
    jumpPressed: function () {   // true once per press (with 120 ms buffer)
      if (performance.now() - jumpAt < JUMP_BUFFER_MS) { jumpAt = -1e9; return true; }
      return false;
    },
    set: function (name, down) { // for touch controls: 'left' | 'right' | 'jump'
      if (name === 'jump' && down && !touch.jump) jumpAt = performance.now();
      touch[name] = !!down;
    },
    clear: function () {
      kb.left = kb.right = kb.jump = false;
      touch.left = touch.right = touch.jump = false;
      jumpAt = -1e9;
    }
  };

  var KEYMAP = {
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
    Space: 'jump', ArrowUp: 'jump', KeyW: 'jump'
  };

  window.addEventListener('keydown', function (e) {
    var act = KEYMAP[e.code];
    if (act) {
      if (VV.Input.captureKeys && !(e.target && e.target.tagName === 'BUTTON')) e.preventDefault();
      if (act === 'jump' && !kb.jump && !e.repeat) jumpAt = performance.now();
      kb[act] = true;
    } else if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) {
      if (VV.Input.onPause) VV.Input.onPause();
    } else if (e.code === 'KeyM' && !e.repeat && VV.Audio) {
      VV.Audio.setMuted(!VV.Audio.isMuted());
    }
  });
  window.addEventListener('keyup', function (e) {
    var act = KEYMAP[e.code];
    if (act) kb[act] = false;
  });
  window.addEventListener('blur', function () {
    VV.Input.clear();
    if (VV.Game && VV.Game.isRunning()) VV.Game.pause();   // no-op if already paused or asking
  });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      VV.Input.clear();
      if (VV.Input.onPause) VV.Input.onPause();
    }
  });
})();
