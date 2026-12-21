# Projection, collision and rendering

[Plan](README.md) · [Controls](controls.md) · [Places](places.md) · [Verification](verification.md)

The island already uses Three.js 0.187.0, with Phaser 3.90.0 for scenes, UI and game flow. Start within those versions. The proposal needs a second way to view the world, one active camera at a time and one shared render context.

## The seam in the current renderer

| Existing code | Present assumption | Proposed change |
| --- | --- | --- |
| [CameraRig](../../src/game/three/camera.ts) | Orthographic lens, fixed 16∶9, default 20-unit width, pitch 43°, yaw 17°, eye 53 units from the look point. `Framing` and `pose` also serve photos. | Keep this path intact. Add a follow rig and a director that selects the active view. Keep authored scenes in control of their own timing. |
| [World3D](../../src/game/three/World3D.ts) and [Stage](../../src/game/three/stage.ts) | The registry, compass, positions, shot changes, scene lighting and draw calls all reference the existing rig. | Give consumers a stable director reference and one immutable view snapshot per displayed frame. Swapping cameras must never leave a stale registry entry. |
| [Screen](../../src/game/three/screen.ts) | `screenFor` shares WebGL across title, hero selection and world. The scene buffer can shrink independently of the interface. | Reuse it. Continue aligning the surface to the HUD canvas. A view switch allocates no new renderer. |
| [Land](../../src/game/three/land.ts) and [Terrain](../../src/game/three/terrain.ts) | A logical tile has one traversable height. Decks have a special curve. Ground under the hero is clamped separately from decorative terrain. | Use the same standing height for characters and walk targets. Keep a separate physical envelope for camera obstructions. |
| [World projection](../../src/game/three/World3D.ts) and [UI](../../src/game/scenes/UI.ts) | `toScreen` takes 64-pixel map units. Most 3D code takes tile units. Labels often add a constant number of pixels. | Make units explicit. Project feet, head and object anchors from the same pose. Use separate tests for depth, bounds and obstruction. |

Keep the public interface of the current rig while extracting shared projection helpers. Proposed files under `src/game/three/` are `cameraDirector.ts` for shot ownership, `follow.ts` for the desired and resolved poses, `projection.ts` for the view snapshot and `cameraObstacles.ts` for the area query. These names describe future work.

The snapshot should carry the frame and area IDs, camera type, view and projection matrices and their inverses, eye, horizontal right and forward, clipped visible volume, HUD rectangle and any script offset. Return screen coordinates **with** positive view depth and an explicit visibility result. A tap belongs to the last frame actually shown. If its area has since changed, cancel it. Keep the two most recent matrix sets in reusable storage.

## First lens to try

Use one world unit per tile. The game’s `(x,y)` maps to Three.js `(x, height, z=y)`. The table gives starting values to measure, with a level bridge approach as the reference. Record changes alongside the captures.

| Parameter | Trial value | What to look for |
| --- | --- | --- |
| Vertical field of view | 52°, trial range 46–60° | The hero stays readable at laptop and tablet sizes. No change with running speed. |
| Horizontal distance behind the hero | 5.25 tiles | Shorten towards 4.2 for smaller heroes. Never use the tip of a hat to set the distance. |
| Eye above standing ground | 2.55 tiles for a 1.65-unit hero | Sample a stable design height once per hero. Keep breathing, hair, tools and ear animation out of that sample. |
| Pitch | 13° below horizontal | Feet near 74% of the playfield height and the head near 44%. Leave space above for the horizon and below for the bag. |
| Near and far clipping distances | 0.12 and 56 tiles | Keep the near plane clear of walls and hair. Place the distant backdrop before the far cut or draw a separate sky. |
| Assistance | Centred, no side offset, no roll | Start with the same reach on both sides of a doorway. Try an offset only if a held item hides the goal. |

The composition is checkable. On level ground at distance `d`, vertical position as a fraction of screen height is `0.5 + tan(atan2(eyeHeight − pointHeight, d) − pitch) / (2 tan(verticalFov / 2))`. Actual play should use matrix projection. Compare the [roster heights](../../src/game/three/cast/roster.ts) with visible costume bounds and check every playable hero. Use a damped pivot around upper torso height. Aim a little ahead on straight paths only when the feet stay inside the safe region.

[Three.js PerspectiveCamera](https://threejs.org/docs/pages/PerspectiveCamera.html) defines the field in vertical degrees. Use the fitted playfield aspect. Recompute the projection on resize, orientation, changing lens or zoom. Changing just the rendering resolution should leave the framing unchanged. [Cinemachine’s follow rig](https://docs.unity.cn/Packages/com.unity.cinemachine%403.1/manual/CinemachineThirdPersonFollow.html) gives a useful model for separating target, shoulder and camera distances. Use those concepts within Three.js.

## Order of work for each frame

1. Consume controls and advance fixed simulation ticks as described in [Controls](controls.md). Reconcile cuts, area swaps, paused states and input ownership.
2. Interpolate the hero’s previous and current logical position with the existing `alpha`. Sample `Land.height` at that point. Derive the anchor from the stable body height. Freeze tracking for a paused game.
3. Derive the intended heading from the last trustworthy displacement. Unwrap yaw along the shortest arc. Smooth horizontal lag and vertical lag separately, using elapsed seconds and [frame-independent damping](https://threejs.org/docs/pages/MathUtils.html). Start around 0.12 s response horizontally and 0.2 s vertically. Clamp long frame gaps. Snap on teleport, new save, area change or recovery from a hidden tab.
4. Resolve obstructions between anchor and desired eye. Position the camera, update matrices, then publish one snapshot. Reset its history on an authored cut. Never interpolate raw orthographic and perspective matrices.
5. Select visible and soon-needed chunks. Update poses, contact shadows, lights, effects, water and HUD anchors from the same snapshot. Draw the world once, followed by the existing UI. Publish the displayed snapshot to the input layer.

On a change of projection, cut under an existing door fade or use a brief soft fade from the last rendered frame. Avoid rendering the island twice to blend views. With reduced motion use a stable cut.

## Keeping the lens out of walls

A centre ray can clear a lamp post while a corner of the view enters solid stone. The [Godot spring arm explanation](https://docs.godotengine.org/en/stable/tutorials/3d/spring_arm.html) shows the advantage of sweeping the near-plane footprint. This project has a tile map and instanced scenery, so begin with a bounded query.

1. Build an area index from persistent object footprints, building height ranges, wall volumes, rock and tree trunk bounds, bridge posts, terrain and room limits. Fetch by tiles touched by the boom. A hidden draw batch must never remove a wall from this index. Invalidate entries on building, chopping, opening gates, repairs and area disposal.
2. Sweep a sphere or rounded volume from the anchor towards the intended eye. For near distance `n`, the near rectangle’s half-height is `n tan(fov / 2)` and its half-width is that times aspect. Allow for the distance to that plane and a small margin. At the trial lens start around 0.22–0.25 tiles. Intersect expanded boxes and sample the actual terrain along the sweep. Ignore the hero, followers, particles and soft leaves.
3. Resolve the closest valid distance immediately on approach. Smooth the outward return only after roughly 0.15 seconds of continuous clearance. Recheck the final pose including the motion between two frames. Never damp a camera through a closed wall.
4. If the eye would enter the character, try a modest lift and steeper pitch within collision limits. Test both the face and feet. If that still fails, use the safe overhead pose with matching input until the obstruction clears. Require stable space before returning. Repeated failure in the same corner should leave the safe view latched until the player moves away.
5. For leaves and low branches, adapt the existing openings around the hero and nearby companions. Test both approaches to a bridge. Never make a solid wall traversable or reveal a hidden quest target merely to improve a shot.

**Important paired change.** [ScenicPaint](../../src/game/three/sculpt.ts) cuts openings around camera-space points. [blocksSight](../../src/game/three/sightline.ts) repeats that logic for picking. In perspective use centres and widths projected at their depths, keep the foreground depth comparison, and test both paths against the same samples. Otherwise a visible face can be impossible to tap, or a wall can become clickable through a gap.

## Picking a point on a slope

[PointControl](../../src/game/three/pointer.ts) already raycasts actors. Its floor calculation currently unprojects a point and moves along a common camera direction five times. A perspective ray changes direction for each pixel.

- Convert the pointer through the actual canvas rectangle and letterboxing to the 1920 × 1080 HUD. Ignore points in the bars. Compute normalised coordinates `(x / 960 − 1, 1 − y / 540)` and use [Raycaster.setFromCamera](https://threejs.org/docs/pages/Raycaster.html) with the displayed snapshot.
- Clip the ray to a bounded patch of the current map. Reject sky, near-horizontal misses and points behind the eye. Traverse touched cells front to back. Test bridge decks before the water below, the standing surface, valid shorelines and the nearer solid blocker. Refine the nearest crossing inside its cell. When no valid destination exists, give a short visual cue and consume no action.
- Compare actor candidates using projected feet, torso and crown. Use a minimum comfortable touch region, actual mesh hits, depth and the shared cover test. Foreground followers should lose ties to the visible quest speaker. A generous margin cannot reach through a wall.
- Subtract any script offset once. Send the selected position through [clickAt, pathTo and Walk](../../src/game/three/walk.ts). Let the existing reach, cost, collision and doorway checks decide the result. The picker may request an action, never grant a reward or move a character directly.

## Where the star goes

Keep the goal selection in the [guide](../../src/core/guide.ts) and the door choice in [UI](../../src/game/scenes/UI.ts). Persist the destination in world space. Given the vector from the eye to that target, test camera-space depth and the clip volume **before dividing by the homogeneous coordinate**. A point behind the lens can otherwise mirror across the screen.

| Target | Display |
| --- | --- |
| Visible and reachable | Project its actual anchor, with a small constant screen gap. At handover distance let the action prompt win. |
| Ahead, outside the safe HUD rectangle | Intersect the projected direction with the safe edge using [edgeBearing](../../src/game/ui/bearing.ts). Preserve the existing exclusions for hearts and hotbar. |
| Behind | Use the horizontal direction from hero to target dotted against camera right and forward. In screen coordinates the components are right and negative forward. Directly behind means down. Retain the previous side around the 180° tie to avoid flicker. |
| Behind a wall or in another area | Use the valid next passage or door supplied by the guide. When no door exists, keep the written goal. Never place a star on a different floor’s coordinates. |

Use a small boundary hysteresis when switching from star to edge cue. On rotation the *destination* stays fixed and the indicator moves with the camera. Put a character’s label, quest badge and action ring on the same displayed pose. Apply that rule to [crest sizes](../../src/game/three/crest.ts), [meadow labels](../../src/game/three/gathering.ts), coins, the quiver and boss markers. Measure world units per HUD pixel at each anchor, independently of render-buffer size.

## Seeing further without drawing the whole island

The current [ViewBounds](../../src/game/three/streaming.ts) describes a tilted rectangle. Its half-height and radius derive from a single width. Simply lowering the pitch leaves gaps or loads a large, mostly invisible circle. There is a second cost. [Sightlines.update](../../src/game/three/sightline.ts) disables its instance ordering optimisation for a non-orthographic camera. A lens swap alone could submit every tree in a batch.

### Select in three passes

1. **Prepare.** Keep the [12-tile terrain chunks](../../src/game/three/terrain.ts). Intersect the camera frustum with a conservative height range and a finite sight distance. Use the resulting footprint to shortlist chunks. Include a small disc around hero and camera for collisions and sudden reversals. Include tall roofs even when their bases sit outside the view.
2. **Draw.** Build the [frustum](https://threejs.org/docs/pages/Frustum.html) from projection × view. Test expanded world-space boxes first per chunk, then for costly instances. Pad for leaf wind, animation and shadow casters. Reuse the [scenery batches](../../src/game/three/scenery.ts), including their slot, colour and impact mappings. Recompute dirty bounds when an instance moves. [Three.js InstancedMesh](https://threejs.org/docs/pages/InstancedMesh.html) describes which bounds need explicit updates.
3. **Prepare the next turn.** Extend the warm area in the direction of travel and recent yaw. Include both bridge and railway approaches. Keep the existing five-tile warm margin and `hasWarmBudget` as the first comparison. Spend spare time on the next missing chunk or material. On a warp, prioritise essential floor, actor and building silhouettes before revealing the scene. Stop warming work from the old area.

As a first comparison, draw detailed objects within 10 tiles, simplified trees and houses through 24, and silhouettes through about 44. Fade distant shapes into a sky and sea band before the far cut. Use projected size and a margin when changing detail, so a tree does not flicker between versions. The distances are trial settings. Keep a readable landmark longer than small flowers. Keep quest interactables, solid faces and enemies readable at gameplay distance on every setting.

A camera can now see beyond the current enemy spawn rectangle. [Mob spawning](../../src/core/mobs.ts) uses a fixed 24 × 13.5 area with a margin. The [discovery map](../../src/core/island.ts) also follows the player. Rotating the lens must never roll extra encounters, uncover the map, grant a visit or hide an active attack. Test distant spawns in clear sight. If a new creature appears abruptly, soften its entrance only while distant and outside attack range. Leave game time, damage windows and spawn decisions unchanged.

### Which render passes need work

| Pass | First working version | Before widening access |
| --- | --- | --- |
| [Water](../../src/game/three/water.ts) | The mirror currently owns an orthographic camera. Use the existing surface colour, waves and highlights with a deliberate sky reflection in Adventure. Clear stale mirror data when switching. | Trial a mirrored perspective lens with the correct vertical orientation, water-plane clipping and its own visible set. Test the far bank and underside of a bridge. Keep the cheaper version where the second draw misses budget. |
| [Lighting](../../src/game/three/lighting.ts) and shadows | Replace `rig.width` falloffs and constant pixels-per-height with visible depth, actual projected size and distance. Keep luminous lamp surfaces when a real light is reassigned. | Preserve the off-screen shadow casters that reach the visible floor. Exercise torch handovers, sunlight and bank reflections during a full turn. |
| [Weather](../../src/game/three/atmosphere.ts) | Revisit the shader’s projection-scale test, view depth and current `rig.look` centre. Keep flakes away from the near plane, faces and HUD. | Check rain streak direction, blizzard readability, night silhouettes and a level horizon at both zoom limits. |
| [Characters](../../src/game/three/actors.ts) and [effects](../../src/game/three/finish.ts) | Check visibility against the full figure. Draw small props at a size derived from depth. The main finish pass already handles both lens types. | Exercise tablet and desktop paths, depth fog, particles, contact shadows and camera reset. Keep shallow depth of field for intentional shots. |
| [Interiors](../../src/game/three/court.ts), portraits and photos | Retain the orthographic room backdrop and portrait cameras. Store the follow pose separately from the photo framing. | Verify portrait disposal and restore the exact heading after a photo. Avoid changing the title, book, cutscenes and 2D path to accommodate one world camera. |

On constrained hardware use a single main world pass first. Keep the existing [render scaling](../../src/game/three/screen.ts) and a sharp UI. Reduce distant detail, reflection frequency, shadow updates and particle density before sacrificing locally useful clues. See [MDN’s WebGL performance guidance](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices).

Rehearse the station approach after each material change. Prepare the few known shader variants while there is time, using [WebGLRenderer.compileAsync](https://threejs.org/docs/pages/WebGLRenderer.html) where appropriate on the existing renderer. Avoid compiling the full island in response to the camera button. Retire old-area bounds, scratch targets, listeners and temporary geometry alongside Stage. Respect ownership of shared models and textures as described in [Three.js resource disposal](https://threejs.org/manual/pages/how-to-dispose-of-objects.html).
