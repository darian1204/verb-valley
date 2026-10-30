# Verb Valley - CONTRACT (all modules must follow this exactly)

Game: retro pixel-art platformer where hitting "?" blocks asks English questions (A1-B1).
Hero **Tobi** (robot), mentor **Professor Owl**, enemies "Typo Slimes", one boss per world.
Static site: plain HTML + Canvas + vanilla JS. **No build, no npm deps, no external network resources (no CDN, no web fonts, no image files).** ES5-style globals in one namespace `window.VV`, loaded with plain `<script>` tags (must also work from `file://`). No `import`/`export`. Use `'use strict'` inside an IIFE per file.

## Files and owners (each agent edits ONLY its own files)
| File | Owner | Purpose |
|---|---|---|
| `js/core.js`, `index.html`, `js/main.js`, `docs/` | lead | namespace, constants, WORLDS, Input, boot |
| `js/sprites.js` | sprites agent | procedural pixel art |
| `js/audio.js` | audio agent | Web Audio chiptune SFX + music |
| `js/questions.js` | questions agent | question bank |
| `js/levels.js`, `tools/validate-levels.js` | levels agent | 15 tile maps + validator |
| `js/engine.js` | engine agent | game loop, physics, entities, rendering |
| `js/save.js`, `js/ui.js`, `css/style.css` | ui agent | menus, HUD, quiz modal, touch controls, localStorage |

Script order: core, sprites, audio, questions, levels, save, ui, engine, main. At load time a file may only use things defined EARLIER in that order (core.js constants, etc.). Calls across modules happen at runtime, after everything is loaded.

## Shared (already in core.js - read it)
`VV.C` constants (W=320, H=192 logical canvas, TILE=16, physics, scoring), `VV.WORLDS`, `VV.questionsFor(level)`, `VV.levelById(id)`, `VV.Input` (left(), right(), jumpHeld(), jumpPressed(), set(name,bool) for touch, clear(), captureKeys, onPause), `VV.debug` (true when URL has `?debug=1`).

## Level ids
`'1-1','1-2','1-B','2-1','2-2','2-B', ... '5-B'` = 15 levels, array order in `VV.LEVELS`. `kind:'level'` (slot 0|1) or `kind:'boss'` (slot `'boss'`).

## sprites.js -> `VV.Sprites`
- `draw(ctx, name, x, y, opts)` draws with top-left at (x,y) in logical pixels. `opts`: `{flip:bool, theme:'meadow'|'sunset'|'cave'|'night'|'castle'}` (theme only affects `ground_top`, `ground_fill`, `brick`).
- `size(name) -> {w,h}`; `toDataURL(name, scale) -> string` (for DOM `<img>`/CSS use; cache results); `THEMES[theme] = {skyTop:'#rrggbb', skyBottom:'#rrggbb'}` for all 5 themes.
- Required names (16x16 unless noted):
  - Hero: `tobi_idle, tobi_run0, tobi_run1, tobi_jump, tobi_hurt`
  - Enemy: `slime_0, slime_1, slime_flat`
  - Tiles: `ground_top, ground_fill, brick, qblock, qblock_empty`
  - Items: `coin_0, coin_1, coin_2, coin_3` (spin animation)
  - Goal: `flag` (16x48: pole + cloth, drawn with top-left; bottom of pole sits on ground)
  - Bosses (32x32): `boss_1_0, boss_1_1, boss_1_hurt` ... `boss_5_0, boss_5_1, boss_5_hurt` (one distinct monster design per world, each themed on its name: Big Be, Duke Does, Sir Plural, Lady Where, Lord Was)
  - Scenery: `cloud` (32x16), `bush` (32x16), `hill` (48x32), `star` (8x8)
  - UI: `heart_full, heart_empty` (16x16), `coin_icon` (16x16), `owl` (16x16, Professor Owl with tiny glasses), `logo_tobi` (32x32 larger Tobi for title)
- Unknown name: draw a magenta 16x16 box (never throw).
- Tobi: friendly little blue-and-white robot with antenna, 16x16, hitbox is 12x14 centered at the bottom (feet at y+16). Original art only (NOT Mario or any Nintendo character).

## audio.js -> `VV.Audio`
- `init()` creates AudioContext lazily (call from a user gesture; safe to call repeatedly), `sfx(name)`, `music(name|null)`, `setMuted(bool)`, `isMuted() -> bool`. Mute persisted in localStorage key `vv_muted`. If Web Audio is unavailable, every method silently no-ops.
- sfx names: `jump, coin, block, correct, wrong, stomp, hurt, win, gameover, click, tick, boss_hit, boss_defeat`
- music names: `menu, overworld, boss` (loops, quiet, chiptune square/triangle, ducked under sfx is optional). `music(null)` stops. Calling `music(x)` while x already plays does nothing.
- Everything synthesized with oscillators/noise; no files.

## questions.js -> `VV.QUESTIONS`
```js
VV.QUESTIONS = {
  1: { levels: [ [q,q,q,q], [q,q,q,q] ], boss: { questions: [q,q,q,q] } },
  2: {...}, 3: {...}, 4: {...}, 5: {...}
};
// q = { id:'1-1-q1', prompt:'She ___ a teacher.', options:['am','is','are','be'], answer:1, explain:'Use "is" with he, she and it.' }
```
- 5 worlds x (2 levels x 4 + boss 4) = 60 questions. `options` has EXACTLY 4 strings, `answer` = index of the single correct one.
- Topics: W1 verb to be (am/is/are, negatives, short answers, was/were NOT here); W2 present simple (I/you/we/they base form, he/she/it +s/-es/-ies, don't/doesn't, do/does questions, mix of 1st/2nd/3rd person subjects); W3 articles a/an/the, regular + irregular plurals, basic vocabulary (family, food, colors, numbers, daily routines, places, jobs); W4 there is/there are, prepositions (in/on/at/under/next to/between/in front of), can/can't; W5 past simple (was/were, regular -ed, common irregular verbs, did/didn't) and wh-questions.
- Level of English: A1-B1. Difficulty ramps inside each world; boss questions are the hardest of that world.
- Rules: exactly one defensible correct answer; distractors plausible but clearly wrong for a grammar reason; no "all of the above"/"both A and B"; no culture-specific trivia; no duplicate prompts; vary which index is correct (don't cluster); `explain` is simple English, one sentence (<= 20 words) saying WHY. UI shuffles option order at display time.

## levels.js -> `VV.LEVELS`
Array of 15 level objects in play order:
```js
{ id:'1-1', world:1, slot:0, kind:'level', name:'Sunny Start', theme:'meadow', map:[ /* exactly 12 strings, equal length */ ] }
// boss: { id:'1-B', world:1, slot:'boss', kind:'boss', name:'Big Be', theme:'meadow', map:[...] }
```
Tile legend (row 0 = top, row 11 = bottom; each char = 16x16 tile):
`.` empty | `#` solid ground (top face drawn as `ground_top` if tile above is not `#`/`B`, else `ground_fill`) | `B` solid brick (not breakable) | `?` question block | `P` player start (exactly one) | `S` slime spawn (patrols on the ground under it) | `C` coin | `F` flag base: flag sprite stands with its bottom on the top of the tile below... i.e. `F` marks the tile where the 16x48 flag's bottom sits (exactly one in normal levels; in boss levels it is hidden until the boss is defeated) | `X` boss spawn (exactly one, boss levels only).
- Normal level: width 80-120, exactly 4 `?`, exactly 1 `P`, 1 `F`, 6-14 `S`, 15-35 `C`, 2-5 pits (gaps in the ground rows that reach the bottom).
- Boss arena: width 24-28, no pits, solid floor, exactly 4 `?` (reusable, see engine), 1 `P` on the left, 1 `X` on the right, 1 `F` at far right, no `S`.
- Reachability rules (derived from VV.C physics: max jump apex ~3.5 tiles, ~5 tiles horizontal air distance at walk speed): pits <= 3 tiles wide; a standable surface may be at most 3 tiles higher than the previous one; `?` blocks must have their bottom edge exactly 3 or 4 tiles above a surface the player can stand on; floating platforms (`B`/`#` runs) need their top <= 3 tiles above the surface they are jumped from; nothing may box the player in; ceilings above walkable ground must leave >= 3 empty rows; the level must be completable from `P` to `F` without any glitch.
- Difficulty: world N levels are harder than world N-1; slot 0 easier than slot 1; level 1-1 is a gentle tutorial (no pits before x=30, first slime at x>=20, a `?` block near the start).
- `tools/validate-levels.js`: `node tools/validate-levels.js` loads core.js + levels.js in a `vm` context and checks every rule above that can be checked statically (dims, symbols, counts, pit width, step height, ?-block heights, enough headroom). Exit code 1 + readable message on failure.

## engine.js -> `VV.Game`
- `init(canvas)`, `startLevel(levelId)`, `restartLevel()`, `pause()`, `resume()`, `quitToMap()` (stops loop and shows map via `VV.UI.showScreen('map')`), `isRunning()`.
- Fixed 60 Hz step with accumulator, `requestAnimationFrame`, `ctx.imageSmoothingEnabled=false`. Canvas internal size stays 320x192 (CSS scales it, see ui). Camera follows player horizontally, clamped to level bounds. Procedural parallax scenery (clouds/hills/bushes/stars by theme) using `VV.Sprites`.
- Player: 12x14 hitbox, walk/jump with variable jump height (release jump -> vy *= VV.C.JUMP_CUT while rising), jump buffer via `VV.Input.jumpPressed()`, coyote time ~6 frames. Tile collision AABB, axis-separated. Hitting a `?` block from below bumps it and triggers its question.
- Slimes patrol, turn at walls and ledges; stomp from above kills (+STOMP_POINTS, bounce); side contact hurts.
- Hurt: lose 1 heart, `INVULN_FRAMES` blink, small knockback. Falling below the map: lose 1 heart and respawn on the last safe ground (firm ground recorded every ~0.5 s; the older of the last two spots), falling back to the start. (Changed from "respawn at start": too punishing in 100-tile levels.) 0 hearts: `VV.Audio.sfx('gameover')`, stop, call `VV.UI.onGameOver({levelId})`.
- Coins: +COIN_POINTS each, count in `coins`.
- Questions: when a `?` block is hit the world freezes (no timers advance) and the engine calls `VV.UI.askQuestion(q, {seconds: VV.C.QUESTION_SECONDS}) -> Promise<{correct:bool, timedOut:bool, chosen:int, timeLeft:number}>`. Questions of a normal level are `VV.questionsFor(level)` assigned to the 4 `?` blocks ordered by x. Correct: +CORRECT_POINTS + TIME_BONUS_PER_SEC*floor(timeLeft), coin burst from block. Wrong/timeout: lose 1 heart (no knockback). The block becomes `qblock_empty` either way (normal levels).
- Boss levels: boss at `X` (32x32, patrols the right half slowly, hurts on contact, cannot be stomped). Boss HP = 4. The 4 `?` blocks are reusable: after an answer, the block refills after ~2 s. Questions are drawn from a queue of the 4 boss questions; a wrongly answered question is pushed to the back of the queue. Each correct answer: boss loses 1 HP (`boss_hit` sfx, hurt sprite flash). At HP 0: `boss_defeat` sfx, boss disappears with an effect, flag appears at `F`. Touching the flag completes the level.
- Level complete (touch flag, normal levels): `win` sfx, `VV.UI.onLevelComplete({levelId, correct, asked, score, coins, stars})`. `stars` = 3 if correct==asked, 2 if correct/asked >= 0.75, else 1 (asked includes re-asks in boss levels).
- Calls `VV.UI.updateHUD({levelId, levelName, hearts, maxHearts, coins, score, bossName, bossHp, bossMax})` on every change (bossName/bossHp/bossMax null/undefined in normal levels).
- Music: `VV.Audio.music('overworld')` in levels, `'boss'` in boss levels, stop on exit. SFX per event (jump, coin, block, stomp, hurt).
- `VV.Input.captureKeys = true` while a level runs, false otherwise. `VV.Input.onPause = ` toggles pause (only when a level is running and no question is open).
- Handle tab hidden/resume gracefully (no huge dt jumps: clamp dt).
- Debug: with `VV.debug` press `H` toggles hitbox drawing, `K` completes the level instantly (3 stars) - useful for tests.

## ui.js / save.js / style.css -> `VV.UI`, `VV.Save`
- `VV.Save`: localStorage key `vv_save_v1`, try/catch everything (private mode). `get() -> {levels:{ '1-1':{stars,bestScore} }, totalScore}`, `completeLevel(id,{stars,score})` (keeps best), `isUnlocked(id)` (first level always; others unlock when previous in `VV.LEVELS` order is completed; all unlocked if `VV.debug`), `stars(id)`, `reset()`.
- `VV.UI.init(rootEl)` builds DOM inside `#ui`. `showScreen(name, data)`: `'title' | 'map' | 'howto' | 'pause' | 'levelComplete' | 'gameOver' | 'victory'`; `hideScreen()`.
  - title: "VERB VALLEY" big pixel-style title, Tobi logo, buttons Play, How to play, mute toggle. The first click calls `VV.Audio.init()` and plays `menu` music.
  - map: 5 world rows (name + topic from `VV.WORLDS`), 3 level buttons each (1, 2, Boss) showing stars, locked state; click -> `VV.Game.startLevel(id)`. Back to title.
  - howto: Professor Owl (`owl` sprite) explains controls (arrows/WASD + Space, touch buttons), "hit ? blocks to answer, you have 60 seconds, wrong answers cost a heart, stomp slimes, reach the flag".
  - pause: Resume (`VV.Game.resume()`), Restart level, Quit to map (`VV.Game.quitToMap()`), mute toggle.
  - levelComplete (called by `onLevelComplete`): saves via `VV.Save`, shows stars, score, correct x/asked, buttons Next level (next in `VV.LEVELS`, if any; else shows victory), Replay, Map. Plays no sound itself.
  - gameOver: Retry (`VV.Game.restartLevel()`), Map.
  - victory: after beating `5-B`: congratulations, total score, Professor Owl message, Back to title.
- HUD (DOM, top of stage, pointer-events none): hearts (`toDataURL` sprites), coins, score, level name, pause button; boss HP bar when `bossHp != null`. Hidden outside gameplay. `updateHUD(state)`.
- `askQuestion(q, opts) -> Promise`: modal over the game with prompt text (large, `___` visible), 4 option buttons in a 2x2 grid (shuffled at display time; return original index in `chosen`), countdown bar + numeric seconds (`opts.seconds`, 60), `tick` sfx in the last 10 s, keys 1-4 and A-D also pick an answer. On answer/timeout: lock buttons, highlight correct (green) / chosen wrong (red), show "Correct!"/"Not quite"/"Time's up!" + `q.explain`, a Continue button (Enter/Space/click). Promise resolves after Continue. Plays `correct`/`wrong` sfx. The countdown pauses if the tab is hidden? No - it must use performance.now() deltas but stop while `document.hidden` (don't punish background tabs).
- Layout/responsive: `#stage` fills the viewport, keeps 320:192 aspect (letterboxed, dark background `#1a1c2c`), canvas `image-rendering: pixelated`, scales up to the available size. All DOM text is sized relative to the stage (use a CSS variable set in JS from the stage width, e.g. `--u`) so it scales with the canvas. Modal and screens MUST fit a phone in landscape (about 640x360 CSS px) with no scrolling, and also look good on desktop 1080p.
- Touch controls: shown only when `matchMedia('(pointer: coarse)')` or touch events exist, while a level runs: left/right buttons bottom-left, jump button bottom-right, large, semi-transparent, multi-touch, `touch-action: none`, drive `VV.Input.set('left'|'right'|'jump', bool)`; release on touchend/cancel/leave. Disable text selection/long-press menus.
- Portrait on touch devices: show a "Rotate your phone" overlay (dismissible with a "Play anyway" button).
- Pixel look: CSS only, system monospace bold, hard 2-4px borders, no border-radius, palette from the sprites (dark navy `#1a1c2c`, blue `#3b5dc9`, light `#f4f4f4`, gold `#ffcd75`, green `#38b764`, red `#b13e53`). No external fonts.
- Accessibility basics: buttons are real `<button>`s with visible focus outline, `aria-live="polite"` on the feedback text, honor `prefers-reduced-motion`.
- All user-visible text is English.

## Global quality rules
- No console errors/warnings in normal play. Never throw on missing optional modules (guard `VV.Audio && ...` only where noted; otherwise assume the contract holds).
- Keep each file readable: short functions, small comments only where non-obvious. No dead code.
- Do not touch files you do not own. If the contract is ambiguous, pick the simplest reading and mention it in your final report (max 10 lines).
- Final report: files written, any contract deviation, anything the integrator must know. Max 10 lines.
