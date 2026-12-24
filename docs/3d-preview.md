# Play the island in 3D

Use a laptop or a tablet in landscape with WebGL 2. Chrome on a laptop is the simplest way to start. The game keeps the small-screen help card for phones.

## Play the original story

Run `npm run dev` for [local development](http://127.0.0.1:5173/) or `npm run build` followed by `npm run preview` for [the production bundle](http://127.0.0.1:4173/). Both use the normal title, story, personal messages, save slots and configured player service. **Play together** appears on a players server. The shared meadow, races, swings, chat and Keepy Uppy use the original room server. The meadow is a temporary visit and cannot write story progress.

Open the same address with `?view=2d` to play with the original drawings. Both renderers use the same save format and browser keys. The full game chooses Classic if the browser reports a known software renderer, or if WebGL 2, the 3D code or essential title artwork is unavailable. Use `?view=3d` to try 3D even on software graphics. The separate demo only contains 3D artwork.

### Bring a save with you

1. Use the same browser profile, player and address, including the port. On the home copy, choose **Play** beside the hero’s name and day. Select your saved game if a list appears. On a players server, sign in and choose **Continue**.
2. For a different address, open **Options → Saved games** in the old game. Use **Keep a copy** to export the slot. At the new address, use **Put a copy back**, choose a free slot and continue from it. Keep the exported file until you have verified the result.
3. The offline demo can import the same file through **Options → Saved games**. Choose an empty slot on the title screen. To bring your changes back, save in the demo, use **Keep a copy** again and import that new file in the original game. The demo keeps a separate set of slots.
4. On a hosted or home server, check [the host guide](../README_FOR_DAD.md) before switching browser or device. Use the normal game at the server address.

## Try the separate demo

With Node.js 24.x or 26.x installed, run `npm ci` at the repository root. Keep using the same address and browser for a playthrough.

| For | Command | Where to play |
| --- | --- | --- |
| Editing | `npm run dev:3d` | [Development server](http://127.0.0.1:5183/) |
| Local preview | `npm run build:3d` then `npm run preview:3d` | [Preview server](http://127.0.0.1:4183/) |
| Offline play | `npm run file:3d` | Open `dist-3d-file/Amelia-3D.html` in Chrome |

The standalone HTML contains the game, art, fonts, music and licence notices. It needs no installation on the machine where you play. Browsers handle local files differently. Keep the file in place and use the same browser profile. If a browser blocks storage for local files, use the preview server. The server build in `dist-3d/` needs HTTP.

The demo uses built-in text and local saves. It runs without a players server, cloud sync, home-copy server or hosted asset worker. See [recovery and device checks](reliability.md) for release status.

## Play on an iPad

1. Put the Mac and iPad on the same trusted home Wi-Fi. On the Mac, run `npm run ipad:3d`. If you have the built folder, skip the build. The Mac needs Node.js.
2. Open **Play on iPad.command** in `dist-3d-ipad`. Scan the QR code with the iPad camera or type the address in Safari. A QR code appears if `qrencode` is installed on the Mac. Turn the iPad sideways.
3. Pick **Play** for a new adventure or **Explore the island → Mend the bridge** for a quick walk. The Mac serves the preview and the local assets listed by that build. Your player on the website remains separate. Keep using the same Mac address, port and Safari profile for saved progress. Use **Options → Saved games → Keep a copy** before changing networks.
4. Press Control-C in the Mac window when finished. The link closes. Each launch gives you a new link.

To check speed on the iPad, close the play launcher and open **Check iPad speed.command**. Scan the new code. Choose **Quick check** for five scenes or **Full check** for eight island visits and all nine activities. Keep Safari in front. The check uses temporary in-memory saves. Take a screenshot to keep the results.

### Pre-render the starting photos

On a Mac with Playwright Chromium installed, run `npm run ipad:3d -- --portraits`. To use an existing Chrome installation run `THREE_BROWSER=chrome npm run ipad:3d -- --portraits`. You can include `--album /path/to/album` in the same command.

The build renders each starting hero with Mum in summer and winter. It checks that lossless compression preserves every pixel of the 1080 × 540 prints. The launcher serves the matching image when a game needs it. A different cast, another setting or a missing print uses the live photo studio. The studio build uses a new game and never opens a player’s save.

### Christmas concert

For a private copy with music, run `npm run ipad:3d -- --album /path/to/album` on the Mac. Give it a folder containing `Golden.mp3`, `Soda Pop.mp3` and `Takedown.mp3`. The [cue sheet](../src/core/concert.ts) matches the video edits. Keep the resulting `assets` folder beside the game. Use **Play on iPad.command** to serve it over home Wi-Fi. Opening the HTML as a local file skips the concert.

At the tree lighting, the band walks over, thanks your hero and unpacks the gear. The songs loop until you choose **Continue story**. Each song has a different lead, dance and light show. **Play with sound** turns the concert on if music is muted. Your usual setting returns on exit.

For another show after the ending, choose **Pause → HUNTR/X concert** while standing still. In the demo you can start at **Explore the island → The Great Tree**. **Back to game** leaves you where you were. With a keyboard, press M for sound, P for pause, Space for the next song, Left for the previous song and X to leave. The ordinary build and the speed test contain no recordings.

## Start a game in the demo

**Play** opens the story. Choose a hero, watch the opening at the tree, then talk to the family in the cottage. **Explore the island** opens 24 short visits. Choose **More places** for the second page. Use the arrows or move the pointer to preview each stop. Press Space, click the picture or tap a destination to go there. Each starts with the equipment and quest state for that part of the game. Pause and choose **Restart this visit** to repeat it. **Mini-games** opens practice rounds that remember their own scores.

For a quick tour, open [Mend the bridge](http://127.0.0.1:4183/?visit=bridge), press Space to repair the crossing and walk up over it. Try [Go fishing](http://127.0.0.1:4183/?visit=fishing), cast with Space and wait for **Catch** before pressing Space again. Then try [a train ride](http://127.0.0.1:4183/?visit=train) or [the secret cave](http://127.0.0.1:4183/?visit=falls). These links use the preview server. The same choices appear on the offline title screen.

| Menu | Values for `?visit=` |
| --- | --- |
| Explore the island | `bridge`, `forest`, `train`, `square`, `home`, `fishing`, `build`, `falls`, `mine`, `playground`, `cavern`, `hall` |
| More places | `lighthouse`, `greenhouse`, `school`, `cafe`, `lookout`, `workshop`, `trail`, `crater`, `treehouse`, `mill`, `treasure`, `fireworks` |
| Mini-games | `keepy`, `puddles`, `hide`, `race`, `claw`, `snowball`, `minecart`, `targets` |

Try [the greenhouse](http://127.0.0.1:4183/?visit=greenhouse) to sow a sunflower. The seed grows at noon, about 21 seconds after you arrive. At [the King's garden](http://127.0.0.1:4183/?visit=fireworks), talk to him through the end of the conversation and look up. The fireworks play once. Restart the visit to see them again.

### Controls

The 3D story starts behind your hero. The camera follows you indoors, outdoors and on the train. Each mini-game has its own view so you can see your hero and what to aim for. In the race, hold forward through the bends. The school quiz shows your hero at a desk. Building, photo mode, the telescope and scripted scenes have their own framing.

Choose **Pause → Camera** to change the view, distance, automatic turns or drag speed. Switch on **Show FPS** to check performance during a walk. The view and movement preferences belong to this browser. Set `?camera=overhead` or `?camera=adventure` on a link to start in a particular view.

In **Play together**, use the same two thumbs to walk and turn. Tap **View** or press V to switch your own camera. Everyone else keeps their view. At the race start the camera lines up with the course. Hold forward to run towards the finish.

| To | Use |
| --- | --- |
| Walk | Arrows, WASD, tap a reachable point, or drag on the left. A short drag walks slowly |
| Look around | Drag on the right while walking with your left thumb, or drag with the mouse |
| Switch between Behind hero and Overhead | V during a walk or **Pause → Camera** |
| Interact | Space, Enter, the big action button or click the person or object |
| Go back or shoot | X or right-click. Hold X to skip a story scene when prompted |
| Turn in steps | The compass arrows, `[` and `]`, or comma and full stop. Directions follow the view |
| Zoom | Mouse wheel or `+` and `-`. Press `0` or tap the compass needle to reset the view |
| Open the bag, quest list, map or journal | E, Q, M or K. Use the arrows or tap the map to move its lens |
| Build at home | B. Choose an item, move the outline, R to turn and Space to place |
| Get a hint, pause or toggle full screen | H, P or Esc, F |
| Take a photograph | C or **Pause → Photo mode** |

Photo mode freezes the scene. Drag or use arrows to turn the camera. Use WASD to pan and the wheel, pinch or zoom buttons to move closer. Press **1** to frame the hero, **0** to reset and **H** to hide the controls. **Save photo**, Enter or Space makes a 1920 × 1080 PNG without the HUD. C or Esc returns to the game. The story album is separate.

### Fix things and use the bag

Walk to the star or tap the job. Choose **Fix** or **Build** when you reach it. The game takes just the supplies it needs from what you carry. You can keep your current tool in your hand. **See list** tells you how many more to collect. If the bag is already open at the job, use its green button or press B.

Tap an item and then its destination, or drag it between spaces. You can do this with the bottom buttons and an open chest too. The red pin stops a stack from moving until you unpin it. Use **Store** or **Take** for quick transfers.

Chests gain a second shelf at three shards and a third at six. Pick a stack, turn the page with the arrows or Page Up and Page Down, then pick its new spot. The same page controls work in the pouch.

### Ride the minecart

On the second level, follow the star to the gap in the rails. Bring six cobblestone. After **Fix**, the button changes to **Ride**. Tap either side or swipe to move one lane. Look above your rider for rocks marked with a cross. Pick up the lanterns to see further in the tunnel. A clean ride finishes 20% faster than it starts. The stops on the first level and outside open as a shortcut after you earn the sixth shard.

### Follow a neighbour

Talk to the family in the cottage to get the map. When a neighbour has a **!**, start talking once and read on. If you have what they need, choose **Give** to hand it over or **Not now** to keep it. Walk through the middle of the doorway to go inside. Standing on the steps leaves you outside.

The arrow points to the destination or the next door. Look for a raised cross at the treasure spot and a tick where you have already dug. Once the Wishing Star shines, return to the tree for **Party again**. The replay leaves your progress and rewards alone.

These short walks and gestures are temporary. Loading an older save uses the same story steps and opening hours to put everyone in place. The Card Round counts the lost parcels you collect, even when your bag already holds boxes for a delivery.

### Picture quality

The game targets 60 FPS, aims to sustain 50 and tries to stay above 30 on iPads from 2022 onwards. Try **Pause → Camera → Show FPS** in a busy part of the island. The camera, simulation and controls work the same at each graphics setting.

A Mac with Apple graphics draws the world up to 2560 pixels wide and other computers up to 1920. Browsers enlarge the picture to the size of the window, so more pixels look sharper on a Retina screen. On a Mac the game gives those extra pixels up first, and takes them back last.

A computer without a touch screen needs two slow samples of about 3 seconds before the picture gets simpler, or one sample below 45 FPS. It returns after about 6 seconds of smooth play and then improves about every 3 seconds. If an improvement turns out to be too much, the next attempt waits twice as long. Tablets and the Intel UHD 620 keep the slower pace that is described below.

The tablet picture starts at up to 1280 × 720. Text and buttons have a separate resolution. When floating point colour buffers are available, a single pass smooths edges and sharpens fine detail as the picture scales. The concert can also smooth edges with multiple samples on supported tablets. Reduced motion keeps the stage camera still and turns off the bursts of stars, bubbles and light.

The game keeps nearby trees detailed. Distant trees and props use simpler shapes. If the frame rate stays below 56, the game brings the distance limit closer, updates shadows less often and simplifies the lighting on scenery before reducing resolution. A severe slowdown can trigger several changes at once. The game restores resolution first after sustained smooth play. A steady 30 Hz refresh on a tablet keeps its resolution. Characters retain their detailed faces and materials throughout.

Behind an open menu the world stands still, so it is drawn as the menu opens and then four times a second, or more often while the menu shows a moving figure. The frame rate behind a menu does not count for the resolution.

At a sustained 20 FPS the game can reduce the workload in about 0.65 seconds, even during the initial settling period. A single pause does not trigger this early adjustment. Ordinary recovery is gradual.

On tablets the game uses spare frames near an open door to prepare one room, upload furniture and resident models, and draw the view through its windows. The island stays available during a visit. On the way back, a nearby room can be reused until the player moves away. Entering early completes the room immediately. The game checks people, objects and quest state again on arrival.

The Intel UHD 620 starts with the cheaper scenery and a world up to 640 pixels wide. It can step down to 592 or 544 below 53 FPS and back up after 14 seconds of smooth play. The interface stays at the same size. Behind the hero, the water skips the extra reflection pass. Overhead keeps the mirror. Photos refresh shadows and restore full scenery detail.

The game prepares ground in the direction of travel on a background worker. If the worker is unavailable or the player jumps somewhere new, the main thread can build missing ground immediately. The class and guest games, the 3D server preview and the iPad launcher offer eight ASTC terrain textures to compatible browsers. The complete mipmaps take 9.78 MiB of texture data, compared with 38.98 MiB for the original RGBA images. File playback, unsupported browsers and failed texture requests use the original images.

After changing a terrain texture, run `npm run astc:3d` with Arm astcenc 5.7.1 on the path or set `ASTCENC` to its executable. Keep the generated KTX files and source checksums together.

### Check another device

Run `npm run file:3d -- --speed` to make `dist-3d-file/Island-speed.html`. Open that file in the target browser, choose **Quick check** or **Full check** and keep the window in front. The check runs muted and uses fresh practice games held in memory. It needs no server. It leaves the normal offline game alone.

Each route measures eight seconds after warming up. Compare the average and the slowest rolling second with the final scene width. A steadier frame rate can come from a smaller scene. The 95th percentile shows the time within which 95% of frames finished. Check the longest frame too. A long pause can hide behind a high average. The test uses automatic movement. Check touch gestures and longer sessions separately on the target device.

### Sound

The game goes quiet when the window loses focus or the tab is hidden. Returning to the game restores your chosen levels. On iPad, tap the game if Safari has interrupted audio.

On a fresh browser, restoring a save keeps any muted channels silent. Volume choices already made in this browser take priority.

Footsteps change with the floor and weather. Both views share [recorded effects](../art/src/foley/CREDITS.txt) in a 48 kHz mono MP3 at 128 kbps. The browser positions each effect in stereo. ZzFX handles cues during loading or if decoding fails. The regional music still changes as you explore.

The score in `src/game/music.ts` plays through 18 sampled instrument notes in `src/game/instruments.mp3`. The bank is 48 kHz mono at 192 kbps. The music player places chords and countermelodies slightly apart in stereo and keeps the melody and bass centred. If the bank is unavailable, the original synth plays the same score. The optional concert album has its own player.

Each place loads a 48 kHz stereo recording from `src/game/soundscapes/` at 160 kbps. The player blends the ends to hide the loop and releases the buffer when the area fades out. If the recording is unavailable, the original procedural ambience takes over.

Run `node tools/music/foley.ts --check` to verify the effects. This sprite was built with FFmpeg 7.1.5 on Debian Linux x86-64. The `FFMPEG` environment variable selects the executable. The check compares every decoded sample. Different decoder versions and architectures can round samples differently, so confirm checksum mismatches with the reference decoder before regenerating the sprite.

With the development server running, use `node tools/music/browser-check.ts` to check musical transitions and `node tools/music/ambience-check.ts` to check all regional recordings against the music through a silent browser output. Set `WS_BUNDLED_BROWSER=1` for Playwright's bundled Chromium.

### Saves

The normal game keeps the original `ws_` slots and settings. The demo story uses `ws_3d_` keys in browser storage. Each demo visit has its own `ws_visit_<id>_` keys. Sound settings are shared across the demo. A second tab cannot take over a visit already in progress. Deleting browser data removes local progress.

## Where changes belong

The [Adventure camera plan](adventure-camera/README.md) records the original design. The files below implement the current view.

- [The simulation](../src/core/step.ts) runs at 60 ticks per second. It owns movement, collision, combat, quests, inventories and saved state.
- [The entry point](../src/main.ts) selects the renderer before the first scene. Vite mode `three` builds the separate demo. [World3D](../src/game/three/World3D.ts) converts input, drives the simulation and passes its events to the scene. [Stage](../src/game/three/stage.ts) draws the 3D world beneath the transparent Phaser interface.
- [Ghosts](../src/game/three/veil.ts) decides what stands between the camera and the hero. Behind the hero, a thing that hides at least 2 of 12 points on her becomes see-through as a whole. A post takes its cap, lantern and ropes with it. It keeps its shadow and it still blocks the way. A house that the camera is inside goes completely, in [houseView](../src/game/three/houseView.ts). The overhead view cuts openings into trees and roofs instead, and uses ghosts for the bridges.
- [The camera](../src/game/three/camera.ts) chooses the shot and projects action hints and quest goals. [Follow](../src/game/three/follow.ts) manages the third-person view, camera-relative movement and obstructions. The [mini-games](../src/game/three/arcade/index.ts) frame the player and their targets independently. [Pointer picking](../src/game/three/pointer.ts) uses the same land height as the models. Manual movement cancels an active route.
- [Screen](../src/game/three/screen.ts) reuses a WebGL context for the title, hero picker and island. It fits the display to the HUD and uses a smaller render target on touch devices. The system reduced-motion preference limits camera movements and effects.
- [Source artwork and regeneration](3d-art.md) covers the eight generated textures, model portraits, stickers and map. The demo build copies only the app icons, manifest and brand from `public`.
- [The standalone builder](../tools/preview/file.ts) assembles the local HTML in memory. It shares the game entry and writes only the disposable preview file.

## Check a change

Run `npm run typecheck`, `npm run check`, `npm run hd:check` and `npm run lint`. See [development](development.md) for the public test suite. The focused tests and browser checks run from the repository root.

### Verify an old save

Use the normal build in a disposable output folder. The compatibility bot uses local test profiles. It starts with a save made in the 2D view, resumes and saves it in 3D, checks it in 2D, then tests export and import. Pass `--before /path/to/earlier/dist` for an independent older build, and `--late /path/to/synthetic-save.json` to exercise another point in the story. It checks that the unrelated slots and preview keys survive. Chromium also tests startup with the 3D code, portraits, WebGL 2 or all WebGL disabled. It checks the original view can still open the save.

Run `npm run file:3d` and add `--file` to the compatibility command to check downloads and uploads between the earlier game and the offline demo. The test blocks the network while playing the local file, moves the hero and loads the changed copy in a fresh profile of the earlier game.

Use `--history` to exercise older layouts. The bot adapts a fresh 2D slot to the version 1, 2 and 3 formats and checks each restored field before the first tick. With `--matrix` it also compares 24 test saves across all playable heroes. Each load uses a new browser profile. The bot serves only local files and synthetic player details.

```sh
npm run build -- --outDir test-results/compat-game
npm run compat:3d -- --dist test-results/compat-game
npm run compat:3d -- --dist test-results/compat-game --webkit
npm run compat:3d -- --dist test-results/compat-game --matrix
npm run file:3d
npm run compat:3d -- --dist test-results/compat-game --file
node tools/bot/meet.ts --dist test-results/compat-game --shared-seat --restart-room --require-reconnect
```

### Verify the demo

```sh
npx vitest run tests/npc-*.test.ts tests/guests.test.ts tests/parcel-quests.test.ts tests/quest-planner.test.ts tests/import-volume.test.ts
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
| `npm run forts:3d` | Hide and reappear as Bing at all four forts, including a friend joining a built fort |
| `npm run menus:3d` | Equipment, the map, stickers, item previews, character swaps and texture disposal |
| `npm run photo:3d` | Freeze, orbit, reset, PNG downloads and return to play |
| `npm run duels:3d` | Play both boss fights using the normal controls |
| `npm run games:3d` | Use keyboard input to finish and save all eight practice games |
| `npm run games:3d -- --touch` | Drive the touch stick and action buttons through all eight rounds in Chromium |
| `npm run tour:3d -- --full` | Jump to interiors and outdoor locations for a visual audit |
| `npm run scenes:3d` | Exercise the short scripted scenes with prepared story states |
| `npm run ending:3d` | Create a late save, load it through the title and play through the finale and credits |
| `npm run story:3d -- --all --winter --every 3` | Sample the renderer during a full winter solver route through all quests |
| `npm run story:3d -- --all --winter --touch --webkit --every 24` | Check the same route at a tablet viewport and pixel density in WebKit |
| `npm run perf:3d -- --webkit --touch --width 1180 --height 820 --seconds 20 --only forest,square,falls,train,trail,build --walk` | Check a landscape tablet viewport, including the waterfall and train ride |
| `npm run perf:3d -- --width 1920 --seconds 15 --walk --restore` | Walk across the forest and measure frame times, intervals over 25 ms, changes in resolution and recovery from a lost WebGL context |

For a shorter visual check, use `npm run tour:3d -- --only green_in,cafe_in,lamp_in`. You can pass area IDs or named landmarks such as `waterfall`.

Run performance checks alone. The story solver can heal, skip scenes and resolve skill challenges, so keep the separate real-input checks. Add `--webkit` to the touch, forts, tour, photo, menus, duels or games checks to use Playwright WebKit after installing it with `npx playwright install webkit`. A simulated touch screen on a Mac cannot establish performance or memory limits on a physical iPad.
