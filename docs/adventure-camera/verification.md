# Verification and rollout

[Plan](README.md) · [Controls](controls.md) · [Rendering](rendering.md) · [Places](places.md)

**Original proposal · 21 December 2026.** This test plan was written before the follow camera shipped. For the camera as it is now, see [Play the island in 3D](../3d-preview.md).

The plan as written: first finish the current release, accept the story and artwork, resolve outstanding save or control faults and record a known-good build. Agree which physical devices must support Adventure. Keep Overhead and Classic available throughout.

## Establish the comparison

Create a branch from the accepted version. Keep the first switch inside the separate [practice build](../../src/game/viewMode.ts). A proposed URL like `?visit=bridge&camera=follow` would let a tester repeat one trip. Keep unrecognised values on the existing view. Ignore this trial parameter in normal, guest and class builds. The existing `?view=2d` and `?view=3d` select a renderer in the full game. Changing from Adventure to Overhead should stay in the current 3D scene.

Prepare disposable profiles for a new game, a winter crossing with companions, the final dungeon and the tree just before and after the last shard. Record build ID, save fixture, map, hero, time of day, weather, input trace, browser, device, power mode, viewport, pixel ratio and actual drawing size. Capture the same turns in the accepted Overhead build, the new branch in Overhead and then Adventure. Compare the first two for regressions before judging the third.

Use two kinds of comparison. For geometry and timing, follow the same path with the same world headings. For usability, repeat the same task and let the player choose the path. At the bridge, record time to first crossing, wrong actions, steps backwards, camera corrections, lost sight of the deck and requests for help.

## Checks to add on that branch

| Area | Exercise | Pass condition |
| --- | --- | --- |
| Movement | Replay 60 simulation ticks on a clear path at 15, 30, 60 and 120 displayed frames per second. Try 0°, 45°, 90°, all other octants and just either side of each axis. Repeat at half stick. | Full input covers 4.5 tiles on ordinary ground within floating point tolerance. Diagonals, turns, click routes and slowed ground keep their intended speeds. |
| Projection | Project and pick known points on flat ground, deck ends, slopes, shallow water, screen corners and behind the eye. Resize between press and release. | Clear visible points round-trip within two UI pixels and select the same tile away from boundaries. Black bars, sky and points behind the lens never spend or steer. |
| Occlusion | Sweep 360° beside a wall, tree, tunnel, door, sign and bridge rail. Reverse quickly. Try two blockers, a moving companion and a newly placed object. | Near corners stay clear of hard surfaces. No repeated jumping between views. At rest, the hero, next foothold and active cue are visible. |
| Actions | Tap, drag, hold, cancel a finger, lose focus, release over a button, close a menu and reorient the tablet. Exercise an action with the bag full. | Each deliberate action fires once. A look gesture cannot fire, buy, enter, repair or accept. No stuck input or save change from looking. |
| Handovers | Enter each [special view](places.md) while moving and with a route active. Skip, retry, pause, change hero, reload and return through another exit. | First controllable frame has the right heading and prompt. Held buttons must be released before committing a choice. |
| Scenery | Cross a chunk seam both ways, turn quickly at a station and look back across water at night. | No holes, stale shadows, vanishing destinations or one-frame late lights. The same solids still block walking and aiming. |

Start from the [pointer](../../tests/three-pointer.test.ts), [walk](../../tests/three-walk.test.ts), [quest bearing](../../tests/quest-bearing.test.ts), [touch](../../tests/touch.test.ts) and [render budget](../../tests/three-budget.test.ts) cases. Include a narrow laptop, a high-density landscape tablet, a letterboxed monitor and browser zoom. Repeat with reduced motion and camera assistance disabled separately.

## Current commands to build on

Use the [development setup](../development.md) and the [3D test guide](../3d-preview.md#check-a-change). These commands check existing behaviour. Before trusting new results, extend the browser checks to request a camera and assert which view is actually active at each checkpoint. A silent fallback can otherwise give a green run.

```sh
npm run typecheck
npm run lint
npm run check
npm run hd:check
npx vitest run tests/three*.test.ts tests/quest-bearing.test.ts tests/touch.test.ts --maxWorkers=2 --testTimeout=60000
npm run build:3d
npm run smoke:3d -- --full
npm run touch:3d -- --games
npm run perf:3d -- --only bridge,square,forest,train,falls,build --walk --seconds 10 --restore
npm run build -- --outDir test-results/compat-game
npm run compat:3d -- --dist test-results/compat-game --history
```

Run the full suite and repeat the click, menus, shared meadow, games, duels, photo, scenes, story, ending and offline checks before promotion. Walk all 24 visits and finish all eight activities. Use the story solver for coverage of all 114 quests and seven shards. It can bypass challenges. Keep an uninterrupted real-input run through the crossing, repair, fight, train, last handover and party. Include Normal and Gentle, a failed attempt and recovery.

## Frame time and recovery

Use [three-perf](../../tools/bot/three-perf.ts) alone with one browser and a real GPU. Extend its fixed-direction walks to verify arrival at landmarks while steering relative to the view. Record the actual buttons and crossings. A view that missed the forest cannot count as a fast forest run.

1. Measure first entry, first turn and first ride separately from a warm repeat. Alternate build order, run each path at least three times and repeat on battery. Include a ten-minute walk on the slowest laptop and a physical tablet. Use the same quality and power settings for each pair.
2. Log median, 95th and 99th percentile frame intervals, worst frame, intervals above 100 ms, simulation ticks, render size, draw calls, triangles, geometries and textures. Time world and reflection passes separately. Inspect a frame trace for each recurring hitch.
3. Aim for 16.7 ms per frame on a 60 Hz machine and 33.3 ms on the lower tier. Proposed minimum for offering Adventure on a device is a sustained 30 frames per second, 95th percentile at most 50 ms and no repeatable 100 ms stall during movement or a cut. Investigate any Overhead slowdown above 5% against matched baselines. Check quality alongside speed.
4. Repeat the same loop of 20 switches, area changes and photo sessions twice. Warm caches should level off. Investigate retained resources that rise each loop. Force WebGL context loss during a turn and on exit. Resume at the same location with a visible hero and working buttons, or take the existing recovery route.
5. If even Overhead misses the minimum on a device, record the shortfall separately. Keep its working view. Revisit distance, reflections and detail before widening the offer. Treat [Playwright browser](https://playwright.dev/docs/browsers) and [touch emulation](https://playwright.dev/docs/emulation) results as functional checks. Confirm comfort, heat and memory on the hardware itself.

## Progress, privacy and recovery

Keep trial preferences in memory. Never write the camera pose, orbit speed or collision response into a story snapshot or send them to another player. Use synthetic names and saves on a disposable service. Compare restored fields before the first simulation tick, allowing only expected game changes after play.

- Continue old slots, switch, play, export, import, close and reopen in Classic. Load the resulting save in the accepted build. Compare hero, location, inventory, flags, rewards, placed objects, train state and untouched slots.
- Check the [storage boundaries](../../src/game/save.ts) for home (`ws_`), guest (`ws_guest_`), demo (`ws_3d_`), visits (`ws_visit_<id>_`) and individual player keys (`ws_pl_<id>`). Keep existing audio preferences and second-tab protections.
- Use a test class of twelve. Restore one player after an offline edit and a stale second client. Verify conflict handling, local recovery and switching seats. Confirm a meadow join and reconnect cannot alter either story. Block the network for the standalone file test.

## Decision to release

- [ ] **Engineering** · All checks pass in the original views and the supported Adventure areas. The bridge, combat and finale have real-input recordings. There are no open faults that block play, point to a wrong action or lose progress.
- [ ] **Playtest** · With school and family agreement, try a supervised round with six to eight children aged eight or nine. Alternate which view comes first. Give each child the same goal with a fresh practice copy. Include someone who prefers one stick. Use anonymous counts, with no names, camera recordings of children or tracking. Stop immediately on discomfort.
- [ ] **Design** · At least three quarters cross and talk without adult directions in the first two minutes. Everyone can find the way back to Overhead. Repeated confusion or discomfort triggers a redesign and another trial. A small trial guides the decision and cannot establish comfort for every player.
- [ ] **Release** · Rehearse disabling the option and reopening a changed save in the previous build. Verify the cached offline version, public guest game and class sign-in separately. Keep a versioned copy of the accepted assets.

Offer the setting to a small opt-in group first. Release it more widely only after the checks hold. Keep Overhead as the starting choice. If controls, saves or comfort regress, disable the option at build time, restore the last known-good bundles and check cache refresh and Continue. No save conversion should be needed.
