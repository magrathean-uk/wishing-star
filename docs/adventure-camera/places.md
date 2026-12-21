# Places to walk before release

[Plan](README.md) · [Controls](controls.md) · [Rendering](rendering.md) · [Verification](verification.md)

Use the [visit catalogue](../../src/game/three/destinations.ts) and [prepared game states](../../src/game/three/visit.ts) for fast repeats. The `?visit=` selector belongs to the [separate practice build](../../src/game/viewMode.ts). In the full game, reach the same places from a copy of an ordinary save as well. Practice visits can pre-set flags, equipment or season.

**First trial** · Start with `bridge` for the repair, `home` for the cottage door and a winter story copy for the tree-covered stream crossing. The bridge visit starts at the north bridge. It does not cover every small footbridge and defaults to a different season from Home Meadow.

## The first walk

1. Stand two steps back from the work sign with a star selected and the supplies elsewhere in the bag. Look at the gap, turn through 90° and come back. The marker stays on the unfinished span.
2. Repair with the normal action. Check the cost once, the change of shape and the new route. Turn around during the first crossing. A straight movement still follows the deck, and a click on the far end stays on the bridge.
3. Approach the snowy stream from each bank. Walk up to the post beside the tree, stand under the branches and let a companion catch up. Both the hero and the next section of deck must remain legible. Move the view without moving the hero. The destination stays put.
4. Talk to a friend nearby. Advance through the next quest step, decline an optional handover once, then accept it. The camera returns once. No new item is spent by the tap that closes the dialogue.
5. At the cottage, walk **across** the steps, then **through** the door. Only crossing the entrance changes area. Exit, switch to Overhead and continue from the same save. Repeat with a short hero and one with tall headwear.

Record the same walk in both views. If a child needs the camera control to find the bridge, improve the path, silhouette or starting heading before adding another hint.

## Visit coverage

These are proposed camera choices. **Follow** applies during free walking. **Authored** keeps the current special view for the activity. **Overhead** keeps the current 3D framing. An outdoor approach can use Follow before entering an Overhead room.

| Visit IDs | Default trial | What must work |
| --- | --- | --- |
| `home`, `bridge` | Follow outside, Overhead inside | Cottage steps, front door, curved deck, lantern posts, player-built crossing, a companion overtaking and a fast reversal. |
| `forest`, `trail` | Follow | Leaves move out of the sightline. Trunks remain solid. High webs can be spotted and targeted. Look straight down the long path and turn across a chunk boundary. |
| `square`, `fireworks` | Follow → Authored | See the tree from street level. Check presents and bunting from the back. Give the performance its wide shot and return to the correct place. |
| `train` | Follow → Authored | Board from each side of the platform, take an earlier stop, ride to the end and reload. No sideways slide, sudden turn or double character before boarding. |
| `fishing`, `treasure` | Follow → Authored for float or boat | The line, float and shore stay legible. A distant tap on water cannot walk through the bank. The dig cross and completed tick are visible against dark rock. |
| `build`, `greenhouse`, `workshop` | Overhead while placing or working | Place, turn, move, put away and cancel. Confirm the outline still matches the chosen tile. Re-enter the room after a placement. |
| `falls`, `crater` | Follow in open space, Overhead in tight passages | Look under the waterfall, approach the hidden entrance, back out and turn. No view through the map edge or instant disappearance of the cliff. |
| `mine` | Overhead underground | Enter by the actual threshold. Verify ore, signs, cart stop, rails and repair state. Keep warm pools of light at the edge of the frame. |
| `cavern`, `hall` | Existing combat view | See both the boss and telegraphed attacks. Resolve the gate from the save flags. A lamp or column cannot hide the player or remove the only exit cue. |
| `lighthouse`, `lookout` | Follow → Overhead or Authored | Circle the tower. Steps do not admit the player. Telescope direction, horizon, distant water and the exit heading survive a full turn. |
| `school`, `cafe` | Overhead indoors | Door, desk, counter, seat, dialogue and quiz remain usable. Walk away without needing a camera reset. |
| `treehouse`, `mill` | Follow until the existing interaction | Inspect the underside of platforms, backs of sails and repair point. Tall landmarks remain visible through changes of detail. |
| `playground` | Follow on approach, Authored on equipment | Swing, slide, bounce, race and dismount. The camera must never inherit the equipment’s vertical movement. |

### All eight games

Keep the camera and screen-relative input that belong to each game. Start each facing away from the original north direction, leave during the instructions, then start again and finish it. Check keyboard and touch, a missed attempt, replay and exit. A held movement from the island must never select the first answer or lane.

| Practice visits | Specific check |
| --- | --- |
| `keepy`, `puddles`, `race` | A rising balloon, jump and corner stay in frame. The camera adds no timing delay. |
| `hide`, `claw` | Screen coordinates line up with the hiding place or the prize. A drag never starts a world orbit. |
| `snowball`, `targets` | Aim and the visible target agree, including near both edges. |
| `minecart` | Left still means screen left. Keep the 7 to 8.4 speed curve and temporary slowdown on bumps. Test entering at the repaired railway as well as starting from practice. |

### Story checks beyond the visits

- Walk through a complete conversation marked **!**. Test a reward, a full bag and a new task from the same speaker. The cue must match the choice the player can make now.
- Carry an unrelated item at each kind of repair site. Test too few supplies, just enough, a cancelled choice and a reload. At the broken rails, use six cobblestone exactly once and board only after the track is complete.
- Find the dig site from a low angle in darkness. Check an already-open stone gate, the King’s Hall exit, and a quest in another area. Keep the destination fixed while the hero moves round a rock.
- Deliver the requested animals through a gate with a pet and a friend nearby. Face the camera back down the path. One animal cannot appear in two places or cover the hero’s head.
- Join a test meadow with two players. Check name labels, nearby prompts, disconnect and reconnect, and different views at each end. One player’s camera has no effect on the other.
- Relight the star after seven shards. Watch the fireworks and all friend groups, letter, photograph, credits and return. Replay the celebration from the tree. Check reduced motion, skip, interruption, reload and single rewards.

## Artwork at the new height

Make contact sheets for the 14 heroes walking away from the lens, turning, holding a lantern or tool and standing beside a follower. Check backpacks, hair, hats, ears, tails, hands and soles. For the full cast, compare side and back poses against the [existing character sheets](../3d-art.md) before commissioning replacements.

For each outdoor landmark, take front, side, rear, low and distant views in daylight and at night. Check roof undersides, missing rear walls, flat flower cards seen edge-on, floating snow, lamp housings, rail joints and the far edge of the sea. Give the player landmarks at walking height. A bright window, a gap in the hedge or a lamp at the far bank should explain a route before the arrow has to.

Classify defects as **blocks play**, **misleads**, or **cosmetic**. Fix holes and missing solid faces on the asset itself. Preserve the collision footprint unless a matching game-rule change has been reviewed. Keep a simple landscape silhouette beyond reachable water. A distant decorative island must never look like the signed destination.
