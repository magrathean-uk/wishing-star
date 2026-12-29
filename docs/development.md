# Development and controls

## Development

Use this repository for game changes. [AGENTS.md](../AGENTS.md) lists the checks for each kind of change and what must stay true. Keep the example names and letters in the tracked files.
Personalise a separate local build and leave saved games, personal messages and server data out of commits.
See [recovery checks and release criteria](reliability.md) for reproducible browser checks, coverage and open work.
Run `npm run typecheck`, `npm run check` and `npm run hd:check` alongside the unit tests.
For browser-only testing without the packaging or PowerShell checks, use
`npm test -- --maxWorkers=2 --testTimeout=60000 --exclude tests/release-preserves-data.test.ts --exclude tests/home-copy-ps1.test.ts`.

The server suites start `tools/release/server.js` with the Node that runs the tests. Set `WS_TEST_NODE` to the path of another Node program to test the server with that one; the server must work on Node 20.

The normal game uses a 3D view with the original story slots and player services. The camera follows the hero from behind; **V** or **Pause → Camera** switches to Overhead. Open the same address with `?view=2d` to check the classic renderer. See [3D controls and checks](3d-preview.md) for comparing saves between builds and trying short visits in a separate offline demo.

## Public and class builds

The guest game lives under `play/` alongside the class game. It uses the example cast and messages. Guest slots and settings use the `ws_guest_` prefix. A class entry uses the existing player service. Keep the two addresses stable when upgrading.

```sh
VITE_REQUIRE_PLAYERS=1 VITE_GUEST_LINK=1 npm run build -- --outDir dist/roster
npm run build:guest
npm run check:guest
npm run check:guest -- --webkit --touch
```

The checks serve both folders in an isolated browser with a synthetic class list. They start a new adventure in 3D and continue in 2D. Use `npm run check:guest -- --software` on a CPU-only Chromium worker to check automatic Classic mode from entry through reload. On a public deployment, pass `--site https://magrathean.uk/game/` to run the read-only check with a fresh profile. The live check allows the site's CDN scripts, blocks analytics and writes, and fails if the guest game requests class data. It skips screenshots of the real player list.

Use separate output directories. The default guest build includes its own artwork. Set `VITE_SHARED_ART=1` only when the same shared pictures are available at `../assets/` and the host has verified their contents. Keep the guest catalogues and JavaScript in `play/assets/`. Keep all server data, login details, player saves and private letters outside the public files. The class server handles access to personalised text.

### Automated hosted builds

Public checks package both editions on pull requests. Only a push to `magrathean-uk/wishing-star` on `main` can publish, after Game checks and Dependency review pass. A separate job without a checkout verifies the build digest and publishes `game.tar` as a prerelease tagged `game-<run ID>-<attempt>`. The successful publish job name records the SHA-256 digest independently of the download. No server credentials are needed in Actions.

Two more jobs run on pull requests. **Open the game** builds the class and guest editions and runs `npm run check:guest -- --software` on them in Chromium. **Play the story** runs `npm run solve` when `src/core`, `src/data` or `tools/check` changes. Neither is a required check and publishing does not wait for them, so look at both before merging.

Every build names its commit in the page: `curl -s <address of the game> | grep -o 'star-build" content="[^"]*'` prints it, and `__game.build` shows it in the browser console. A build from changed files ends in `-dirty`.

To reproduce locally, build the class edition as above, then run `VITE_SHARED_ART=1 npm run build:guest` and `python3 tools/release/hosted.py` (Python 3.11+). The archive contains only the two Node scripts and browser files. It shares classic bitmaps under `game/assets/` and retains separate indexes and bundles under `game/play/`. The host supplies its own seed and personal text. Only public assets belong in this repository or its build output.

## Play it

Use Node.js 24.x or 26.x. The locked test runner excludes Node.js 25. `npm run release` on a Mac needs a Node that has the `--build-sea` option; the script stops at once and says so if yours does not.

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
| V | Switch between the follow camera and Overhead (3D) |
| C | Photo mode (3D) |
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
| `node tools/art/hd-trial.ts <folder>` | Compare smaller files for the HD scenery in a folder outside the checkout. The game keeps its pictures. |
| `npm test` | Unit tests (Vitest) |
| `npm run lint` | Lint and format check (Biome) |
| `npm run verify` | Private release acceptance includes a separate design checklist and packaging. For this source copy use the [public checks](reliability.md#repeating-the-checks). |
| `npm run release` | A double-click release folder with a small local server that keeps a second copy of the saves on disk (see [README_FOR_DAD.md](../README_FOR_DAD.md)) |

## How it is laid out

- `src/core`: the game rules as plain TypeScript, with no Phaser, no DOM and no clock or randomness of their own, so they can be tested and replayed.
- `src/game`: scenes, input, sound, saving and menus. Phaser runs the menus and the classic view. The 3D view is in `src/game/three` (Three.js) and the shared meadow in `src/game/meet`.
- `src/data`: the content as data: quests, dialogue, items, recipes, the map. `tools/check` validates it.
- `tools/bot`: bots that play the game headless to check the story can be finished, the reading level and the frame rate.
- `tools/map`: builds the maps in `src/data/map` and bakes the painted ground. Edit these sources, not the JSON.
- `tools/release`: the release builder, the players server and room, and the Windows home server.
- `tools/preview`: the single-file and iPad demo builds.
- `tools/art`: the art pipeline that cuts, keys and packs the generated pictures into atlases (`art/src` to `public/assets`).
- `tools/music` builds sound effects and checks playback. The score lives in `src/game/music.ts`. The offline `render.ts` tool renders the fallback synth. Use `browser-check.ts` for sampled playback.
- `src/game/instrumentIndex.json` describes the matching `instruments.mp3`. Each start and length counts samples at 48 kHz. Loop offsets are relative to the start of a take, with zero for both on a one-shot recording. The measured fundamental in Hz sets the playback rate. Sustained notes have a crossfade at the join and matching audio past it to handle small differences in decoder padding.

## Make it your own

`src/data/personal.json` holds the hero's family and friends: names, a few lines each and the letters read in the
game. These words are public: the repository shows them, and the guest game carries them in its bundle. Copy the file
to `src/data/personal.local.json` for words of your own. Git ignores that copy, and the development server and the
default build use it when it exists. The guest build always uses the tracked file. In players mode the server gives its
`personal.json` to the main player and to the open guest; the class players see neutral notes. Dialogue uses tokens
such as `{mum}` and `{hero}` filled from that file, and the release copies it unbundled, so it can be edited without
rebuilding.

## What is not here

The family's own words, the saved-game fixtures and the tests that read them, the project's working notes and
the full-size art masters (`art/masters/`).
