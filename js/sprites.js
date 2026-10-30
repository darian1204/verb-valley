/* Verb Valley - sprites.js
 * Procedural pixel art -> VV.Sprites. Sprites are arrays of strings mapped through PAL (theme sprites
 * also through THEME_PAL). Each sprite is rendered once to an offscreen canvas and cached.
 * Loaded after core.js. */
(function () {
  'use strict';
  var VV = (window.VV = window.VV || {});

  var PAL = {
    k: '#1a1c2c', e: '#333c57', S: '#566c86', s: '#94b0c2', w: '#f4f4f4',
    b: '#3b5dc9', J: '#2a3f8f', l: '#41a6f6', c: '#73eff7', g: '#38b764',
    G: '#a7f070', d: '#257179', y: '#ffcd75', Y: '#b8762a', o: '#ef7d57',
    N: '#b5543b', a: '#ffccaa', n: '#73464c', r: '#b13e53', R: '#ef4f5f',
    p: '#5d275d', P: '#9d4fb0', j: '#3b1a3b', h: '#ff77a8'
  };

  /* Theme chars: T grass, U grass highlight, F dirt, f dirt speckle, X brick, x mortar. */
  var THEME_PAL = {
    meadow: { T: '#38b764', U: '#a7f070', F: '#73464c', f: '#4a2d33', X: '#ef7d57', x: '#73464c' },
    sunset: { T: '#ffcd75', U: '#ef7d57', F: '#b13e53', f: '#73464c', X: '#b13e53', x: '#5d275d' },
    cave:   { T: '#566c86', U: '#94b0c2', F: '#333c57', f: '#1a1c2c', X: '#73464c', x: '#333c57' },
    night:  { T: '#257179', U: '#73eff7', F: '#1a1c2c', f: '#333c57', X: '#5d275d', x: '#1a1c2c' },
    castle: { T: '#94b0c2', U: '#f4f4f4', F: '#566c86', f: '#333c57', X: '#566c86', x: '#333c57' }
  };

  var THEMES = {
    meadow: { skyTop: '#41a6f6', skyBottom: '#73eff7' },
    sunset: { skyTop: '#5d275d', skyBottom: '#ef7d57' },
    cave:   { skyTop: '#1a1c2c', skyBottom: '#333c57' },
    night:  { skyTop: '#1a1c2c', skyBottom: '#3b5dc9' },
    castle: { skyTop: '#333c57', skyBottom: '#5d275d' }
  };

  var REQUIRED = [
    'tobi_idle', 'tobi_run0', 'tobi_run1', 'tobi_jump', 'tobi_hurt',
    'slime_0', 'slime_1', 'slime_flat',
    'ground_top', 'ground_fill', 'brick', 'qblock', 'qblock_empty',
    'coin_0', 'coin_1', 'coin_2', 'coin_3', 'flag',
    'boss_1_0', 'boss_1_1', 'boss_1_hurt', 'boss_2_0', 'boss_2_1', 'boss_2_hurt',
    'boss_3_0', 'boss_3_1', 'boss_3_hurt', 'boss_4_0', 'boss_4_1', 'boss_4_hurt',
    'boss_5_0', 'boss_5_1', 'boss_5_hurt',
    'cloud', 'bush', 'hill', 'star', 'heart_full', 'heart_empty', 'coin_icon', 'owl', 'logo_tobi'
  ];

  var REG = {};       // name -> {w, h, rows, themed}
  var PROBLEMS = [];  // row/size mismatches found at load time (see VV.Sprites.check)
  var canvases = {};
  var urls = {};
  var missingCanvas = null;

  function def(name, w, h, rows, themed) {
    if (rows.length !== h) PROBLEMS.push(name + ': ' + rows.length + ' rows, expected ' + h);
    rows.forEach(function (r, i) {
      if (r.length !== w) PROBLEMS.push(name + ': row ' + i + ' has ' + r.length + ' chars, expected ' + w);
    });
    REG[name] = { w: w, h: h, rows: rows, themed: !!themed };
  }

  /* Grid helpers for procedural shapes. g[y][x] holds one char; '.' = transparent. */
  function grid(w, h) {
    var g = [];
    for (var y = 0; y < h; y++) {
      g.push([]);
      for (var x = 0; x < w; x++) g[y].push('.');
    }
    return g;
  }
  function put(g, x, y, ch) {
    if (y >= 0 && y < g.length && x >= 0 && x < g[0].length) g[y][x] = ch;
  }
  function rect(g, x0, y0, x1, y1, ch) {
    for (var y = y0; y <= y1; y++) for (var x = x0; x <= x1; x++) put(g, x, y, ch);
  }
  function ell(g, cx, cy, rx, ry, ch) {
    if (rx <= 0 || ry <= 0) return;
    for (var y = 0; y < g.length; y++) {
      for (var x = 0; x < g[0].length; x++) {
        var dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry;
        if (dx * dx + dy * dy <= 1) g[y][x] = ch;
      }
    }
  }
  function blob(g, cx, cy, rx, ry, edge, fill) {
    ell(g, cx, cy, rx, ry, edge);
    ell(g, cx, cy, rx - 1, ry - 1, fill);
  }
  function toRows(g) {
    return g.map(function (r) { return r.join(''); });
  }
  function mirror(rows) {
    return rows.map(function (r) { return r.split('').reverse().join(''); });
  }
  function scale2(rows) {
    var out = [];
    rows.forEach(function (r) {
      var t = r.split('').map(function (c) { return c + c; }).join('');
      out.push(t, t);
    });
    return out;
  }

  /* ---- Tobi: 16x16 robot, antenna, visor eyes ---- */
  var TOBI_IDLE = [
    '.......yy.......',
    '.......k........',
    '.......k........',
    '..kkkkkkkkkkkk..',
    '..kbbbbbbbbbbk..',
    '..kbkkkkkkkkbk..',
    '..kbkwkkkkwkbk..',
    '..kbklkkkklkbk..',
    '..kkkkkkkkkkkk..',
    '....kkkkkkkk....',
    '...kwwwwwwwwk...',
    '..bkwwbbbbwwkb..',
    '..bkwbbllbbwkb..',
    '...kbbbbbbbbk...',
    '....kbbkkbbk....',
    '...kkkk..kkkk...'
  ];
  var TOBI_RUN0 = TOBI_IDLE.slice(0, 14).concat(['....kbbk..kbbk..', '....kkkk..kkkk..']);
  var TOBI_RUN1 = TOBI_IDLE.slice(0, 14).concat(['....kbbk.kbbk...', '...kkkk...kkkk..']);
  var TOBI_JUMP = TOBI_IDLE.slice(0, 10).concat([
    '..bkwwwwwwwwkb..',
    TOBI_IDLE[11],
    TOBI_IDLE[12],
    '...kbbbbbbbbk...',
    '....kbbbbbbk....',
    '....kkkkkkkk....'
  ]);
  var TOBI_HURT = TOBI_IDLE.map(function (r) { return r.replace(/b/g, 'r').replace(/l/g, 'R'); });

  def('tobi_idle', 16, 16, TOBI_IDLE);
  def('tobi_run0', 16, 16, TOBI_RUN0);
  def('tobi_run1', 16, 16, TOBI_RUN1);
  def('tobi_jump', 16, 16, TOBI_JUMP);
  def('tobi_hurt', 16, 16, TOBI_HURT);

  /* ---- Typo Slimes: 16x16 green blob ---- */
  var SLIME_0 = [
    '................',
    '................',
    '................',
    '................',
    '......kkkk......',
    '.....kggggk.....',
    '....kggGGggk....',
    '...kgGGgggggk...',
    '..kggggggggggk..',
    '..kggwkggwkggk..',
    '..kggkkggkkggk..',
    '..kgdggggdggk...',
    '..kddddddddddk..',
    '..kkkkkkkkkkkk..',
    '................',
    '................'
  ];
  var SLIME_1 = [
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '.....kkkkkk.....',
    '....kggGGggk....',
    '...kgGGgggggk...',
    '..kggwkggwkggk..',
    '..kggkkggkkggk..',
    '..kgdggggdggk...',
    '..kddddddddddk..',
    '..kkkkkkkkkkkk..',
    '................',
    '................'
  ];
  var SLIME_FLAT = [
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '...kggggggggk...',
    '..kggkggggkggk..',
    '..kddddddddddk..',
    '..kkkkkkkkkkkk..',
    '................'
  ];

  def('slime_0', 16, 16, SLIME_0);
  def('slime_1', 16, 16, SLIME_1);
  def('slime_flat', 16, 16, SLIME_FLAT);

  /* ---- Coins: 16x16, spin = full, 3/4, edge, mirrored 3/4 ---- */
  var COIN_0 = [
    '................',
    '................',
    '.....kkkkkk.....',
    '....kyyyyyyk....',
    '...kwyyyyyyyk...',
    '..kwyyyyyyyyYk..',
    '..kyyyyyyyyyYk..',
    '..kyyyyyyyyyYk..',
    '..kyyyyyyyyyYk..',
    '..kyyyyyyyYYYk..',
    '..kyyyyyyYYYYk..',
    '...kyyyyyYYYk...',
    '....kyyyYYYk....',
    '.....kkkkkk.....',
    '................',
    '................'
  ];
  var COIN_1 = [
    '................',
    '................',
    '......kkkk......',
    '.....kyyyyk.....',
    '....kwyyyyYk....',
    '....kyyyyyYk....',
    '....kyyyyyYk....',
    '....kyyyyyYk....',
    '....kyyyYYYk....',
    '....kyyYYYYk....',
    '.....kyyYYk.....',
    '......kkkk......',
    '................',
    '................',
    '................',
    '................'
  ];
  var COIN_2 = [
    '................',
    '................',
    '......kkkk......',
    '......kyYk......',
    '......kyYk......',
    '......kyYk......',
    '......kyYk......',
    '......kyYk......',
    '......kyYk......',
    '......kyYk......',
    '......kyYk......',
    '......kyYk......',
    '......kyYk......',
    '......kkkk......',
    '................',
    '................'
  ];

  def('coin_0', 16, 16, COIN_0);
  def('coin_1', 16, 16, COIN_1);
  def('coin_2', 16, 16, COIN_2);
  def('coin_3', 16, 16, mirror(COIN_1));
  def('coin_icon', 16, 16, COIN_0);

  /* ---- Themed tiles: ground_top, ground_fill, brick (16x16, colours from THEME_PAL) ---- */
  var GRASS = [
    'UUUUUUUUUUUUUUUU',
    'TTTTTTTTUTTTTTTT',
    'TTTTTTTTTTTTTTTT',
    'TTUTTTTTTTTTUTTT'
  ];
  var DIRT = [
    'FFFFFFFFFFFFFFFF',
    'FFfFFFFFFFFFFFFF',
    'FFFFFFFFFFFFfFFF',
    'FFFFfFFFFFFFFFFF',
    'FFFFFFFFfFFFFFFF',
    'FFFFFFFFFFFFFFFF',
    'FfFFFFFFFFFFFFFF',
    'FFFFFFFFFFFFFfFF',
    'FFFFFFfFFFFFFFFF',
    'FFFFFFFFFFFFFFFF',
    'FFFFFFFFFFfFFFFF',
    'fFFFFFFFFFFFFFFF',
    'FFFFFFFFFFFFFFFF',
    'FFFFfFFFFFFFFFFF',
    'FFFFFFFFFFFFFFFf',
    'FFFFFFFFFFFFFFFF'
  ];
  var BRICK_A = 'XXXXXXXxXXXXXXXx';
  var BRICK_B = 'XXXxXXXXXXXxXXXX';
  var MORTAR = 'xxxxxxxxxxxxxxxx';

  def('ground_top', 16, 16, GRASS.concat(DIRT.slice(4)), true);
  def('ground_fill', 16, 16, DIRT, true);
  def('brick', 16, 16, [
    MORTAR, BRICK_A, BRICK_A, BRICK_A,
    MORTAR, BRICK_B, BRICK_B, BRICK_B,
    MORTAR, BRICK_A, BRICK_A, BRICK_A,
    MORTAR, BRICK_B, BRICK_B, BRICK_B
  ], true);

  /* ---- Question block: gold bevel + '?', and the dull used version ---- */
  var QGLYPH = ['.kkk.', 'k...k', '....k', '...k.', '..k..', '.....', '..k..'];

  function qblockRows(empty) {
    var g = grid(16, 16), x, y, t, glyph;
    var body = empty ? { hi: 's', lo: 'e', mid: 'S' } : { hi: 'w', lo: 'Y', mid: 'y' };
    for (y = 0; y < 16; y++) {
      for (x = 0; x < 16; x++) {
        if (x === 0 || y === 0 || x === 15 || y === 15) t = 'k';
        else if (y === 1 || x === 1) t = body.hi;
        else if (y === 14 || x === 14) t = body.lo;
        else t = body.mid;
        g[y][x] = t;
      }
    }
    if (!empty) {
      for (y = 0; y < QGLYPH.length; y++) {
        glyph = QGLYPH[y];
        for (x = 0; x < glyph.length; x++) if (glyph.charAt(x) === 'k') g[4 + y][5 + x] = 'k';
      }
    } else {
      put(g, 2, 2, 'n'); put(g, 13, 2, 'n'); put(g, 2, 13, 'n'); put(g, 13, 13, 'n');
    }
    return toRows(g);
  }
  def('qblock', 16, 16, qblockRows(false), true);
  def('qblock_empty', 16, 16, qblockRows(true), true);

  /* ---- Flag: 16x48, pole with a finial and base, triangular cloth ---- */
  function flagRows() {
    var g = grid(16, 48), y, w;
    rect(g, 2, 1, 2, 47, 's');
    rect(g, 3, 1, 3, 47, 'S');
    rect(g, 1, 0, 3, 0, 'y');
    for (y = 2; y <= 13; y++) {
      w = 12 - (y - 2);
      rect(g, 4, y, 4 + w - 1, y, y === 2 ? 'R' : 'r');
    }
    rect(g, 0, 46, 5, 47, 'k');
    return toRows(g);
  }
  def('flag', 16, 48, flagRows());

  /* ---- Scenery ---- */
  var x, y;
  var cloudG = grid(32, 16);
  ell(cloudG, 9, 8, 6, 4, 'w');
  ell(cloudG, 17, 6, 8, 6, 'w');
  ell(cloudG, 25, 8, 6, 4, 'w');
  rect(cloudG, 3, 8, 28, 11, 'w');
  rect(cloudG, 4, 12, 27, 12, 's');
  def('cloud', 32, 16, toRows(cloudG));

  var bushG = grid(32, 16);
  ell(bushG, 8, 10, 7, 6, 'g');
  ell(bushG, 16, 8, 9, 8, 'g');
  ell(bushG, 25, 10, 7, 6, 'g');
  ell(bushG, 12, 6, 3, 2, 'G');
  for (y = 12; y < 16; y++) for (x = 0; x < 32; x++) if (bushG[y][x] === 'g') bushG[y][x] = 'd';
  def('bush', 32, 16, toRows(bushG));

  var hillG = grid(48, 32);
  ell(hillG, 24, 50, 24, 44, 'g');
  ell(hillG, 20, 22, 9, 5, 'G');
  for (y = 0; y < 32; y++) for (x = 33; x < 48; x++) if (hillG[y][x] === 'g') hillG[y][x] = 'd';
  def('hill', 48, 32, toRows(hillG));

  def('star', 8, 8, [
    '...ww...',
    '..wyyw..',
    '.wyyyyw.',
    'wyyyyyyw',
    'wyyyyyyw',
    '.wyyyyw.',
    '..wyyw..',
    '...ww...'
  ]);

  /* ---- UI: hearts (heart curve from an implicit equation), owl, logo ---- */
  function heartRows(full) {
    var g = grid(16, 16), inside = [], x, y, X, Y, v;
    for (y = 0; y < 16; y++) {
      inside.push([]);
      for (x = 0; x < 16; x++) {
        X = (x + 0.5 - 8) / 7.5;
        Y = (8 - (y + 0.5)) / 7.5;
        v = Math.pow(X * X + Y * Y - 1, 3) - X * X * Y * Y * Y;
        inside[y].push(v <= 0);
      }
    }
    function edge(xx, yy) {
      return xx < 0 || yy < 0 || xx > 15 || yy > 15 || !inside[yy][xx];
    }
    for (y = 0; y < 16; y++) {
      for (x = 0; x < 16; x++) {
        if (!inside[y][x]) continue;
        if (edge(x - 1, y) || edge(x + 1, y) || edge(x, y - 1) || edge(x, y + 1)) g[y][x] = 'k';
        else if (full) g[y][x] = (x < 6 && y < 8) ? 'R' : 'r';
        else g[y][x] = (x < 6 && y < 8) ? 'S' : 'e';
      }
    }
    return toRows(g);
  }
  def('heart_full', 16, 16, heartRows(true));
  def('heart_empty', 16, 16, heartRows(false));

  var owlG = grid(16, 16);
  blob(owlG, 8, 9, 6, 6, 'k', 'n');
  put(owlG, 2, 3, 'k'); put(owlG, 3, 2, 'k'); put(owlG, 12, 2, 'k'); put(owlG, 13, 3, 'k');
  ell(owlG, 8, 7, 4.5, 3.5, 'a');
  ell(owlG, 5, 7, 2.5, 2.5, 'y');
  ell(owlG, 11, 7, 2.5, 2.5, 'y');
  ell(owlG, 5, 7, 1.5, 1.5, 'w');
  ell(owlG, 11, 7, 1.5, 1.5, 'w');
  put(owlG, 5, 7, 'k'); put(owlG, 11, 7, 'k');
  rect(owlG, 7, 7, 8, 7, 'y');
  rect(owlG, 7, 9, 8, 9, 'o');
  rect(owlG, 5, 15, 6, 15, 'y');
  rect(owlG, 9, 15, 10, 15, 'y');
  def('owl', 16, 16, toRows(owlG));

  def('logo_tobi', 32, 32, scale2(TOBI_IDLE));

  /* ---- Bosses: 32x32, drawn procedurally. dy shifts the body (idle bob). ---- */
  function bodyBase(g, cy, main, light, shade) {
    blob(g, 16, cy, 13, 11, 'k', main);
    for (var yy = 0; yy < 32; yy++) {
      for (var xx = 0; xx < 32; xx++) {
        if (g[yy][xx] !== main) continue;
        var d = (xx - 16) + (yy - cy);
        if (d > 11) g[yy][xx] = shade;
        else if (d < -11) g[yy][xx] = light;
      }
    }
  }
  function eye(g, x0, y0) {
    rect(g, x0, y0, x0 + 1, y0 + 2, 'w');
    put(g, x0 + 1, y0 + 1, 'k');
  }
  function eyes(g, y0) {
    eye(g, 10, y0);
    eye(g, 20, y0);
  }
  function stamp(g, glyph, x0, y0, ch) {
    glyph.forEach(function (row, dy) {
      row.split('').forEach(function (c, dx) {
        if (c === '#') put(g, x0 + dx, y0 + dy, ch);
      });
    });
  }
  function feet(g) {
    ell(g, 11, 30, 3, 2, 'k');
    ell(g, 21, 30, 3, 2, 'k');
  }

  var B_GLYPH = ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.'];

  function bigBe(g, dy) {         // 1: round blue blob with a giant B on the belly
    var cy = 19 + dy;
    bodyBase(g, cy, 'b', 'l', 'J');
    eyes(g, cy - 4);
    stamp(g, B_GLYPH, 14, cy + 1, 'w');
    feet(g);
  }
  function dukeDoes(g, dy) {      // 2: purple duke with a tiny crown and a mustache
    var cy = 19 + dy;
    bodyBase(g, cy, 'p', 'P', 'j');
    rect(g, 11, 7 + dy, 20, 7 + dy, 'y');
    rect(g, 11, 8 + dy, 20, 8 + dy, 'Y');
    rect(g, 11, 4 + dy, 11, 6 + dy, 'y');
    rect(g, 15, 3 + dy, 16, 6 + dy, 'y');
    rect(g, 20, 4 + dy, 20, 6 + dy, 'y');
    eyes(g, cy - 4);
    rect(g, 12, cy + 1, 15, cy + 1, 'k');
    rect(g, 16, cy + 1, 19, cy + 1, 'k');
    rect(g, 14, cy + 3, 17, cy + 3, 'k');
    feet(g);
  }
  function sirPlural(g, dy) {     // 3: orange blob, steel helmet, two pairs of eyes
    var cy = 20 + dy;
    bodyBase(g, cy, 'o', 'a', 'N');
    blob(g, 16, 10 + dy, 9, 7, 'k', 'S');
    ell(g, 12, 7 + dy, 3, 2, 's');
    rect(g, 9, 10 + dy, 22, 10 + dy, 'k');
    rect(g, 15, dy, 16, 2 + dy, 'r');
    eyes(g, cy - 4);
    eyes(g, cy + 2);
    feet(g);
  }
  function ladyWhere(g, dy) {     // 4: pink lady blob, teal pointy hat, compass emblem
    var cy = 19 + dy, yy, half;
    bodyBase(g, cy, 'h', 'a', 'r');
    for (yy = 0; yy <= 8; yy++) {
      half = 1 + Math.floor(yy * 0.75);
      rect(g, 16 - half, yy + dy, 15 + half, yy + dy, 'd');
    }
    rect(g, 11, 6 + dy, 20, 6 + dy, 'c');
    rect(g, 6, 8 + dy, 25, 8 + dy, 'd');
    eyes(g, cy - 4);
    ell(g, 16, cy + 4, 4, 4, 'c');
    ell(g, 16, cy + 4, 3, 3, 'd');
    rect(g, 16, cy + 1, 16, cy + 7, 'w');
    rect(g, 13, cy + 4, 19, cy + 4, 'w');
    feet(g);
  }
  function lordWas(g, dy) {       // 5: dark red knight with horns and a clock emblem
    var cy = 20 + dy;
    bodyBase(g, cy, 'r', 'R', 'n');
    blob(g, 16, 11 + dy, 9, 8, 'k', 'n');
    rect(g, 10, 12 + dy, 21, 12 + dy, 'k');
    rect(g, 11, 12 + dy, 13, 12 + dy, 'R');
    rect(g, 18, 12 + dy, 20, 12 + dy, 'R');
    [[6, 8], [5, 7], [4, 6], [3, 5], [2, 4]].forEach(function (p) {
      put(g, p[0], p[1] + dy, 'w');
      put(g, 31 - p[0], p[1] + dy, 'w');
    });
    ell(g, 16, cy + 4, 4, 4, 'k');
    ell(g, 16, cy + 4, 3, 3, 'y');
    rect(g, 16, cy + 2, 16, cy + 4, 'k');
    rect(g, 16, cy + 4, 18, cy + 4, 'k');
    feet(g);
  }

  function tintHurt(rows, spec) {
    return rows.map(function (r) {
      return r.split('').map(function (c) {
        if (c === spec.main || c === spec.light) return 'w';
        if (c === spec.shade) return 'r';
        return c;
      }).join('');
    });
  }
  function bossRows(fn, dy) {
    var g = grid(32, 32);
    fn(g, dy);
    return toRows(g);
  }
  [
    { n: 1, fn: bigBe, main: 'b', light: 'l', shade: 'J' },
    { n: 2, fn: dukeDoes, main: 'p', light: 'P', shade: 'j' },
    { n: 3, fn: sirPlural, main: 'o', light: 'a', shade: 'N' },
    { n: 4, fn: ladyWhere, main: 'h', light: 'a', shade: 'r' },
    { n: 5, fn: lordWas, main: 'r', light: 'R', shade: 'n' }
  ].forEach(function (b) {
    var idle = bossRows(b.fn, 0);
    def('boss_' + b.n + '_0', 32, 32, idle);
    def('boss_' + b.n + '_1', 32, 32, bossRows(b.fn, -1));
    def('boss_' + b.n + '_hurt', 32, 32, tintHurt(idle, b));
  });

  /* ---- Public API ---- */
  function missing() {
    if (!missingCanvas) {
      missingCanvas = document.createElement('canvas');
      missingCanvas.width = 16;
      missingCanvas.height = 16;
      var mctx = missingCanvas.getContext('2d');
      mctx.fillStyle = '#ff00ff';
      mctx.fillRect(0, 0, 16, 16);
    }
    return missingCanvas;
  }

  function render(d, theme, flip) {
    var c = document.createElement('canvas'), ctx, yy, xx, ch, col, row;
    c.width = d.w;
    c.height = d.h;
    ctx = c.getContext('2d');
    for (yy = 0; yy < d.h; yy++) {
      row = d.rows[yy] || '';
      for (xx = 0; xx < d.w; xx++) {
        ch = row.charAt(flip ? d.w - 1 - xx : xx);
        col = (theme && THEME_PAL[theme][ch]) || PAL[ch];
        if (col) {
          ctx.fillStyle = col;
          ctx.fillRect(xx, yy, 1, 1);
        }
      }
    }
    return c;
  }

  function canvasFor(name, opts) {
    var d = REG[name];
    if (!d) return missing();
    var theme = opts && THEMES[opts.theme] ? opts.theme : 'meadow';
    var flip = !!(opts && opts.flip);
    var key = name + '|' + (d.themed ? theme : '') + '|' + (flip ? 1 : 0);
    if (!canvases[key]) canvases[key] = render(d, d.themed ? theme : null, flip);
    return canvases[key];
  }

  function scaledUrl(src, s) {
    var c = document.createElement('canvas'), ctx;
    c.width = src.width * s;
    c.height = src.height * s;
    ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(src, 0, 0, c.width, c.height);
    return c.toDataURL('image/png');
  }

  VV.Sprites = {
    THEMES: THEMES,

    draw: function (ctx, name, x, y, opts) {
      ctx.drawImage(canvasFor(name, opts), Math.round(x), Math.round(y));
    },

    size: function (name) {
      var d = REG[name];
      return d ? { w: d.w, h: d.h } : { w: 16, h: 16 };
    },

    toDataURL: function (name, scale, opts) {
      var s = Math.max(1, Math.round(scale || 1));
      var key = name + '|' + s + '|' + (opts && opts.theme || '') + '|' + (opts && opts.flip ? 1 : 0);
      if (!urls[key]) urls[key] = scaledUrl(canvasFor(name, opts), s);
      return urls[key];
    },

    /* Self-check: returns [] when every row/size matches and every required name exists. */
    check: function () {
      var problems = PROBLEMS.slice();
      REQUIRED.forEach(function (n) {
        if (!REG[n]) problems.push('missing sprite: ' + n);
      });
      return problems;
    }
  };
})();
