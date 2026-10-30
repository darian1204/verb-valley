#!/usr/bin/env node
'use strict';
/* Verb Valley - static level validator + reachability simulation.
 * Usage: node tools/validate-levels.js   (exit 1 on any failure). No dependencies. */
var fs = require('fs');
var path = require('path');
var vm = require('vm');

var ROOT = path.join(__dirname, '..');
var ROWS = 12;
var LEGAL = '.#B?PSCFX';
var SOLID = '#B?';   // blocks movement
var STAND = '#B';    // can be stood on in the simulation (? blocks are not relied upon)

function loadGame() {
  var win = { addEventListener: function () {}, removeEventListener: function () {} };
  var ctx = {
    window: win,
    location: { search: '' },
    performance: { now: function () { return 0; } },
    document: { hidden: false, addEventListener: function () {} },
    console: console
  };
  vm.createContext(ctx);
  ['core.js', 'levels.js'].forEach(function (f) {
    var file = path.join(ROOT, 'js', f);
    vm.runInContext(fs.readFileSync(file, 'utf8'), ctx, { filename: file });
  });
  return win.VV;
}

function count(map, ch) {
  var n = 0;
  map.forEach(function (row) { for (var i = 0; i < row.length; i++) if (row[i] === ch) n++; });
  return n;
}

function find(map, ch) {
  var out = [];
  map.forEach(function (row, r) {
    for (var c = 0; c < row.length; c++) if (row[c] === ch) out.push({ r: r, c: c });
  });
  return out;
}

/* ---- static checks -------------------------------------------------- */

function checkMeta(VV, errors) {
  var L = VV.LEVELS;
  if (!Array.isArray(L) || L.length !== 15) { errors.push('VV.LEVELS must be an array of 15 levels'); return; }
  var i = 0;
  for (var w = 1; w <= 5; w++) {
    [[w + '-1', 0, 'level'], [w + '-2', 1, 'level'], [w + '-B', 'boss', 'boss']].forEach(function (e) {
      var lv = L[i++];
      var tag = '[#' + (i - 1) + ' ' + e[0] + '] ';
      if (lv.id !== e[0]) errors.push(tag + 'id is "' + lv.id + '", expected "' + e[0] + '"');
      if (lv.world !== w) errors.push(tag + 'world is ' + lv.world + ', expected ' + w);
      if (lv.slot !== e[1]) errors.push(tag + 'slot is ' + JSON.stringify(lv.slot) + ', expected ' + JSON.stringify(e[1]));
      if (lv.kind !== e[2]) errors.push(tag + 'kind is "' + lv.kind + '", expected "' + e[2] + '"');
      if (lv.theme !== VV.WORLDS[w - 1].theme) errors.push(tag + 'theme is "' + lv.theme + '", expected "' + VV.WORLDS[w - 1].theme + '"');
      if (typeof lv.name !== 'string' || !lv.name || lv.name.length > 22) errors.push(tag + 'name must be a short non-empty string');
      if (e[2] === 'boss' && lv.name !== VV.WORLDS[w - 1].boss) errors.push(tag + 'boss level name should be "' + VV.WORLDS[w - 1].boss + '"');
    });
  }
}

function checkShape(lv, err) {
  var map = lv.map;
  if (!Array.isArray(map) || map.length !== ROWS) { err('map must have exactly ' + ROWS + ' rows'); return false; }
  var w = map[0].length, ok = true;
  map.forEach(function (row, r) {
    if (typeof row !== 'string') { err('row ' + r + ' is not a string'); ok = false; return; }
    if (row.length !== w) { err('row ' + r + ' has width ' + row.length + ', row 0 has ' + w); ok = false; }
    for (var c = 0; c < row.length; c++) {
      if (LEGAL.indexOf(row[c]) < 0) { err('illegal symbol "' + row[c] + '" at row ' + r + ' col ' + c); ok = false; }
    }
  });
  var boss = lv.kind === 'boss';
  if (boss ? (w < 24 || w > 28) : (w < 80 || w > 120)) err('width ' + w + ' outside allowed range ' + (boss ? '24-28' : '80-120'));
  return ok;
}

function checkCounts(lv, err) {
  var map = lv.map, boss = lv.kind === 'boss';
  var n = { P: count(map, 'P'), F: count(map, 'F'), X: count(map, 'X'), Q: count(map, '?'), S: count(map, 'S'), C: count(map, 'C') };
  if (n.P !== 1) err('needs exactly 1 P, has ' + n.P);
  if (n.F !== 1) err('needs exactly 1 F, has ' + n.F);
  if (n.Q !== 4) err('needs exactly 4 ? blocks, has ' + n.Q);
  if (boss) {
    if (n.X !== 1) err('boss arena needs exactly 1 X, has ' + n.X);
    if (n.S !== 0) err('boss arena must have no S, has ' + n.S);
    if (n.C > 12) err('boss arena has too many coins (' + n.C + ')');
  } else {
    if (n.X !== 0) err('normal level must not contain X');
    if (n.S < 6 || n.S > 14) err('slime count ' + n.S + ' outside 6-14');
    if (n.C < 15 || n.C > 35) err('coin count ' + n.C + ' outside 15-35');
  }
  return n;
}

/* Surface row of each column: top of the solid stack that starts at the bottom row, or null for pit columns. */
function groundSurface(map, c) {
  if (STAND.indexOf(map[ROWS - 1][c]) < 0) return null;
  var r = ROWS - 1;
  while (r > 0 && STAND.indexOf(map[r - 1][c]) >= 0) r--;
  return r;
}

function checkTerrain(lv, err) {
  var map = lv.map, w = map[0].length, boss = lv.kind === 'boss';
  var surf = [], pits = [], run = 0, maxPit = 0, maxStep = 0, minHead = 99;
  var c;
  for (c = 0; c < w; c++) surf.push(groundSurface(map, c));
  if (surf[0] === null || surf[w - 1] === null) err('level must start and end on solid ground (bottom row)');

  for (c = 0; c <= w; c++) {
    if (c < w && surf[c] === null) run++;
    else if (run) { pits.push({ at: c - run, width: run }); maxPit = Math.max(maxPit, run); run = 0; }
  }
  pits.forEach(function (p) { if (p.width > 3) err('pit at col ' + p.at + ' is ' + p.width + ' wide (max 3)'); });
  if (boss && pits.length) err('boss arena must have no pits');
  if (!boss && (pits.length < 2 || pits.length > 5)) err('pit count ' + pits.length + ' outside 2-5');

  // step-up between consecutive ground surfaces (across pits too), left to right
  var prev = null, prevC = -1;
  for (c = 0; c < w; c++) {
    if (surf[c] === null) continue;
    if (prev !== null) {
      var rise = prev - surf[c];
      if (rise > maxStep) maxStep = rise;
      if (rise > 3) err('step up of ' + rise + ' tiles at col ' + c + ' (max 3)');
      if (rise > 2 && c - prevC > 2) err('step up of ' + rise + ' across a pit at col ' + c + ' is too hard');
    }
    prev = surf[c]; prevC = c;
  }

  // headroom above walkable ground
  for (c = 0; c < w; c++) {
    if (surf[c] === null) continue;
    var r = surf[c] - 1, free = 0;
    while (r >= 0 && SOLID.indexOf(map[r][c]) < 0) { free++; r--; }
    if (r < 0) continue; // open sky
    var ceiling = true;
    for (var k = 0; k <= r; k++) if (STAND.indexOf(map[k][c]) < 0) ceiling = false;
    minHead = Math.min(minHead, ceiling ? free : 99);
    if (ceiling && free < 3) err('ceiling over col ' + c + ' leaves only ' + free + ' empty rows (min 3)');
    if (free < 2) err('only ' + free + ' empty row(s) above the ground at col ' + c);
  }
  return { pits: pits.length, maxPit: maxPit, maxStep: maxStep, minHead: minHead, surf: surf };
}

function checkEntities(lv, surf, err) {
  var map = lv.map, w = map[0].length;
  function solidAt(r, c) { return r >= 0 && r < ROWS && c >= 0 && c < w && SOLID.indexOf(map[r][c]) >= 0; }
  function supported(r, c) { return r + 1 < ROWS && STAND.indexOf(map[r + 1][c]) >= 0; }
  find(map, 'P').forEach(function (p) {
    if (!supported(p.r, p.c)) err('P at col ' + p.c + ' has no ground below');
    if (solidAt(p.r - 1, p.c)) err('P at col ' + p.c + ' has a solid tile right above');
  });
  find(map, 'F').forEach(function (p) {
    if (!supported(p.r, p.c)) err('F at col ' + p.c + ' has no ground below');
    for (var k = 1; k <= 2; k++) if (p.r - k < 0 || map[p.r - k][p.c] !== '.') err('F at col ' + p.c + ' needs 2 empty tiles above (flag is 3 tiles tall)');
  });
  find(map, 'X').forEach(function (p) {
    if (!supported(p.r, p.c)) err('X at col ' + p.c + ' has no ground below');
    if (p.r < 1 || map[p.r - 1][p.c] !== '.') err('X at col ' + p.c + ' needs an empty tile above (boss is 2 tiles tall)');
  });
  find(map, 'S').forEach(function (p) {
    if (!supported(p.r, p.c)) { err('slime at col ' + p.c + ' has no ground below'); return; }
    var free = 1; // the slime's own row
    while (p.r - free >= 0 && !solidAt(p.r - free, p.c)) free++;
    if (p.r - free < 0) free = 99; // open sky
    if (free < 3) err('slime at col ' + p.c + ' has only ' + free + ' empty rows above the ground (needs 3 to be stompable)');
    var s = p.r + 1, a = p.c, b = p.c;
    while (a > 0 && groundTop(map, a - 1, s) === s) a--;
    while (b < w - 1 && groundTop(map, b + 1, s) === s) b++;
    if (b - a + 1 < 3) err('slime at col ' + p.c + ' stands on a platform only ' + (b - a + 1) + ' tiles wide (min 3)');
  });
}

/* Is (r,c) a standable tile top (solid, nothing solid above)? Returns r or -1. */
function groundTop(map, c, r) {
  return (STAND.indexOf(map[r][c]) >= 0 && (r === 0 || SOLID.indexOf(map[r - 1][c]) < 0)) ? r : -1;
}

/* ---- reachability simulation ---------------------------------------- */

function simulate(lv) {
  var map = lv.map, w = map[0].length;
  function solid(r, c) {
    if (c < 0 || c >= w) return true;
    if (r < 0 || r >= ROWS) return false;
    return SOLID.indexOf(map[r][c]) >= 0;
  }
  function standable(s, c) { return s >= 1 && s < ROWS && STAND.indexOf(map[s][c]) >= 0 && !solid(s - 1, c); }
  function clear(c, r0, r1) { // rows r0..r1 inclusive free in column c
    for (var r = Math.max(0, r0); r <= r1; r++) if (solid(r, c)) return false;
    return true;
  }
  var p = find(map, 'P')[0];
  var seen = {}, queue = [];
  function key(c, s) { return c * 16 + s; }
  function push(c, s) { if (!seen[key(c, s)]) { seen[key(c, s)] = true; queue.push([c, s]); } }
  push(p.c, p.r + 1);

  while (queue.length) {
    var cur = queue.shift(), c = cur[0], s = cur[1];
    for (var dir = -1; dir <= 1; dir += 2) {
      for (var dc = 1; dc <= 4; dc++) {
        var c2 = c + dir * dc;
        if (c2 < 0 || c2 >= w) break;
        for (var s2 = 1; s2 < ROWS; s2++) {
          if (!standable(s2, c2)) continue;
          if (canMove(c, s, c2, s2, dir, dc)) push(c2, s2);
        }
      }
    }
  }

  function canMove(c, s, c2, s2, dir, dc) {
    var dh = s - s2, k;
    if (dc === 1 && dh === 0) return true;                         // walk
    if (dh < 0) {                                                  // drop (walk off or short hop)
      if (dc === 1) return clear(c2, s - 1, s2 - 1);
      for (k = 1; k < dc; k++) if (!clear(c + dir * k, s - 4, s - 1)) return false;
      return clear(c2, s - 4, s2 - 1);
    }
    if (dh > 3) return false;                                      // jump up: at most 3 tiles
    if (dc > (dh <= 1 ? 4 : 3)) return false;                      // farther when flatter
    var top = s - 5;                                               // body needs ~4.4 tiles of air
    for (k = 0; k <= dc; k++) {
      var col = c + dir * k;
      var bottom = k === 0 ? s - 1 : (k === dc ? s2 - 1 : Math.min(s, s2) - 1);
      if (!clear(col, top, bottom)) return false;
    }
    return true;
  }

  return { seen: seen, key: key, standable: standable, solid: solid, count: queue.length };
}

function checkReach(lv, sim, err) {
  var map = lv.map;
  var p = find(map, 'P')[0], f = find(map, 'F')[0];
  var visited = Object.keys(sim.seen).map(function (k) { return { c: Math.floor(k / 16), s: k % 16 }; });

  if (!sim.seen[sim.key(f.c, f.r + 1)]) err('F at col ' + f.c + ' is NOT reachable from P at col ' + p.c);

  find(map, '?').forEach(function (q) {
    var ok = false;
    visited.forEach(function (v) {
      var d = v.s - (q.r + 1);
      if (Math.abs(v.c - q.c) <= 1 && (d === 3 || d === 4)) {
        var free = true;
        for (var r = q.r + 1; r < v.s; r++) if (sim.solid(r, v.c)) free = false;
        if (free) ok = true;
      }
    });
    if (!ok) err('? block at row ' + q.r + ' col ' + q.c + ' has no reachable surface 3-4 tiles below its bottom edge');
  });

  find(map, 'C').forEach(function (q) {
    var near = visited.some(function (v) { return Math.abs(v.c - q.c) <= 4 && v.s - q.r >= 0 && v.s - q.r <= 5; });
    if (!near) err('coin at row ' + q.r + ' col ' + q.c + ' is too far from any reachable surface');
  });

  var walk = 0, total = 0;
  for (var c = 0; c < map[0].length; c++) { var g = groundSurface(map, c); if (g !== null) { total++; if (sim.seen[sim.key(c, g)]) walk++; } }
  return { surfaces: visited.length, groundSeen: walk, groundTotal: total };
}

function checkTutorial(lv, err) {
  if (lv.id !== '1-1') return;
  var map = lv.map, p = find(map, 'P')[0];
  for (var c = 0; c < 30; c++) if (groundSurface(map, c) === null) err('1-1 must have no pit before col 30 (pit at col ' + c + ')');
  find(map, 'S').forEach(function (s) { if (s.c < 20) err('1-1: first slime must be at col >= 20 (found col ' + s.c + ')'); });
  if (!find(map, '?').some(function (q) { return q.c - p.c <= 12; })) err('1-1 needs a ? block near the start');
}

/* ---- main ------------------------------------------------------------ */

function pad(v, n) { v = String(v); while (v.length < n) v += ' '; return v; }

/* Debug aid: `--show=3-1` prints the map with every reachable standing spot marked '^'. */
function show(lv) {
  var sim = simulate(lv);
  var out = lv.map.map(function (row) { return row.split(''); });
  Object.keys(sim.seen).forEach(function (k) {
    var c = Math.floor(k / 16), s = k % 16;
    if (out[s - 1][c] === '.') out[s - 1][c] = '^';
  });
  console.log(lv.id + ' ' + lv.name);
  out.forEach(function (row) { console.log(row.join('')); });
}

function main() {
  var VV, failures = 0, rows = [];
  try { VV = loadGame(); } catch (e) { console.error('FAIL: could not load core.js/levels.js: ' + e.message); process.exit(1); }
  var showArg = process.argv.filter(function (a) { return a.indexOf('--show=') === 0; })[0];
  if (showArg) { show(VV.levelById(showArg.slice(7))); return; }
  var globalErrors = [];
  checkMeta(VV, globalErrors);
  globalErrors.forEach(function (m) { console.error('FAIL ' + m); failures++; });

  (VV.LEVELS || []).forEach(function (lv) {
    var errors = [];
    function err(m) { errors.push(m); }
    if (!checkShape(lv, err)) { report(lv, errors); return; }
    var n = checkCounts(lv, err);
    var t = checkTerrain(lv, err);
    checkEntities(lv, t.surf, err);
    checkTutorial(lv, err);
    var reach = { surfaces: 0, groundSeen: 0, groundTotal: 0 };
    if (count(lv.map, 'P') === 1 && count(lv.map, 'F') === 1) reach = checkReach(lv, simulate(lv), err);
    rows.push([lv.id, lv.name, lv.map[0].length, n.Q, n.S, n.C, t.pits + '/' + t.maxPit, t.maxStep,
      t.minHead === 99 ? '-' : t.minHead, reach.groundSeen + '/' + reach.groundTotal, errors.length ? 'FAIL' : 'ok']);
    report(lv, errors);
  });

  function report(lv, errors) {
    errors.forEach(function (m) { console.error('FAIL [' + lv.id + '] ' + m); });
    failures += errors.length;
  }

  var head = ['id', 'name', 'w', '?', 'S', 'C', 'pits/max', 'step', 'head', 'ground reached', 'status'];
  var widths = [5, 18, 4, 3, 3, 3, 9, 5, 5, 15, 7];
  console.log(head.map(function (h, i) { return pad(h, widths[i]); }).join(''));
  rows.forEach(function (r) { console.log(r.map(function (v, i) { return pad(v, widths[i]); }).join('')); });

  var total = (VV.LEVELS || []).length;
  if (failures) {
    console.error('\nVALIDATION FAILED: ' + failures + ' problem(s) in ' + total + ' levels');
    process.exit(1);
  }
  console.log('\nOK: ' + total + ' levels pass all static rules and the P -> F reachability simulation');
}

main();
