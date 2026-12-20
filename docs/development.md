# Development and controls

## Development

Use this repository for game changes. Keep the example names and letters in the tracked files.
Personalise a separate local build and leave saved games, personal messages and server data out of commits.
See [recovery checks and release criteria](reliability.md) for reproducible browser checks, coverage and open work.
Run `npm run typecheck`, `npm run check` and `npm run hd:check` alongside the unit tests.
For browser-only testing without the packaging or PowerShell checks, use
`npm test -- --maxWorkers=2 --testTimeout=60000 --exclude tests/release-preserves-data.test.ts --exclude tests/home-copy-ps1.test.ts`.

The normal game uses an isometric 3D view with the original story slots and player services. Open the same address with `?view=2d` to check the classic renderer. See [3D controls and checks](3d-preview.md) for comparing saves between builds and trying short visits in a separate offline demo.

## Play it

Use Node.js 24.x or 26.x. The locked test runner excludes Node.js 25.

```
npm ci
npm run dev
```

Then open the address it prints in Chrome. The game is made for a desktop keyboard and also works on an iPad
with on-screen buttons.

| Key | Does |
|---|---|
| Arrow keys or W A S D | Walk |
| Space or Enter | The one action key: talk, pick up, chop, mine, swing, confirm |
| X or Backspace | Back |
| E | Bag (and recipes next to a crafting table or furnace) |
| Q, M, K | Quest book, map, sticker book |
| H | A hint for what to do next |
| B | Build mode at home |
| 1 to 8, R | Pick a hotbar item, use it |
| P or Esc | Pause menu: save, options, how to play |
| F | Full screen |

## Commands

| Command | Does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` | Production build with both views in `dist/` |
| `npm run compat:3d` | Start in 2D, save, resume in 3D and return to the original view in a disposable profile |
| `npm run cast:3d` | Compare the 79 drawings with the 3D cast |
| `npm test` | Unit tests (Vitest) |
| `npm run lint` | Lint and format check (Biome) |
| `npm run verify` | Private release acceptance includes a separate design checklist and packaging. For this source copy use the [public checks](reliability.md#repeating-the-checks). |
| `npm run release` | A double-click release folder with a small local server that keeps a second copy of the saves on disk (see [README_FOR_DAD.md](../README_FOR_DAD.md)) |

## How it is laid out

- `src/core`: the game rules as plain TypeScript, with no Phaser, no DOM and no clock or randomness of their own, so they can be tested and replayed.
- `src/game`: scenes, rendering, input, sound and menus (Phaser).
- `src/data`: the content as data: quests, dialogue, items, recipes, the map. `tools/check` validates it.
- `tools/bot`: bots that play the game headless to check the story can be finished, the reading level and the frame rate.
- `tools/art`: the art pipeline that cuts, keys and packs the generated pictures into atlases (`art/src` to `public/assets`).
- `tools/music`: the music, written as code and rendered to audio.

## Make it your own

`src/data/personal.json` holds the hero's family and friends: names, a few lines each and the letters read in the
game. Here it is a stand-in. Dialogue uses tokens such as `{mum}` and `{hero}` filled from that file, and the
release copies it unbundled, so it can be edited without rebuilding.

## What is not here

The family's own words, the saved-game fixtures and the tests that read them, the project's working notes and
the full-size art masters (`art/masters/`).
