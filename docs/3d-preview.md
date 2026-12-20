# Play the island in 3D

Use a laptop or a tablet in landscape with WebGL 2. Chrome on a laptop is the simplest way to start. The game keeps the small-screen help card for phones.

## Choose one way to play

With Node.js 24.x or 26.x installed, run `npm ci` at the repository root. Keep using the same address and browser for a playthrough.

| For | Command | Where to play |
| --- | --- | --- |
| Editing | `npm run dev:3d` | [Development server](http://127.0.0.1:5183/) |
| Local preview | `npm run build:3d` then `npm run preview:3d` | [Preview server](http://127.0.0.1:4183/) |
| Offline play | `npm run file:3d` | Open `dist-3d-file/Amelia-3D.html` in Chrome |

The standalone HTML contains the game, art, fonts, music and licence notices. It needs no installation on the machine where you play. Browsers handle local files differently. Keep the file in place and use the same browser profile. If a browser blocks storage for local files, use the preview server. The server build in `dist-3d/` needs HTTP.

The preview runs locally with the built-in story text. There is no players server, cloud sync, home-copy server or hosted asset worker. The classic game still uses `npm run dev` and `npm run build`. Its release and device checks are tracked [separately](reliability.md).

## Start a game

**Play** opens the story. Choose a hero, watch the opening at the tree, then talk to the family in the cottage. **Explore the island** opens 24 short visits. Choose **More places** for the second page. Use the arrows or move the pointer to preview each stop. Press Space, click the picture or tap a destination to go there. Each starts with the equipment and quest state for that part of the game. Pause and choose **Restart this visit** to repeat it. **Mini-games** opens practice rounds that remember their own scores.

For a quick tour, open [Mend the bridge](http://127.0.0.1:4183/?visit=bridge), press Space to repair the crossing and walk up over it. Try [Go fishing](http://127.0.0.1:4183/?visit=fishing), cast with Space and wait for **Catch** before pressing Space again. Then try [a train ride](http://127.0.0.1:4183/?visit=train) or [the secret cave](http://127.0.0.1:4183/?visit=falls). These links use the preview server. The same choices appear on the offline title screen.

| Menu | Values for `?visit=` |
| --- | --- |
| Explore the island | `bridge`, `forest`, `train`, `square`, `home`, `fishing`, `build`, `falls`, `mine`, `playground`, `cavern`, `hall` |
| More places | `lighthouse`, `greenhouse`, `school`, `cafe`, `lookout`, `workshop`, `trail`, `crater`, `treehouse`, `mill`, `treasure`, `fireworks` |
| Mini-games | `keepy`, `puddles`, `hide`, `race`, `claw`, `snowball`, `minecart`, `targets` |

Try [the greenhouse](http://127.0.0.1:4183/?visit=greenhouse) to sow a sunflower. The seed grows at noon, about 21 seconds after you arrive. At [the King's garden](http://127.0.0.1:4183/?visit=fireworks), talk to him through the end of the conversation and look up. The fireworks play once. Restart the visit to see them again.

### Controls

| To | Use |
| --- | --- |
| Walk | Arrows, WASD, click a reachable point, or drag the stick on the left |
| Interact | Space, Enter, the big action button or click the person or object |
| Go back or shoot | X or right-click. Hold X to skip a story scene when prompted |
| Turn outdoors | The compass arrows, `[` and `]`, or comma and full stop. Directions follow the view |
| Zoom | Mouse wheel or `+` and `-`. Press `0` or tap the compass needle to reset the view |
| Open the bag, quest list, map or journal | E, Q, M or K. Use the arrows or tap the map to move its lens |
| Build at home | B. Choose an item, move the outline, R to turn and Space to place |
| Get a hint, pause or toggle full screen | H, P or Esc, F |
| Take a photograph | C or **Pause → Photo mode** |

Photo mode freezes the scene. Drag or use arrows to turn the camera. Use WASD to pan and the wheel, pinch or zoom buttons to move closer. Press **1** to frame the hero, **0** to reset and **H** to hide the controls. **Save photo**, Enter or Space makes a 1920 × 1080 PNG without the HUD. C or Esc returns to the game. The story album is separate.

### Saves

The story uses `ws_3d_` keys in browser storage. Visits have individual `ws_visit_<id>_` keys. Sound settings are shared across the 3D title and visits. The original game uses its existing keys. A second tab cannot take over a visit already in progress. Changing between local file, preview and development addresses can show different saves. Deleting browser data removes local progress.

## Where changes belong

- [The simulation](../src/core/step.ts) runs at 60 ticks per second. It owns movement, collision, combat, quests, inventories and saved state.
- [The entry point](../src/main.ts) selects the renderer with Vite mode `three`. [World3D](../src/game/three/World3D.ts) converts input, drives the simulation and passes its events to the scene. [Stage](../src/game/three/stage.ts) draws the 3D world beneath the transparent Phaser interface.
- [The camera](../src/game/three/camera.ts) projects action hints and quest goals. [Pointer picking](../src/game/three/pointer.ts) uses the same land height as the models. Manual movement cancels an active route.
- [Screen](../src/game/three/screen.ts) reuses a WebGL context for the title, hero picker and island. It fits the display to the HUD and uses a smaller render target on touch devices. The system reduced-motion preference limits camera movements and effects.
- [Source artwork and regeneration](3d-art.md) covers the eight generated textures, model portraits, stickers and map. The 3D build copies only the app icons, manifest and brand from `public`.
- [The standalone builder](../tools/preview/file.ts) assembles the local HTML in memory. It shares the game entry and writes only the disposable preview file.

## Check a change

Run `npm run typecheck`, `npm run check`, `npm run hd:check` and `npm run lint`. See [development](development.md) for the public test suite. The focused tests and browser checks run from the repository root.

```sh
npx vitest run tests/three*.test.ts --maxWorkers=2 --testTimeout=60000
npm run build:3d
export THREE_BROWSER=chrome
npm run smoke:3d -- --full
npm run file:3d
npm run smoke:3d -- --full --file
```

The smoke check walks the bridge, reloads a save, exercises the camera, visits interiors, rides the train and starts a fresh story. It uses a disposable browser profile. The file check disables network access and reports any external requests. Screenshots and measurements go under `test-results/three/`.

| Command | Coverage |
| --- | --- |
| `npm run explore:3d` | Match the picture to each of the 12 new places and perform its first action using the keyboard |
| `npm run click:3d` | Mouse navigation, picking, actions and menus |
| `npm run touch:3d -- --games` | Tablet layout, touch navigation, action prompts and practice rounds |
| `npm run menus:3d` | Equipment, the map, stickers, item previews, character swaps and texture disposal |
| `npm run photo:3d` | Freeze, orbit, reset, PNG downloads and return to play |
| `npm run duels:3d` | Play both boss fights using the normal controls |
| `npm run games:3d` | Use keyboard input to finish and save all eight practice games |
| `npm run tour:3d -- --full` | Jump to interiors and outdoor locations for a visual audit |
| `npm run scenes:3d` | Exercise the short scripted scenes with prepared story states |
| `npm run ending:3d` | Create a late save, load it through the title and play through the finale and credits |
| `npm run story:3d -- --all --winter --every 3` | Sample the renderer during a full winter solver route through all quests |
| `npm run perf:3d -- --width 1920 --seconds 15 --restore` | Measure frame times and recovery from a lost WebGL context |

For a shorter visual check, use `npm run tour:3d -- --only green_in,cafe_in,lamp_in`. You can pass area IDs or named landmarks such as `waterfall`.

Run performance checks alone. The story solver can heal, skip scenes and resolve skill challenges, so keep the separate real-input checks. Add `--webkit` to the touch, tour, photo, menus, duels or games checks to use Playwright WebKit after installing it with `npx playwright install webkit`. A simulated touch screen on a Mac cannot establish performance or memory limits on a physical iPad.
