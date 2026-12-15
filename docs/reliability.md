# Reliability and recovery

**Release held.** Use the [milestone](https://github.com/magrathean-uk/wishing-star/milestone/1) for outstanding work. This record covers the browser review on 15 December 2026. It starts from [the public baseline](https://github.com/magrathean-uk/wishing-star/tree/a0a38746348b6f1763dc3ff9f6ef47fecef35a5c) and includes the repairs and probes alongside this file. Results span several builds. Qualify a single frozen candidate before distribution.

## What a player can rely on

- Home play has three slots per browser profile and origin. Continue reads the chosen game. A cooperating local server can retain another copy. Export a raw game before clearing storage. See the [recovery guide](../README_FOR_DAD.md#protect-an-offline-game).
- Hosted play requires the roster. Each player has a separate game. The primary entry can copy an eligible same-origin home save into an empty destination. Only an explicit refusal or a retained transfer should consume that offer. A failure needs a fresh check of both sides.
- A successful browser write, an acknowledged server write and two matching copies are distinct outcomes. If the first server read fails, keep new progress local until the title can reconcile it. Never infer ancestry from a counter alone. An unrelated browser branch can be kept aside when storage permits. This is limited recovery space. Preserve the profile if progress differs.
- Minimise changes during recovery. Stop other writers. Preserve the browser, data directory, dated history and downloads. Recover to an empty slot in a separate copy. Check the hero, location, day, inventory, quest step and one-off rewards before continuing. Never import a state container as a raw game or overwrite a newer save with an unverified copy.

## Repeating the checks

Use a clean checkout, local loopback addresses, generated data and isolated browser profiles. Keep server data outside the web root. Run the [development checks](../README.md#development) and `npm run lint`. The review used Node 26.15.0, npm 12.2.3 and Chrome with Playwright. WebKit and landscape touch emulation cover browser behaviour only.

```sh
npm run build -- --outDir dist/home
VITE_REQUIRE_PLAYERS=1 npm run build -- --outDir dist/roster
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
node tools/bot/touch.ts --url "$url" --players-dist dist/roster --players-only --soak 0
```

Run `node tools/bot/finale-recovery.ts --url <loopback-dev-url>` against a separate `npm run dev` session. Keep source files unchanged while testing. A hot reload invalidates the run. For simulation run `node tools/check/kidbot.ts` before `npm run solve -- --final` and inspect each row of `test-results/solver.json`.

## Evidence and limits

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
| 53–57 | Keep one automatic Meadow reconnection, wave help, race distance, desktop attendance and an unsent draft across focus changes. Avoid automatic retries after replacement or refused login. See the two-client Meadow run, `tests/meet-chat.test.ts` and `tests/meet-wait.test.ts`. |

The six separate Chrome starts used saved approach positions with roaming characters present and a real Space press. The boat and first puddle responded. The built jetty and three cleared alcove chests paid 8, 10, 10 and 8 emeralds respectively with no repeated payment. These starts test interaction from each position. A continuous journey to each position is a separate check.

## Promotion and recovery

1. The release maintainer freezes a commit and lockfile, records tool versions, builds both modes and reruns all prerequisites. Capture hashes and retain the last compatible bundle and a verified restore. Keep private additions outside the repository.
2. Verify clean and returning Chrome, landscape iPad Safari, home on Mac, and separately authorised Windows Edge. Include migrated data, reduced motion, high density, loss of connectivity, service restart, two devices, old and new cached tabs, Meadow and an uninterrupted finish. Require hardware Edge p90 at or below 17.5 ms in each of the eight scenes. Record any excluded gate. Missing critical results hold promotion.
3. Before handover, match distributed hashes to the tested bytes. Check health and the roster, save and reload, change device, restart the service and return. Keep a clean recovery profile available.
4. A lost checkpoint, repeated reward, wrong account, blocked journey, broken upgrade or unrecoverable install stops promotion. The release maintainer can withdraw the affected build. Preserve the latest data and histories, pause writes and verify compatibility before restoring earlier code. If incompatible, keep the newer data isolated and repair forward. Rehearse recovery on copies and repeat the failing route before resuming.
