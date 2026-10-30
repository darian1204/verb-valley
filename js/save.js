/* Verb Valley - save.js: progress in localStorage (key vv_save_v1). Safe in private mode. */
(function () {
  'use strict';
  var VV = (window.VV = window.VV || {});
  var KEY = 'vv_save_v1';
  var data = null; // in-memory copy, so progress survives a failing localStorage within a session

  function num(v, max) {
    v = Math.floor(Number(v));
    return isFinite(v) && v > 0 ? Math.min(v, max) : 0;
  }

  function totalOf(levels) {
    var t = 0;
    for (var id in levels) if (Object.prototype.hasOwnProperty.call(levels, id)) t += levels[id].bestScore;
    return t;
  }

  /* Rebuild a clean structure from whatever was stored (corrupt or edited data cannot break the UI). */
  function sanitize(raw) {
    var levels = {};
    var src = raw && typeof raw === 'object' && raw.levels && typeof raw.levels === 'object' ? raw.levels : {};
    for (var id in src) {
      if (!Object.prototype.hasOwnProperty.call(src, id) || !src[id]) continue;
      levels[id] = { stars: Math.min(3, num(src[id].stars, 3)), bestScore: num(src[id].bestScore, 1e9) };
    }
    return { levels: levels, totalScore: totalOf(levels) };
  }

  function load() {
    if (data) return data;
    var raw = null;
    try { raw = JSON.parse(localStorage.getItem(KEY)); } catch (e) { raw = null; }
    data = sanitize(raw);
    return data;
  }

  function persist() {
    try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { /* private mode / quota: keep memory copy */ }
  }

  VV.Save = {
    get: function () { return JSON.parse(JSON.stringify(load())); },

    completeLevel: function (id, res) {
      var d = load();
      var stars = Math.max(1, Math.min(3, num(res && res.stars, 3)));
      var score = num(res && res.score, 1e9);
      var old = d.levels[id] || { stars: 0, bestScore: 0 };
      d.levels[id] = { stars: Math.max(old.stars, stars), bestScore: Math.max(old.bestScore, score) };
      d.totalScore = totalOf(d.levels);
      persist();
    },

    stars: function (id) {
      var l = load().levels[id];
      return l ? l.stars : 0;
    },

    bestScore: function (id) {
      var l = load().levels[id];
      return l ? l.bestScore : 0;
    },

    isUnlocked: function (id) {
      if (VV.debug) return true;
      var list = VV.LEVELS || [];
      for (var i = 0; i < list.length; i++) {
        if (list[i].id === id) return i === 0 || !!load().levels[list[i - 1].id];
      }
      return false;
    },

    reset: function () {
      data = { levels: {}, totalScore: 0 };
      try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ }
    }
  };
})();
