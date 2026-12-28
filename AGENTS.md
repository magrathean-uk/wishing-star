# Amelia and the Wishing Star

A cosy quest game for the browser, made as a Christmas 2026 present and played by children on tablets and keyboards. It is TypeScript built with Vite: Three.js draws the 3D view that players start in, Phaser 4 draws the menus and the classic 2D view, and both use the same rules and the same saves. This repository is public.

## Layout

| Path | Holds |
|---|---|
| `src/core` | The rules: quests, items, fights, farming, saving. Plain TypeScript that runs without a browser. |
| `src/data` | The content: quests, dialogue, items, recipes, strings, letters. `src/data/map/*.json` is generated. |
| `src/game` | What the player sees and touches. `three/` is the 3D view, `world/` and `scenes/World.ts` the classic view, `ui/` the menus, `meet/` the shared meadow, `save.ts`, `saves/` and `net.ts` browser saves and sync. |
| `tools/release` | The release builder, the players server (`server.js`, `room.js`) and the Windows home server (`play-server.ps1`). |
| `tools/check` | Checks without a browser: data, reading level, map, solver. |
| `tools/bot` | Checks that drive a real browser. |
| `tools/map`, `tools/art`, `tools/music`, `tools/hd` | Generators for maps, pictures and music, and the picture quality score. |
| `tests` | Vitest suites. Nothing outside this folder is collected. |

A checkout is about 740 MB, nearly all of it pictures in `art/` and `public/`. Search in `src`, `tools`, `tests` and `docs`.

## Commands

Use Node 24 or 26. Vitest does not accept 25, and the GitHub checks run on 26. `npm run release` on a Mac needs a Node with the `--build-sea` option.

```sh
npm ci --ignore-scripts
npm run dev                          # http://127.0.0.1:5173, add ?view=2d for the classic view
npm run typecheck
npm run lint                         # Biome, formatting included; npm run format repairs it
npm run check                        # quests, items, letters, maps and pictures refer to things that exist
npm run hd:check                     # after any change to pictures: their quality against the list of known exceptions
npx vitest run tests/save.test.ts    # one suite
npm test -- --maxWorkers=2 --testTimeout=60000 --exclude tests/release-preserves-data.test.ts --exclude tests/home-copy-ps1.test.ts
```

The first excluded suite builds a release in a temporary folder and signs a program on a Mac. The second needs PowerShell (`pwsh`) and skips itself without it. Neither touches a real release. Run them one by one when you change `tools/release`, and say so when one was skipped.

Which suites belong to a change: search `tests` for the name of the module you changed. Saving is covered by the suites with `save`, `home`, `restore` and `hosted` in their names, the servers by `players-server`, `room-server`, `home-copy-server` and `home-copy-ps1`, the meadow by `meet`, touch and menus by `touch`, `tap`, `bag` and `menu`.

The game is built in three editions, and a change to loading, saving or the title can break one of them alone. In this order: the game at home, the class game with sign-in, and the public guest game:

```sh
npm run build -- --outDir dist/home
VITE_REQUIRE_PLAYERS=1 VITE_GUEST_LINK=1 npm run build -- --outDir dist/roster
npm run build:guest                  # dist/play, must hold no personal.json and no sw.js
```

`.github/workflows/checks.yml` is the gate for a pull request. Where it differs from this file, the workflow is right.

Run these as well when they fit the change:

- Quest steps, items, prices or rules: `npm run solve` plays the story to its end through the rules. A change of wording alone does not need it.
- Words that a player reads: `node tools/check/reading.ts`.
- Maps: `node tools/check/mapgate.ts`.
- Anything that needs a browser: `npm run build` (the home edition, in `dist`), then `npm run smoke -- --only chromium`, which goes from the title through the first scenes and every menu. For touch in 3D, `npm run build:3d`, then `npm run touch:3d`. For the rest there are scripts in [docs/reliability.md](docs/reliability.md#repeating-the-checks); each says at its top what it proves. Run one browser check at a time, because they measure frame times and share ports.
- `tools/art/cast-finish.test.ts` and `tools/art/cast-performance/import.test.ts` use Node's own test runner: `node --test <file>`. No other command runs them.

`npm run verify` cannot pass in this copy. It needs the motion measurements, a release built from the same commit and a soak report, which are not published, so its failure says nothing about your change. Run the commands above that fit it instead.

## What must stay true

**Saves.** A lost save is a child's lost game.

- An older save must always load. `SAVE_VERSION` and `CONTENT_STAMP` are in `src/core/state.ts`, the migrations in `src/core/save.ts`.
- A save stores the number of the quest step. Adding, removing or reordering steps needs a new content stamp and a step map in `restep`, or old games resume at the wrong place. Ask the owner before you raise the stamp.
- Storage keys keep their names. The prefixes are `ws_` at home, `ws_guest_` for guests, `ws_pl_<id>` for a class player, `ws_3d_` and `ws_visit_<id>_` for the offline 3D demo (`npm run dev:3d`, docs/3d-preview.md). Code for one prefix never reads or writes the keys of another.
- Never decide from a counter alone which of two saves is newer. `src/game/saves/lineage.ts` is the one place that decides it. It follows the parent of each revision, because two devices can count to the same number.
- Do not overwrite or delete a copy that cannot be read. It is kept aside, and a failed save is reported to the player as failed.
- An empty answer from the server means that there is no save. Any error must stay an error, or the game offers a child a new game over the old one.

**Rules.** `src/core` uses no Phaser, no DOM, no wall clock and no `Math.random`; random numbers come from the seed in the save. The solver, the bots and the tests depend on replaying it exactly.

**Both views and both ways to play.** A change to input, menus or feedback has to work in 3D and in Classic, with keys and by touch. On a touch screen, texts name the buttons and never a key. The game must still start in Classic when WebGL 2 is missing.

**Words.** Players are about seven. Use short sentences, plain words and digits. Nothing in the game punishes: there is no game over, and a quest must never become impossible to finish.

**Servers.**

- `server.js`, `room.js` and `play-server.ps1` use no packages, because they are copied to machines where nothing is installed. The machine may run an older Node than yours: keep them working on Node 20.
- `server.js` must contain the text `require('./room.js')` exactly once. The release builder replaces it to make one program.
- The home API exists in both `server.js` and `play-server.ps1`. Change both, and both suites: `tests/home-copy-server.test.ts` and `tests/home-copy-ps1.test.ts`.
- Room messages are read by clients and servers of different ages. A new field has to be optional on both sides.

**Privacy.** Children use this, and everything committed here is public.

- `src/data/personal.json` holds the real names, letters and notes: the owner made them public on 24 December 2026. Change them only when the owner asks. No other private matter goes into a commit, a test, a screenshot or an issue: no surnames or addresses, no photographs, saves, passwords or server data.
- The guest build has the words of `src/data/personal.json` in its bundle, holds no `personal.json` file and sends nothing to a players server.

**Generated files.** Edit the source and run the generator, or the next run loses your change.

- The maps in `src/data/map` come from `tools/map`: the island from `island.ts`, the rooms from `interiors.ts`, both written by `npm run map`. After every change to the island, however small, run `npm run map`, then `node tools/map/railway.ts` for the train line and `npm run ground` for the painted ground of the classic view.
- The atlases and pictures in `public/assets` are cut and packed from `art/src` by the scripts in `tools/art`. Each script says at its top what it reads and writes.

## Ask the owner first

- Merging a pull request. `main` accepts changes only through one, with the checks passed, and a merge publishes: when the checks on `main` pass, the workflow puts the hosted game out as a prerelease named `game-...`, which the server can install by itself. Treat a merge as a deployment to the children.
- `npm run release`: it rebuilds `release/`, the folder that the family plays from. Its `data/` folder and an edited `game/personal.json` survive; nothing else does.
- `npm run art` (`tools/art/gen.ts`): it asks an image model for new pictures and spends an image quota. The other scripts in `tools/art` only cut and pack pictures that exist.
- Any other deployment, tag or GitHub release.
- Changes to the save format (a new `SAVE_VERSION`, `CONTENT_STAMP` or storage key), the room messages, the sign-in or the chat rules.
- New story text or letters (correcting or shortening a line is fine), and changes to the names or notes in `src/data/personal.json`.
- New dependencies.

## Where to look

- [docs/development.md](docs/development.md): builds, keys and layout for people.
- [docs/reliability.md](docs/reliability.md): browser checks, their results, and which play suggestions were declined and why. Read it before you raise one again.
- [docs/3d-preview.md](docs/3d-preview.md) and [docs/3d-art.md](docs/3d-art.md): the 3D view, the demo and the cast.
- [README_FOR_DAD.md](README_FOR_DAD.md): the guide for the person who hosts the game. Change it when a button, key, file or message that it names changes.
- `docs/adventure-camera`: the original proposal for the follow camera, not a description of it.
- Comments also cite `docs/PHASE2.md`, `docs/GAME_DESIGN.md` and `PEOPLE.md`. They are not in this copy, so go by the code.

## Done means

- The type check, lint, `npm run check` and the affected suites pass, and you say which checks ran and which did not.
- A fixed fault has a test that fails without the fix.
- A change to saving was tried with an older save, two tabs and a full browser store, in tests or in a browser.
- The guides still describe what the game does.
