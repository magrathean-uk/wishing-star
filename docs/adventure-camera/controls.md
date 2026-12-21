# Controls and interaction

[Plan](README.md) · [Rendering](rendering.md) · [Places](places.md) · [Verification](verification.md)

**For a class of eight- and nine-year-olds** · A player can finish an ordinary walk using only movement and the usual action button. Turning the view helps them explore. It never becomes a second job.

## First minute

Offer the choice during a safe pause. For the first bridge visit, open Adventure with the hero and bridge in the same frame. Give one short cue, **“Walk towards the bridge.”** Clear it when the player moves. Elsewhere, use the active quest goal. Introduce **“Tap the compass to look ahead”** only after the first turn or if the player is stuck. Give the camera buttons pictures and text labels. Keep Help available without pausing a second time.

Use the existing compass position. Left and right turn the view, the middle centres it. Preserve centre-to-reset in Overhead. Put **Change view** in Pause with a large preview. Try **V** as a direct return between 3D views during free play, after checking keyboard layouts and bindings. Preserve **C** for photos, **Q** for quests, **E** for the bag and **F** for full screen.

| Intent | Keyboard or mouse | Touch |
| --- | --- | --- |
| Walk | Arrows or WASD relative to the view. A left click still sets a route. | Keep the existing movement stick. Trial single taps on clear ground as an optional way to set a route. |
| Look left or right | Keep brackets and comma/period. Try a 30° step per tap in Adventure. Offer left-drag on open ground. Right-click keeps its back or shoot action. | Tap either compass arrow. Optional horizontal drag on empty space away from the stick and action buttons. |
| Look ahead | Tap the compass centre or try **0**. Point down the latest deliberate walking direction, with the entered doorway as the initial reference. | Tap the compass centre. |
| Move nearer or farther | Try the existing wheel and +/− with a small set of comfortable distances. | Offer Near, Usual and Far in Pause. No pinch required. |
| Talk, fix or use | Preserve Space, Enter and the labelled action. Keep X for the bow where applicable. | Preserve the big verb button and direct taps on a visible character. |
| Get the old view back | **V** during free play or Pause → Camera → Overhead. | Pause → Camera → Overhead. |

The [current compass](../../src/game/three/compass.ts), [UI key handling](../../src/game/scenes/UI.ts), [touch controller](../../src/game/touch.ts) and [input sampler](../../src/game/input.ts) should share one list of camera actions. Keep turn buttons as alternatives to dragging, following [W3C guidance on dragging movements](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html).

## Following a turn

Begin with a centred view. The hero’s head and shoulders never drive the lens. Walk animations, breathing, idle glances, emotes, combat knockback, changing outfits and the train’s suspension must leave the horizon steady.

- **Go forward.** Keep the view still while the child walks straight. When they take a bend, ease behind their actual direction of travel. Try a 15° dead zone, at least 0.35 seconds of sustained progress and at most 60° per second of assisted yaw. Tune these values with the route tests.
- **Avoid a steering loop.** Capture the ground bearing of a held movement direction before an automatic turn. Keep that world direction until the player steers again. If the camera keeps rotating the same held stick, the hero will run in a circle. Manual orbit is a deliberate change and can rebase the held direction once per displayed frame.
- **Step sideways or back.** A brief strafe slides across the frame. Reverse keeps the lens still. Give a long lateral walk a gentle catch-up only after real displacement. Ignore blocked motion. Never turn 180° simply because the player backed away from a door.
- **Look around.** A manual turn cancels automatic yaw immediately. After release, hold the chosen angle while idle. Try 1.5 seconds of deliberate forward walking before assistance returns. A tap on centre returns immediately to the assisted setting.
- **Preserve comfort.** Keep roll, head bob, speed zoom, impact shake and forced combat turns off in Adventure. Respect [the existing motion preference](../../src/game/puppet.ts) and the browser preference. Offer fixed heading, explicit turn steps, optional slower turning and a choice of field of view. Avoid forced animated sweeps in reduced motion. [Xbox accessibility guidance on camera movement](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/117) explains why these controls matter.

## One route from input to action

Keep [World3D.update](../../src/game/three/World3D.ts) in charge of the fixed 60 Hz simulation. It currently samples the keys, calls `rig.steer`, lets `pointer.input` update a world route, then calls `step`. Preserve that order.

1. Sample one **displayed** ground orientation for the current input event. Use the horizontal camera basis, free of pitch, artificial shake and cinematic offsets. Accumulate orbit deltas once per display frame. Never replay a drag five times during a slow frame’s catch-up ticks.
2. Apply the Adventure transform only to free-walking keyboard and stick samples. The current quarter-turn steering stays in Overhead. A click route already gives world coordinates. Quiz answers, the cart’s discrete lanes, menu navigation, building cursors and compass actions retain their own screen axes.
3. Apply the movement contract below. Record the actual motion after collisions. The next camera update follows that displacement and the interpolated hero position. On a warp discard previous direction, velocity and pending taps.
4. Keep the logical facing used by doors, tools, the bow and repairs. An orbit by itself changes no action target and consumes no item.

### A speed trap in the existing movement code

[The hero](../../src/core/hero.ts) multiplies both non-zero movement components by `1/√2`. [Walk](../../src/game/three/walk.ts) deliberately compensates for this when following an oblique path. Feeding a rotated unit vector straight in at 45° loses about 29% of walking speed. A tiny rounding error at a cardinal angle can trigger the same branch.

For the first trial, adapt Adventure input at the boundary and keep the simulation unchanged. Normalise keyboard diagonals once. The touch stick currently emits one arrow key at a time with a dead zone and a margin before switching axes. Retain that behaviour for the first trial. A half deflection beyond the threshold still means full walking speed. Consider analogue input separately if players struggle with precise turns. With `mx` rightwards, `my` downwards and `a` the camera boom yaw in radians, the current world convention gives

```text
east  =  mx × cos(a) + my × sin(a)
south = −mx × sin(a) + my × cos(a)
```

Snap components smaller than a tested epsilon such as `1e-6` to zero. If both remain, encode the desired vector with the same `√2` factor as Walk, and only once. Verify that no other system interprets the temporary values as unscaled speed. If that contract proves too fragile, first migrate both callers to one explicit velocity representation with parity tests for Classic, Overhead and click walking.

| Camera yaw | Press Up | Press Right |
| ---: | --- | --- |
| 0° | North | East |
| 90° | West | North |
| 180° | South | West |
| 270° | East | South |

The diagonal facing rule can retain an old direction if even a small component has the same sign. Verify the highlighted prompt against the result of pressing Space at 5°, 45° and 85°. If necessary, derive a stable four-way facing from the dominant axis, retain the previous axis near ties and pass it explicitly for manual follow movement. Keep [the hero action selector](../../src/core/hero.ts) authoritative. The rendered model can face its smooth heading independently.

## Prevent accidental actions

Today the mouse calls `clickWorld` on pointer down, while the touch controller turns a stick direction into keys. Only a mouse supplies the world picking callback. In the Adventure trial, defer an unclaimed primary world click until release. Route any new ground tap through the same picker. Leave the existing HUD and right-click timing alone.

On pointer down, choose a single owner by pointer ID. Prefer a modal, then HUD controls, then the movement stick or world. A contact that starts over the bag, action button or compass stays theirs until release. Track a second finger independently. Reserve the left half of the touch playfield for the floating stick. An unused world contact can become an orbit after roughly 10 CSS pixels of horizontal movement. Only a short release inside the tap radius remains a tap. Cancel large vertical swipes and check the final displacement on release even if the browser sent no move event. Once orbit begins, suppress the final click and prevent mouse emulation firing a second action.

Use [pointer capture and cancellation](https://developer.mozilla.org/en-US/docs/Web/API/Pointer_events) in the existing input handlers. Clear ownership on pointer cancel, lost capture, leaving the page, blur, opening a menu, switching scenes and entering photo mode. Test a held stick with a second finger tapping Fix, a bag drag that crosses the screen edge, a cancelled drag over a villager and an interrupted long press. All four must leave the next tap usable.

## Conversations, combat and guidance

- Keep the existing quest destination or next door. Use the [projection rules](rendering.md#where-the-star-goes). If the player has arrived, let the action label take over. Never let a larger nearby companion steal the target.
- Frame the player and speaker together once. Maintain that shot as the same speaker passes through consecutive quest steps. Keep choices, costs, full-bag feedback and **Not now**. Closing the final line restores the prior view once.
- Give a small, directional threat cue for a nearby active attacker behind the player. Keep the existing attack timings, assist and Normal or Gentle rules. Widen to the established overhead combat framing where seeing several threats is essential. Test with audio muted.
- A repair stays a single explicit choice using materials from the bag. At the mine, the track prompts Fix before it offers Ride. A pointer drag over a star can never authorise spending.

## Who owns the next frame

Keep the preferred view separate from the effective shot. On context loss, suspend world input and use the existing renderer recovery path. Otherwise resolve ownership once per frame, using the first applicable rule. If the selected rig cannot produce a safe pose, fall back to Overhead and change the input mapping on that same frame.

| Situation | Camera and input |
| --- | --- |
| A modal, loading screen or photo session already owns input | Freeze the underlying shot. The top layer alone reads its controls. Resume once and discard stale deltas. |
| Opening, story cut, lookout, finale, train or mini-game | Use its authored camera and controls, including skip and earlier stops. Clear automatic following. |
| Conversation, building, fishing, boss arena, unsupported room or shared activity | Use its tested framing. For the trial, prefer the current Overhead shot. |
| Ordinary walking in an approved outdoor area | Apply the chosen view and its matching steering and picking rules. |
| Any other state | Use Overhead with its original controls. |

On exit recompute the applicable rule from the current game state. A dialogue can finish inside another activity or change the area. Restoring a stale camera saved at the start of the conversation would point into the previous room.
