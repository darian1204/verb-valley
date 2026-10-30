# Verb Valley

Retro pixel-art platformer that teaches basic-intermediate English (verb *to be*, present simple, articles and plurals, *there is/are*, prepositions, past simple, questions). Hit the `?` blocks, answer within 60 seconds, beat one boss per world.

Plain HTML + Canvas + vanilla JS. No build step, no dependencies.

## Run locally
Open `index.html` in a browser, or serve the folder: `npx serve .`

## Controls
Arrows / WASD + Space (keyboard), on-screen buttons on phones (landscape). `Esc`/`P` pause, `M` mute.

## Checks
- `node tools/validate-levels.js` validates all 15 levels (structure, jump rules, reachability).
- `?debug=1` unlocks every level; `K` completes the current level, `H` shows hitboxes.

`docs/CONTRACT.md` describes how the modules fit together.
