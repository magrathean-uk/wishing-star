# Reliability and recovery

The [public browser game](https://magrathean.uk/game/play/) uses local guest saves. [Class play](https://magrathean.uk/game/) keeps the existing sign-in and server saves. The [milestone](https://github.com/magrathean-uk/wishing-star/milestone/1) tracks outstanding device and recovery checks. The records below document the builds tested on each date.

## December browser update

The 3D game and the classic view share progress within each edition. Use `?view=2d` for Classic or `?view=3d` to try 3D. Removing the query lets the game choose. The full game uses Classic when WebGL 2 is missing or the browser identifies a software renderer such as SwiftShader. The standalone 3D demo requires WebGL 2 and only includes 3D art. Guest play keeps separate saves and works without the class service. See the [two-build check](development.md#public-and-class-builds).

The winter route reached the tree with all seven shards. Keyboard checks on Chrome, Edge and WebKit continued through the party, letter, group photo, credits and reload. The touch checks use browser emulation. Physical iPad performance and a classroom playtest remain open.

### Checks on 21 December 2026

- On the live site, Chrome on an Intel laptop and WebKit with touch emulation followed the class page's guest link, began a 3D adventure and continued the same guest slot in Classic. Chromium with software rendering opened Classic automatically. A separate clean browser opened the public URL before and after the class page installed its cache worker. The live checks used no real player login or class save writes.
- All 15 simulated story routes finished. A fresh completion run and copies of two late games reached all 114 quests, including den jobs cleared before the request arrived. A separate movement check reached 726 destinations across 183 story steps.
- The simulated player had 350 ms reaction time and a 10% chance of making a mistake. It completed ten Normal runs of each mini-game, both bosses and the four dens. These results describe the scripted player. The next classroom check is whether a new player can find the missing rails, choose **Fix**, start a ride and follow the next marker without help.
- New games reached walking in four presses, or three with a held X. The bag and workbench stayed inside the screen. At a full chest, pointer and simulated touch both stored a stack, moved it across shelves and retrieved it.
- On an Intel UHD 620 laptop the longest observed frame as the train approached fell from roughly 400 ms to 55 ms in Chrome and 62 ms in Edge. These are single-route measurements. They do not predict frame rates on other devices.
- WebKit reopened an older save in Classic, then 3D, then Classic. An offline round trip with a separate slot preserved the hero, inventory, position, quests and other slots. In the class check a stale browser kept its local progress without replacing a newer server save.

### Checks on 24 December 2026

The hosted package was built from this source, unpacked and served on a local address with the production settings. Every player, password, letter and save was made up for the run. The live service was not contacted. The browser was the installed Chrome without a window, on a Mac.

- **Sign-in:** keys and emulated touch, a wrong password, logout, an expired login and a cancelled wait passed. With the class list missing, invalid or slow, the game offered another try and never opened a home game.
- **Separation:** with twelve entries in the class list, the main player and the extra guest each saw only their own greeting, letter, mirror marker and save. This held after a change of account, on a second client and after a restart of the service. The guest edition kept its own storage in 3D and Classic, with keys and with touch.
- **Recovery:** a lost reply, a failed backup, a rollback, a restart and an update from the previous build kept the newest save. A home game moved to a class player once, also when the reply to the upload was lost. In the Meadow two clients came back after the room service restarted.
- **Signed Mac program:** `tests/release-preserves-data.test.ts` passed all nine cases on a Mac with the official Node 26.15.1. Homebrew's Node cannot build single programs, so one case fails there.

These checks do not cover Safari or WebKit, a physical iPad, Edge on Windows, audible sound, long sessions or the live server. Touch was emulated.

## Review of 15 December 2026

The save and export checks and the interrupted ending passed. A sustained loss of destination artwork still fails the visual check. The hosted touch checks used emulation. The uninterrupted keyboard finish was on WebKit and the supporting checks span revisions. A frozen candidate still needs the target Chrome run and physical device checks. See [#11 for the Mac frame report and remaining release checks](https://github.com/magrathean-uk/wishing-star/issues/11).

## What a player can rely on

- Home play has three slots per browser profile and origin. Continue reads the chosen game. A cooperating local server can retain another copy. Export a raw game before clearing storage. See the [recovery guide](../README_FOR_DAD.md#protect-an-offline-game).
- Signed-in class play requires the roster. Each player has a separate game. The primary entry can copy an eligible same-origin home save into an empty destination. Only an explicit refusal or a retained transfer should consume that offer. A failure needs a fresh check of both sides.
- A successful browser write, an acknowledged server write and two matching copies are distinct outcomes. If the first server read fails, keep new progress local until the title can reconcile it. Never infer ancestry from a counter alone. An unrelated browser branch can be kept aside when storage permits. This is limited recovery space. Preserve the profile if progress differs.
- Minimise changes during recovery. Stop other writers. Preserve the browser, data directory, dated history and downloads. Recover to an empty slot in a separate copy. Check the hero, location, day, inventory, quest step and one-off rewards before continuing. Never import a state container as a raw game or overwrite a newer save with an unverified copy.

## Browser evidence on 15 December

The review starts at [5381c84](https://github.com/magrathean-uk/wishing-star/tree/5381c8451522a5a560175398c374aeedb987d6fb). Both latest builds use the clean source at [11cb5ec](https://github.com/magrathean-uk/wishing-star/tree/11cb5ec8b587c267896f56e2ae011f86c2cbcf22). Earlier results are labelled. Since [0eff34c](https://github.com/magrathean-uk/wishing-star/tree/0eff34c645c4f8c4932462d4535863d1718b2fef), the game changes were [keeping a landed fish on exit](https://github.com/magrathean-uk/wishing-star/commit/29c66dd16ebef558c1b099bbe7ff1103283a2708), [recovering artwork on entry](https://github.com/magrathean-uk/wishing-star/commit/dbf975261a8826683302506efb48d54f38c57060), [retrying ground files during travel](https://github.com/magrathean-uk/wishing-star/commit/009eb8cffc27c4158c8d2081df6bfcc5a5500b06), [correcting encounter hints](https://github.com/magrathean-uk/wishing-star/commit/0862cdd717d29b60c9b0e3c954abec06d58bad72) and [showing the target on the help card](https://github.com/magrathean-uk/wishing-star/commit/11cb5ec8b587c267896f56e2ae011f86c2cbcf22). The entry script, its HTML reference and the hosted worker changed. Other built files matched.

| Area | Result and remaining boundary |
|---|---|
| [Doors and streaming #5](https://github.com/magrathean-uk/wishing-star/issues/5) | Restored an earned day 5 cottage save with two shards and 36 emeralds on the hosted build. Refused each first ground and area atlas request and delayed the next requests by 350 ms. At 29c66dd the cottage exit showed 31 degraded frames. The normal view near (83.67, 64.06) in the square could also require 20 chunks, exceeding the 16-chunk warm-up limit. At dbf9752 the committed view can use all 20 and interrupted destination files get one retry. The same trip with 46 refusals and 72 delays passed the cottage exit, square and both greenhouse directions. The square was reached by debug positioning. The three door samples showed no fallback. Day, shards, paid quest, balance and furniture were preserved. One feather was collected at (85, 69). |
| [Saving and export #6](https://github.com/magrathean-uk/wishing-star/issues/6) | Fixed first-write retries, old exports after a declined write, stale acknowledgements and a stale tab after server-only recovery. The older tab could overwrite day 9 with day 5 when the browser had no room and tabs could not notify each other. It now checks the exact local copy seen on restoration. The first-write, overwrite, local, online, neither, both, offline, expiry, pending reply, account conflict and recovery checks compared the panel to the copies. Keyboard download and import in a new context matched the current checkpoint. Landscape touch preserved bad, future and wrapped files, rejected invalid imports and exported the current game. Autosave deferrals were checked separately in `save-recovery-regression.test.ts`. |
| [Ending #8](https://github.com/magrathean-uk/wishing-star/issues/8) | On 29c66dd the hosted ladder build used three ladders. Navigation fired trusted page-hide and visibility events, then a new context signed in using the server copy alone. Reopened before building, during the final cut, on the hosted letter, before choosing friends, with a partial choice, on submission, during the snap, in credits, in postgame and after walking to place the lamp. The resulting photo, lit world, one 30-emerald award, tree quest and single lamp at 40 emeralds survived. Earlier browser and Home runs covered the longer letter page by page, landscape touch, intentional skip and an existing completed save. These are staged interruptions. Physical suspension remains a device gate. |
| [Roster and Meadow #9](https://github.com/magrathean-uk/wishing-star/issues/9) | The first roster had 11 entries. A separate service with 12 passed account switching, neutral and personal markers, local fallback, server readback, logout and restart. The marker checks open the letter and mirror directly. WebKit touch reached the last row, password input, Continue and logout. Missing, malformed and delayed rosters, cancellation, late replies, wrong input, expiry, offline retry and competing clients were exercised. A real Chrome tab switch suspended and resumed audio. Phone refusal, rotation and reduced motion used emulation. Device acceptance remains outstanding. |
| Shared play | After a service restart the old client could miss the room. Up to three delayed retries (after 1, 3 and 6 seconds) now rejoin without displacing someone who already returned. A rejoin carries a random visit id, so it may replace its own dead line but never a second screen. Matched clients exercised movement, chat, games and two seats on the swing. Checked separate labels at 1920 × 1080, loaded rider textures and unchanged story bytes at 0eff34c. Install the matching room service first. The previous service ignores the retry flag. With seat assignments omitted from a simulated older welcome, both players could swing locally. No shared seat was claimed and both story saves were unchanged. See `meet-seats.test.ts` for the protocol checks. |
| [Story and migration #10](https://github.com/magrathean-uk/wishing-star/issues/10) | Synthetic checkpoints from keyboard play were placed at the relevant interaction tiles. On keyboard and migrated v2 landscape touch, closing and restarting around the intro, armour stand, hand-in and train retained the correct state. One stand, one bread consumed, four emeralds awarded, safe return to the departure platform mid-ride and the correct arrival after replay. A zero-heart save woke at home on day 6 and stayed on day 6 after another restart. On 0eff34c, closing during the catch flourish lost a fish. On 29c66dd the same touch action retained one fish, the sticker and the count across a fresh context. A unit test also checks the quest count and rejects a bite alone. |
| [Home upgrade and withdrawal #11](https://github.com/magrathean-uk/wishing-star/issues/11) | On 0eff34c, migrated raw v2 day 7 to day 8 on the previous service, then blocked history writes. The day 9 request failed with HTTP 500, disk stayed at day 8 and the browser retained day 9 with a warning. A successful retry and restart recovered day 9. Verified version refusal, raw history import, state-container rejection, isolated rollback, archive and deletion marker. A separate synthetic hosted cache test exercised warm reuse, old and new tabs, delayed worker activation and the need to keep earlier chunks. |

### Story and save evidence

On the ordinary preview, two keyboard starts completed the opening, first craft, both early chapter orders and the next unlock. Starting with chapter one at 5381c84 reached chapter four before Chrome closed. Starting with chapter two took 1,676 key presses to reach chapter three. The long Chrome session ended without a recorded game error. Its cause remains unconfirmed.

At 0eff34c the separate Chrome smoke check reached play with four presses and advanced the prologue using keys. The later chapter starts used checkpoints. Map fog, the journal, equipment, building and the second cup tier were checked separately. Parcels eight and nine each paid three emeralds. These checks supplement the story run. They cannot establish uninterrupted play.

On 0eff34c, the WebKit keyboard driver paused in chapter six in the forest after collecting the post. The game’s hint pointed further north than the driver was looking. Manual keys continued the same game. After three faints in the cave, the saved game showed six hits, the completed encounter and a route to the sixth shard. Help incorrectly announced that the rider was off the spider during the first phase. The same shield flag also reset the final encounter’s hints to its first phase. Three regression cases failed before the fix. All 27 hint tests then passed, including each restored phase with and without a shield. On a staged Chrome return to the mine at 1280 × 720, pressing H gave the right first hint. The previously empty card row now shows the target portrait and name.

**Continuous keyboard finish.** The same WebKit 27.2 session from a new game on 0eff34c at 1280 × 720 with reduced motion completed the prologue, chapter two first, all seven chapters, four home chapters and the finale in 64 minutes 28 seconds. The keyboard driver used 13,906 presses, including manual help in the forest and cave. It did not inject a save, change the clock, grant items or move the player by debug command. The saved game just after the ladders had seven shards and 119 emeralds. The letter, group photo, snap and credits ran. Day 13 then showed one completed finale, 149 emeralds, a lit tree, one photo at the tree, the next quest and no pending ending. A fresh context matched the day, area, shards, balance, gear, bag, placements, quests and photos. The game reported no page errors. This is a keyboard result on WebKit, separate from the Chrome and touch evidence.

On 11cb5ec the Chromium secret route loaded the resulting postgame save. The fourth morning brought the invitation. The route progressed through the microphone, craft, minigame (score 20, three stars) and show. The game reported the quest complete and zero page errors. This was a staged check. It advanced the day, positioned the player near distant locations and supplied two sticks and two torches. The rest of the interactions used keyboard controls.

### Transition and recovery results

On 11cb5ec, both Chrome keyboard runs exited successfully with six passes each. Each crossing cleared the hold, settled for 30 frames, retained positive luminance without fallback and allowed movement with sampling off. From inside the cottage the player walked down from about (6.46, 8.5) to the island at (74.5, 77.5), still facing down. Walking up from (74.5, 77.7) returned to (6.5, 7.5) facing up. The regional comparison used debug positioning from (83.67, 64.06) to (117.5, 44.5) facing down. The sampler adds overhead. The durations below include it.

| Build and motion | Out to island | Back to cottage | Square to forest | Mean sampler cost per frame |
|---|---|---|---|---|
| Home, full | 400 / 367 ms | 84 / 67 ms | 217 / 200 ms | 3.03–3.08 ms |
| Home, OS reduced | 417 / 383 ms | 84 / 67 ms | 218 / 200 ms | 2.29–2.50 ms |
| Roster, full | 401 / 367 ms | 85 / 67 ms | 219 / 200 ms | 2.58–2.86 ms |
| Roster, OS reduced | 402 / 367 ms | 85 / 67 ms | 218 / 200 ms | 2.26–2.53 ms |

Each pair gives the wall time between the first held frame and release, followed by the largest capped elapsed value recorded by the game. The recordings contained 85–88 frames going out, 70–71 coming back and 45–46 for the regional crossing.

Earlier landscape touch checks used a staged approach, then the on-screen controls at the door. From (6.52, 8.12) facing down, the player reached (74.5, 77.5) on the island and walked on. Reversing brought the player back into the cottage facing up. The hosted reduced-motion test delayed 68 requests by 1.5 seconds each. After the area changed, the holds cleared in 5.89 and 1.45 seconds, with no degraded presented frame. Three further round trips tested rapid reversal and movement without visual sampling. These were development builds. The slow, restored, repeated and failed-load cases do not cover every combination of build, device and motion setting.

The [door sampler](../tools/bot/flash.ts) requires six named results, finite measurements, positive references, destination, hold release, 30 further stable frames and a movement check. A filtered run cannot pass. Invalid filters and never-settled transitions were rejected. Separate short touch cycles alternated 208 and 185 textures with observed heap around 62–82 MB. These samples cannot establish long-session stability or device performance.

On the ordinary build the touch train test used a migrated save, interrupted a ride, restarted at the departure platform and rode again. On the second ride the first requests for 37 new ground and area files were refused and subsequent requests delayed by 250 ms. On dbf9752 the camera showed missing ground in 649 of 765 sampled ride frames. On 009eb8c, all 765 frames had visible ground, with no wrong-area textures or fallback reported. Reopening retained the arrival, day 6, inventory and 44 emeralds. The fix extends the same single retry to visible ground during movement. Speculative loading still backs off.

**Unresolved outage.** With all atlas and ground requests blocked beyond both loading paths, the hosted touch run resumed control at the cost of showing degraded artwork. The visual check correctly failed. All 15 ground chunks and 32 visible objects recovered after access returned. The player moved and returned to the cottage, which had all four expected ground chunks. The sampler retains the failed handoff status through repair, so the return has no separate visual pass in this run. A working control path cannot qualify these frames. Keep [#5](https://github.com/magrathean-uk/wishing-star/issues/5) open.

### Build references

Clean builds of both modes passed on 11cb5ec. The browser suite on dbf9752 passed 1,315 tests in 184 files. Both affected suites passed all 25 tests after the travel fix. Type checking, data validation, Biome and the HD audit passed on 009eb8c. Data and HD passed again after the hint fix on 0862cdd. The last change only affected the help card. Type checking and Biome on the changed files passed. The browser command in the [development guide](development.md#development) omits the Windows and packaging suites. The results span several revisions, so the single-revision release check stays open.

Clean Git archives, locked offline install with lifecycle scripts disabled, macOS arm64, Node 26.15.0, npm 12.2.3, Chrome 159 and WebKit 27.2. SHA-256 digests below identify the local builds. To reproduce a manifest, start inside the respective output directory, list regular files with a leading `./`, sort paths in C locale and concatenate the unmodified `shasum -a 256` lines in that order. Hash that manifest outside the output tree.

| Input or output | SHA-256 |
|---|---|
| `package-lock.json` | `a2140b992451514e97c44fd88ce9f2133c30704b223e5e3d9b0f9bae009bfdf7` |
| `tools/release/server.js` | `e325ce75da7ff023dce7e49ae3f08162724daded42c420f5bc3fefd30c8cf19c` |
| Previous `tools/release/room.js` at 5381c84 | `967fc0b521d52fcbd12d55282a243a4946ecdeb5765d06371307393c8a3a46f7` |
| `tools/release/room.js` | `d84ba12db0c1fcab42d80d6200c6b7dcffe9bd98bb935dd894f0bd917a7ede03` |
| Home, 3,174 files | `6977d5e21f72789d170f165cd405f5c97f03044949d76eadd1665d81aa1b6c66` |
| Roster required, 3,175 files | `bed56b0fb4f1639fd0e33ab8fad85edacafa9deab517bedfc1204df3b333b1fc` |

The Home rollback rehearsal used 5381c84 as the previous compatible source and 0eff34c as the upgrade. The entry scripts had SHA-256 digests `79bf2ecdade80a5ddbb0a59963e5dde286e26b91dbe33a7f7ef3b5d2b4f940de` and `01bb22acb8aa645a0689353812d65c9b2ac406bc010430913b40978a36d2fe64` respectively. The Home server was identical. The newer room protocol protects a player who rejoined on another device. Keep that service and its clients together on withdrawal.

## Repeating the checks

Use a clean checkout, local loopback addresses, generated data and isolated browser profiles. Keep server data outside the web root. Run the [development checks](development.md#development) and `npm run lint`. The review used Node 26.15.0, npm 12.2.3 and Chrome with Playwright. WebKit and landscape touch emulation cover browser behaviour only.

```sh
npm run build -- --outDir dist/home
VITE_REQUIRE_PLAYERS=1 VITE_GUEST_LINK=1 npm run build -- --outDir dist/roster
node tools/bot/home-restore-proof.ts
node tools/bot/home-restore-proof.ts --no-locks
node tools/bot/home-lost-acks-proof.ts
node tools/bot/hosted-recovery.ts --dist dist/roster
node tools/bot/players.ts --dist dist/roster
node tools/bot/meet.ts --dist dist/roster
```

Serve the ordinary bundle with `npm run preview -- --outDir dist/home` in another terminal. Use the preview address for these checks. The transfer check uses the original bytes in the ordinary game as well as verifying the source on the hosted origin.

```sh
url=http://127.0.0.1:4173/
WS_HOME_URL="$url" node tools/bot/transfer-proof.ts --dist dist/roster
node tools/bot/approaches.ts --url "$url"
node tools/bot/flash.ts --url "$url"
node tools/bot/framegate.ts --url "$url"
node tools/bot/touch.ts --url "$url" --players-dist dist/roster --players-only --soak 0
```

Run only the probes relevant to a change. Use one browser performance check at a time in a quiet session. The Mac frame check uses a visible Chrome window at 1280 × 720. It requires two of three complete runs within budget. A scene that could not be set up, a square with fewer than 25 characters or a plot with fewer than 300 objects fails its run. A game error in any run fails the whole gate. The quick mode is diagnostic only. These examples use the preview address above. The roster commands start their own temporary local service.

Both class sign-in checks watch every page they open for errors. In the touch check another device then plays on, **Your game moved on** has to appear and a tap has to close it and carry on from the newer game. The full touch run, without `--players-only`, ends with a soak on WebKit. It fails if the player cannot get back to play by finger at any stop or at the end. The 30-minute random-key soak (`npm run soak -- --url "$url"`) fails unless **Save now** saves the game, and unless **Continue** after a reload brings back the same day and place with no quest lost or set back.

```sh
node tools/bot/save-feedback.ts --home "$url"
node tools/bot/save-feedback.ts --home "$url" --touch
node tools/bot/save-feedback.ts --dist dist/roster
node tools/bot/save-feedback.ts --dist dist/roster --touch
node tools/bot/flash.ts --hosted-dist dist/roster
node tools/bot/door-touch-proof.ts --url "$url" --sample --transient-assets
node tools/bot/door-touch-proof.ts --hosted-dist dist/roster --sample --slow-assets --reduced
node tools/bot/door-touch-proof.ts --hosted-dist dist/roster --fail-assets --recover-assets --reduced
node tools/bot/roster-fault-proof.ts --dist dist/roster
node tools/bot/roster-wait-proof.ts --dist dist/roster
node tools/bot/roster-device-proof.ts --dist dist/roster
node tools/bot/extra-guest-proof.ts --dist dist/roster --tablet
node tools/bot/open-guest-proof.ts --dist dist/roster
node tools/bot/meet.ts --dist dist/roster --restart-room --require-reconnect --shared-seat
node tools/bot/finale-recovery.ts --url "$url" --production --approach --walk-lamp --navigate
node tools/bot/finale-recovery.ts --hosted-dist dist/roster --server-only --ladders --walk-lamp --navigate
node tools/bot/finale-legacy.ts --url "$url"
```

For native audio visibility use `--audio-browser` with the path to a Chrome executable. For Home recovery use `node tools/bot/home-upgrade.ts --previous <previous-source> --old-dist <previous-home-bundle> --dist dist/home`. Supply disposable source builds. Do not use an installed copy. For the cache contract use `node tools/bot/hosted-cache.ts --out test-results/cache.json`.

Use an empty directory for each keyboard run. The driver reads a copy of the state to choose keys. `--reverse` requests chapter two first. Omit it for chapter one first. `--early` ends at the third chapter. `--from` is recovery evidence only. Use generated checkpoints exclusively.

```sh
node tools/bot/story.ts --url "$url" --reverse --webkit --out test-results/reverse
node tools/bot/story-checkpoints.ts --url "$url" --saves test-results/reverse
node tools/bot/story-checkpoints.ts --url "$url" --saves test-results/reverse --legacy --touch
node tools/bot/secret.ts --url "$url" --save test-results/reverse/return.json
```

For simulation run `node tools/check/kidbot.ts` before `npm run solve -- --final`. The solver and checklist now require all 15 identities, each with one finale, no stuck or abandoned work and the requested unlock for each swap. The collection route must complete all 114 quests and collect every find, every stall collectible and three stars in each mini-game. A `solver.json` from before this rule is refused, so run the solver again. Identical simulation inputs at 161288e passed in 116.0–121.1 simulated minutes for the main routes and 282.1 for the collection. Map, reading, first-ten and calm checks passed. Generate the calm input receipt with `npm run smoke -- --url "$url" --only chromium` before the final calm check.

For the public design checks use `node tools/check/checklist.ts --public-data --verbose` after the solver and smoke checks. It reads the shipped `src/data/personal.json`, including its credit to Dad, even when `personal.local.json` exists. It does not read the private checklist, whose screenshot, review and unit test proofs remain separate. In an isolated source copy, `node tools/art/process.ts motion` prepares motion measurements for `node tools/check/validate.ts --art --scope`. Ten of 79 clips needed visual review. The [review notes](../art/qa/motion-ok.json) and `motion-review.test.ts` bind exceptions to the reviewed frames. The HD audit covered 724 paths with six existing exceptions. No artwork was replaced.

### Which manual scripts are still needed

These scripts run by hand and do not ship with the game. All 13 passed on 27 December 2026 on `f499c5f`, in Chrome without a graphics card, in the forms named here. Until that day `home-lost-acks-proof.ts` could fail by chance, because it did not wait for the introduction to start.

| Script in `tools/bot` | What it proves in a browser | State |
|---|---|---|
| `home-restore-proof.ts` | A saved game or a dated copy is put back into the right slot, with and without Web Locks | Keep |
| `home-lost-acks-proof.ts` | The home server took a save but its answer was lost, then the tab changed offline | Keep |
| `transfer-proof.ts` | A home game moves to a class player once, also when the answer is lost or the account changes | Keep |
| `finale-legacy.ts` | A finished game in the version 2 format still loads | Keep |
| `roster-fault-proof.ts` | A class list that is missing, broken or slow never opens a new game | Keep |
| `roster-wait-proof.ts` | A cancelled, an offline and an expired sign-in | Keep |
| `roster-device-proof.ts` | The phone card and the turn-your-tablet card. Run without `--audio-browser` | Keep |
| `extra-guest-proof.ts` | An added guest account stays apart from the main player. The command above needs WebKit for `--tablet`; leave that out where only Chrome is installed, as this run did | Keep |
| `open-guest-proof.ts` | The guest without a password starts afresh after the daily clearing | Keep |
| `door-touch-proof.ts` | Doors by touch while pictures fail and come back. Run with `--sample --transient-assets` | Keep |
| `train90.ts` | Pictures of the train line. `train.test.ts`, `train-map-marks.test.ts` and `train-save.test.ts` cover the rules | One-off, done |
| `stations91.ts` | Pictures of the stations. `stations-easy.test.ts` covers the boarding and the spade | One-off, done |
| `playtest88.ts` | Pictures of Keepy Uppy, the parcels and the home. `keepy.test.ts` and `parcels.test.ts` cover the rules | One-off, done |

The one-off checks took pictures for a change that was then accepted. The suites run the rules without a browser, so nothing replaces the pictures. `playtest88.ts` now shows boxes with names around the home. It moves the hero in a way that skips the game's own change of area, so the pictures for the new place are never fetched. Before you delete one, correct items 36–40 below if they name it.

## Earlier browser review at [5381c84](https://github.com/magrathean-uk/wishing-star/tree/5381c8451522a5a560175398c374aeedb987d6fb)

The table below records the earlier baseline and its outstanding work at the time. Use the [current evidence](#browser-evidence-on-15-december) and milestone for today's decision.

| Public issue | What was checked | Boundary |
|---|---|---|
| [#2](https://github.com/magrathean-uk/wishing-star/issues/2) | Chrome retained day 14 locally while day 21 reached the server. Day 22 failed on both. After a failed read, offline day 23 was kept aside. Two reloads preserved day 21. The only upload in that restart interval was day 25. A second profile and sign-out/sign-in matched the full server state. | Regression tests cover temporary copies, missing markers, malformed and future responses, legacy data, abandoned reads, another writer and lost replies. An uncommitted game has no durability guarantee. |
| [#3](https://github.com/magrathean-uk/wishing-star/issues/3) | Real pause menu, file chooser, simulated hide and page exit, delayed read, Back during preparation, occupied slot, rejected files, quota, unavailable disk and another tab. Both lock modes kept the destination intact. The original resumed. A downloaded game and a dated file restored to other and active slots. Three slots matched after reopening in a clean profile. | Checkpoint comparison includes hero, day, quests, bag and emeralds. The previous backup is rolled back if the main write is refused. Total loss of storage access can also prevent rollback. |
| [#4](https://github.com/magrathean-uk/wishing-star/issues/4) | Accepted days 2 and 3 with both replies lost and a 412 before the second acceptance. Changed writer offline. Day 5 reached disk byte-for-byte. Day 6 survived restart and a second profile read day 7. Dropped day 8 before delivery. The sibling kept day 9 on disk while the original retained and exported day 10 after a 412. | Server tests inject ENOSPC for empty, occupied and deleted slots, checking bytes and revisions after restart. Separate tests cover 20 successive updates, delayed replies, ownership changes and deletion. Windows parity remains a separate release check. |
| [#5](https://github.com/magrathean-uk/wishing-star/issues/5) | Check six unique full and reduced-motion handoffs. Reject missing pre-transition frames, invalid measurements, fallback art, timeouts, wrong destinations, incomplete settlement and failure to move. Keyboard train and station runs passed, including a tablet station prompt. | The square-to-forest check positions the player by debug command. A station prompt alone does not prove a touch door crossing. Check tablet and hosted doors, reversals, greenhouse, asset faults and long-session resource use. |
| [#6](https://github.com/magrathean-uk/wishing-star/issues/6) | Recorded both copies, online only, neither and local only. A synthetic 401 left day 26 local, showed the sign-in instruction again on reopening pause and cleared after reauthentication and server readback. Downloaded data survived reimport. | Finish the first-write and overwrite status matrix on keyboard and touch, including intentional skips, stale replies, limited space and device conflicts. |
| [#7](https://github.com/magrathean-uk/wishing-star/issues/7) | Real title offers for slots 1–3, valid last slot among mixed data, refusal, competing winner, lock loss and retry, missing source, quota, cancelled wait, changed account, lost acknowledgement, fresh profile, empty guest and playable original. | Same origin and profile only. The check compares hero, area, day, shards, balance, inventory and quest data. |
| [#8](https://github.com/magrathean-uk/wishing-star/issues/8) | Seeded the last objective. Reopened through the cut, all five letter pages, group selection, photo, credits, postgame and a subsequent lamp quest. Intentional skip retained 30 emeralds, no photo and the tree quest. The lamp path reached 40 with one lamp. | Simulated visibility events and fresh contexts. Still require preceding steps, real suspension, touch, older postgame data and other save modes. |
| [#9](https://github.com/magrathean-uk/wishing-star/issues/9) | Synthetic 11-entry roster, wrong password, retry, sign-out, separate messages, two-browser conflict and resumed uploads. Meadow reconnected, ran shared activities and left solo save bytes unchanged. Hosted cache check passed. | The optional twelfth guest has server coverage. Check the client, service restart, full roster fault matrix, focus, audio and device rotation. |
| [#10](https://github.com/magrathean-uk/wishing-star/issues/10) | 15 distinct successful solver records. Six starters, eight swaps with the requested unlock each, one collection run. Each had exactly one finale reward, no stuck entry and no unfinished parked quest. Collection reached 13 main, 73 side, eight friend and 20 bounty quests. | Simulated main path 116.0–121.1 minutes and whole game 282.1 minutes. Map, reading (2,549 strings), first-ten, calm, kid bot and Chrome/WebKit smoke passed. These include seeded routes. Still need uninterrupted play and interruption checks with migrated saves and touch. |
| [#11](https://github.com/magrathean-uk/wishing-star/issues/11) | Type checking, data validation, lint, ordinary and roster builds and 1,282 tests in 182 files passed. HD check retained six existing allow-listed findings. | The two packaging and PowerShell test files listed in the README were excluded. No installer, runner, distribution, long soak or physical target acceptance was performed. |

On the final ordinary preview, outbound and return holds measured 404 and 85 ms in full motion and 401 and 85 ms in reduced motion. Both forest transitions held for 219 ms. All six passed with movement restored, no observed fallback and 30 further settled samples. Mean sampling cost was 2.49–2.98 ms per frame. These instrumented figures cannot qualify device frame budgets. An earlier run with thousands of synchronous pixel reads per frame saw fallback art. The check now makes one read per frame and rejects a fallback. A separate run invalidated by a development reload was discarded.

Two earlier WebKit sign-in attempts exceeded the old combined ten-second test wait. The revised probe requires a successful HTTP response within the game's sign-in deadline and then requires the title menu. Both emulated browsers passed, including Continue after reopening. This does not establish the cause of the original delay. An initial train run missed the short boarding phase while other browser runs were active. An isolated rerun covered boarding, travel, arrival and skip.

## Decisions on the 57 play suggestions

The numbers below match [the review list](https://github.com/magrathean-uk/wishing-star/issues/12). Keep the existing gameplay choices below. The review covers interaction design and access. Device qualification and uninterrupted play remain in the milestone.

| Items | Decision and evidence |
|---|---|
| 1–4 | Keep Escape alongside X in the three activities. Give the person being faced priority and dim competing join rings. Require the object itself to respond. See `tests/gold-rings.test.ts` and `tests/reach.ts`. |
| 5–6 | Retain the six known single approaches and reject additions. Check the access tile against resting characters. The reach run passed 11,874 of 11,874 cases across 990 objects. It models available tools, opened barriers and cleared rocks. |
| 7–8 | Retain the three glints east of the night gift and the prompt pointing left to the gate stone. See `src/game/world/sparkle.ts` and `gate_stone` in `src/data/strings.ts`. Keep the existing trees. Review legibility at target scale with the story route. |
| 9–13 | Limit wait-for-dark advice to daytime sleepers. Keep the well's time cue and count shards actually held. Show the bridge threat in view and keep forced night local to that step. `tests/review14.test.ts` now exercises both shard orders across a reload and prevents double rewards. |
| 14–17 | Keep available offers with giver details in the journal, source hints for finds, reserved quest food and acknowledgement of existing stock. Offer and pie tests cover changes in eligibility. The reload case also checks equipped gear. |
| 18–21 | Keep dialogue before the gesture, the host's game after the greeting and the waiting guest's wave. Count static visitors separately from the travelling companion so a follower can return with the player. Retain the dedicated host and exit checks in `review14.test.ts`. |
| 22–26 | Retain control prompts, spectators, cup guidance and encouraging results. Allow immediate replay for ordinary rounds. Require a fresh interaction for paid or scripted rounds to preserve costs and quest callbacks. See the replay test and `tests/hints.test.ts`. Defer further spectator animation. |
| 27–32 | Allow dropping spare common materials. Keep special, reserved and pinned stock protected. Retain worn markers, visible sale value, unique-sale confirmation, the cake price constraint, full-heart feedback and dusk hints. See the gear, bag, food and pricing tests. |
| 33–35 | Keep the sleep cue on peaceful creatures. Omit a dawn message for story enemies that stay hostile. Clear ordinary chases on boarding and protect arrival. See `tests/action.test.ts` and the train regression. |
| 36–40 | Keep through trains by default. Space requests an open intermediate stop. Retain suggested destinations, station names, repaired crossings and the skip hint. See `train90.ts`, `stations91.ts` and `tests/train-map-marks.test.ts`. |
| 41–45 | Keep the bed reminder conditional on a bedless cottage. Identify ripe crops before removal and distinguish already ripe crops on waking. Retain sticker leads and use time-aware lamp wording. See the bed, sticker and lamp cases in `review14.test.ts` and the build crop tests. |
| 46–49 | Keep slot, day and shard context at the title, actionable save warnings, option descriptions and acknowledgement of accepted jobs. Preserve system control of reduced motion. Test the warning against the actual copy being used. |
| 50–52 | Retain device-specific prompts. The two proposed literal Space instructions were absent from the current quest dialogue. Keep volume adjustable in both directions and suppress help behind an open menu. Check the rendered prompts with physical touch verification. |
| 53–57 | Keep the automatic Meadow reconnection (three tries), wave help, race distance, desktop attendance and an unsent draft across focus changes. Avoid automatic retries after replacement or refused login. See the two-client Meadow run, `tests/meet-chat.test.ts` and `tests/meet-wait.test.ts`. |

The six separate Chrome starts used saved approach positions with roaming characters present and a real Space press. The boat and first puddle responded. The built jetty and three cleared alcove chests paid 8, 10, 10 and 8 emeralds respectively with no repeated payment. These starts test interaction from each position. A continuous journey to each position is a separate check.

## Promotion and recovery

A merge to `main` publishes. When Game checks and Dependency review pass on `main`, the workflow puts the hosted bundle out as a prerelease that the server can install by itself. See [automated hosted builds](development.md#automated-hosted-builds). Complete the steps below that a change needs before it is merged. The full list is for a release that is frozen and handed over.

1. The release maintainer freezes a commit and lockfile, records tool versions, builds both modes and reruns all prerequisites. Capture hashes and retain the last compatible bundle and a verified restore. Keep private additions outside the repository. For a hosted upgrade, update the room server before enabling client retries. Retain old hashed assets until earlier tabs have gone.
2. Verify clean and returning Chrome, landscape iPad Safari, home on Mac, and separately authorised Windows Edge. Include migrated data, reduced motion, high density, loss of connectivity, service restart, two devices, old and new cached tabs, Meadow and an uninterrupted finish. Require hardware Edge p90 at or below 17.5 ms in each of the eight scenes. Record any excluded gate. Missing critical results hold promotion.
3. Before handover, match distributed hashes to the tested bytes. Check health and the roster, save and reload, change device, restart the service and return. Keep a clean recovery profile available.
4. A lost checkpoint, repeated reward, wrong account, blocked journey, broken upgrade or unrecoverable install stops promotion. The release maintainer can withdraw the affected build. Preserve the latest data and histories, pause writes and verify compatibility before restoring earlier code. If incompatible, keep the newer data isolated and repair forward. Rehearse recovery on copies and repeat the failing route before resuming. Have the host compare the restored day, location, inventory, quests and rewards with the retained source. With the previous room server, require players to rejoin manually from a matching client.

## Stress test on the iPad

Open the public guest game with `?soak` (`/game/play/?soak`, or `?soak=10` for ten minutes) and press **Start**. The
game plays itself for two hours in save slots of its own (`ws_soak_`): it tours every area, opens pages and mini-games,
changes day and night and adds crowds. Keep the iPad plugged in, set Auto-Lock to Never and leave the page in front.

The line at the top shows frames a second, freezes, errors, restarts and the age of the last save; tap it for the
report, and **Copy report** takes the report and the log. A page that restarts carries on after 15 seconds and counts
the restart. Safari gives no memory figure for a page: the report follows the textures and shapes which the 3D view
holds, and a restart or lost graphics is the sign of running short.

While it runs, the log goes to the web server's access log as `HEAD` requests for `manifest.webmanifest?soaklog=…`.
It holds what the test did and saw (keys, places, waits, errors and counters) and the browser's name. To read a run
on the server: `grep soaklog= /var/log/nginx/game.access.log`.
