/* Verb Valley - audio.js
 * Chiptune SFX and looped music, synthesized with Web Audio (no files).
 * Exposes VV.Audio: init, sfx, music, setMuted, isMuted. Silent no-op without Web Audio. */
(function () {
  'use strict';
  var VV = (window.VV = window.VV || {});

  var MUTE_KEY = 'vv_muted';
  var LOOKAHEAD = 0.12;    // seconds of music scheduled ahead of the audio clock
  var TICK_MS = 25;        // scheduler interval

  var ctx = null;          // AudioContext, created by init()
  var out = null;          // mute gate: gain 0 when muted
  var sfxBus = null;
  var musicBus = null;
  var noiseBuf = null;
  var listening = false;
  var muted = loadMuted();
  var wanted = null;       // music name the game asked for (kept even before init)
  var cur = null;          // playing music track

  function loadMuted() {
    try { return window.localStorage.getItem(MUTE_KEY) === '1'; } catch (e) { return false; }
  }
  function saveMuted() {
    try { window.localStorage.setItem(MUTE_KEY, muted ? '1' : '0'); } catch (e) { /* private mode */ }
  }
  function has(obj, key) { return Object.prototype.hasOwnProperty.call(obj, key); }
  function hz(midi) { return 440 * Math.pow(2, (midi - 69) / 12); }

  /* Click-free amplitude envelope: short attack, short release. */
  function shape(g, t, dur, vol) {
    var end = t + dur;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.004);
    g.gain.setValueAtTime(vol, Math.max(t + 0.005, end - 0.03));
    g.gain.linearRampToValueAtTime(0, end);
  }

  function voice(dest, type, f, t, dur, vol, fEnd) {
    var osc = ctx.createOscillator();
    var g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f, t);
    if (fEnd) osc.frequency.exponentialRampToValueAtTime(fEnd, t + dur);
    shape(g, t, dur, vol);
    osc.connect(g);
    g.connect(dest);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  function noiseBuffer() {
    if (!noiseBuf) {
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      var d = noiseBuf.getChannelData(0);
      for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    return noiseBuf;
  }

  function noise(dest, t, dur, vol, filterType, f, fEnd) {
    var src = ctx.createBufferSource();
    var flt = ctx.createBiquadFilter();
    var g = ctx.createGain();
    src.buffer = noiseBuffer();
    flt.type = filterType;
    flt.frequency.setValueAtTime(f, t);
    if (fEnd) flt.frequency.exponentialRampToValueAtTime(fEnd, t + dur);
    shape(g, t, dur, vol);
    src.connect(flt);
    flt.connect(g);
    g.connect(dest);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.02);
  }

  /* Square-wave run of notes; the last one lasts `tail` seconds. */
  function seq(freqs, t, step, vol, tail) {
    for (var i = 0; i < freqs.length; i++) {
      voice(sfxBus, 'square', freqs[i], t + i * step, i === freqs.length - 1 ? tail : step, vol);
    }
  }

  /* All SFX are under 1.2 s. t = audio clock time to start. */
  var SFX = {
    jump: function (t) { voice(sfxBus, 'square', 280, t, 0.14, 0.35, 880); },
    coin: function (t) {
      voice(sfxBus, 'square', 988, t, 0.07, 0.35);
      voice(sfxBus, 'square', 1319, t + 0.07, 0.18, 0.35);
    },
    block: function (t) {
      voice(sfxBus, 'square', 220, t, 0.1, 0.4, 140);
      noise(sfxBus, t, 0.05, 0.25, 'lowpass', 900);
    },
    correct: function (t) { seq([523, 659, 784, 1047], t, 0.08, 0.35, 0.3); },
    wrong: function (t) {
      voice(sfxBus, 'square', 190, t, 0.45, 0.3, 70);
      voice(sfxBus, 'square', 198, t, 0.45, 0.2, 74);
    },
    stomp: function (t) {
      voice(sfxBus, 'triangle', 300, t, 0.12, 0.6, 90);
      noise(sfxBus, t, 0.07, 0.3, 'lowpass', 1500);
    },
    hurt: function (t) {
      voice(sfxBus, 'square', 520, t, 0.22, 0.3, 160);
      noise(sfxBus, t, 0.06, 0.15, 'highpass', 3000);
    },
    win: function (t) {
      seq([392, 392, 392, 523], t, 0.11, 0.35, 0.5);
      voice(sfxBus, 'triangle', 196, t, 0.33, 0.6);
      voice(sfxBus, 'triangle', 131, t + 0.33, 0.5, 0.6);
    },
    gameover: function (t) {
      seq([392, 349, 330, 262], t, 0.2, 0.3, 0.5);
      voice(sfxBus, 'triangle', 196, t, 1.0, 0.5, 110);
    },
    click: function (t) { voice(sfxBus, 'square', 1000, t, 0.03, 0.25, 700); },
    tick: function (t) { voice(sfxBus, 'triangle', 660, t, 0.04, 0.7); },
    boss_hit: function (t) {
      noise(sfxBus, t, 0.12, 0.5, 'bandpass', 1200);
      voice(sfxBus, 'square', 400, t, 0.2, 0.35, 100);
    },
    boss_defeat: function (t) {
      noise(sfxBus, t, 0.35, 0.6, 'lowpass', 2000, 200);
      seq([523, 659, 784, 1047], t + 0.25, 0.12, 0.35, 0.4);
    }
  };

  /* Music patterns: 16 eighth-note steps per loop. Melody/bass: MIDI note = onset,
   * 0 = rest, -1 = hold the previous note. */
  function prep(arr) {
    var res = [];
    for (var s = 0; s < 16; s++) {
      if (arr[s] > 0) {
        var len = 1;
        while (len < 16 && arr[(s + len) % 16] === -1) len++;
        res.push({ m: arr[s], len: len });
      } else {
        res.push(null);
      }
    }
    return res;
  }
  function pattern(bpm, mel, bass, hat) {
    return { step: 30 / bpm, mel: prep(mel), bass: prep(bass), hat: hat };
  }

  var MUSIC = {
    menu: pattern(90,   // calm, C major
      [72, -1, 76, 79,  81, -1, 79, 76,  74, 0, 72, 74,  76, -1, 72, 0],
      [48, -1, -1, -1,  53, -1, -1, -1,  55, -1, -1, -1,  48, -1, -1, -1],
      null),
    overworld: pattern(120,   // upbeat, C major, hi-hat on offbeats
      [76, 79, 81, 79,  84, -1, 81, 79,  77, 76, 74, 0,  79, -1, 76, 72],
      [36, -1, 48, -1,  43, -1, 55, -1,  45, -1, 57, -1,  41, -1, 53, -1],
      'off'),
    boss: pattern(140,   // tense, A minor, hi-hat on every eighth
      [69, 0, 69, 71,  72, 0, 71, 69,  68, 0, 68, 71,  72, 0, 74, -1],
      [45, -1, 57, -1,  41, -1, 53, -1,  40, -1, 52, -1,  44, -1, 56, -1],
      'all')
  };

  function scheduleStep(tr, t, s) {
    var def = tr.def;
    var dur = def.step;
    var n = def.mel[s];
    var b = def.bass[s];
    if (n) voice(tr.gain, 'square', hz(n.m), t, n.len * dur * 0.9, 0.5);
    if (b) voice(tr.gain, 'triangle', hz(b.m), t, b.len * dur * 0.9, 0.7);
    if (def.hat === 'all' || (def.hat === 'off' && s % 2 === 1)) {
      noise(tr.gain, t, 0.03, 0.2, 'highpass', 6000);
    }
  }

  function tick(tr) {
    var now = ctx.currentTime;
    if (tr.nextTime < now) tr.nextTime = now + 0.02;  // late timer: never schedule in the past
    while (tr.nextTime < now + LOOKAHEAD) {
      scheduleStep(tr, tr.nextTime, tr.step);
      tr.nextTime += tr.def.step;
      tr.step = (tr.step + 1) % 16;
    }
  }

  /* Timer runs only while music plays, audio is not muted and the tab is visible. */
  function syncTimer() {
    if (!ctx || !cur) return;
    var want = !muted && !document.hidden;
    if (want && !cur.timer) {
      var tr = cur;
      tr.nextTime = ctx.currentTime + 0.05;
      tr.timer = setInterval(function () { tick(tr); }, TICK_MS);
      tick(tr);
    } else if (!want && cur.timer) {
      clearInterval(cur.timer);
      cur.timer = null;
    }
  }

  function startTrack(name) {
    var tr = { def: MUSIC[name], gain: ctx.createGain(), step: 0, nextTime: 0, timer: null };
    tr.gain.connect(musicBus);
    return tr;
  }

  /* Fade out, stop scheduling now, free the nodes after the fade. */
  function retire(tr) {
    clearInterval(tr.timer);
    tr.timer = null;
    tr.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.1);
    setTimeout(function () { tr.gain.disconnect(); }, 800);
  }

  function applyMusic() {
    if (!ctx) return;
    if (cur) {
      retire(cur);
      cur = null;
    }
    if (wanted) cur = startTrack(wanted);
    syncTimer();
  }

  function resume() {
    if (ctx.state !== 'suspended' || !ctx.resume) return;
    var p = ctx.resume();
    if (p && p.catch) p.catch(function () {});
  }

  function init() {
    if (ctx) { resume(); return; }
    var Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return;
    try {
      ctx = new Ctor();
      out = ctx.createGain();
      sfxBus = ctx.createGain();
      musicBus = ctx.createGain();
      sfxBus.gain.value = 0.15;
      musicBus.gain.value = 0.08;
      sfxBus.connect(out);
      musicBus.connect(out);
      out.connect(ctx.destination);
      out.gain.value = muted ? 0 : 1;
    } catch (e) {
      ctx = null;
      return;
    }
    resume();
    if (!listening) {
      listening = true;
      document.addEventListener('visibilitychange', syncTimer);
    }
    applyMusic();
  }

  function sfx(name) {
    if (!ctx || muted || !has(SFX, name)) return;
    SFX[name](ctx.currentTime + 0.01);
  }

  /* name: 'menu' | 'overworld' | 'boss' | null (stop). Unknown names are ignored. */
  function music(name) {
    if (name && !has(MUSIC, name)) return;
    var next = name || null;
    if (next === wanted) return;
    wanted = next;
    applyMusic();
  }

  function setMuted(on) {
    muted = !!on;
    saveMuted();
    if (out) out.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.02);
    syncTimer();
  }

  VV.Audio = {
    init: init,
    sfx: sfx,
    music: music,
    setMuted: setMuted,
    isMuted: function () { return muted; }
  };
})();
