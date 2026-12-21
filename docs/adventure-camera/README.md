# Adventure camera

**Original proposal · 21 December 2026**

The notes below preserve the initial design. For the implemented third-person default, mini-games, tablet controls and performance checks, see [Play the island in 3D](../3d-preview.md).

For the [released 3D game](https://github.com/magrathean-uk/wishing-star/tree/cb28e4170eda4dec02b558a3e1fc209fb83f3f1b). The controls and settings described here are proposals for a future branch.

**Give players a view just behind their chosen hero.** They should be able to see the bridge ahead, steer across it, find the next friend and talk without ever touching the camera controls. Keep the current overhead view one action away. Both views follow the same character through the same saved adventure.

The usual name is **third-person follow camera**. A first-person camera would put the lens at the hero’s eyes and hide much of the character the player picked. Here, the player sees the hero from behind, including their outfit, tools and animations. The first test should answer a simple question. Can an eight-year-old get to the other side of the river without fighting the camera?

## What a player would see

| Choice | Behaviour |
| --- | --- |
| Classic | The current 2D renderer and its controls. Keep it for players who choose it and machines that need it. |
| Overhead | The current 3D view. Keep it as the starting view for the first release of this option. |
| Adventure | A following 3D view for ordinary outdoor exploration. Let players turn, centre and switch back. |
| Look closer | Try a nearer distance in Adventure after the first playtest. Keep detailed free framing in the existing photo mode. |

In the pause menu, show **Camera → Overhead / Adventure** only where the 3D game supports it. Use two stills of the same bridge with the same hero. Try **“See the paths around you”** and **“Walk behind your hero”**. Keep a quick return to Overhead available even if the camera has hit a wall. A player in a 2D session keeps the existing view selection route.

## Where to start

Wait for the current story, art, saves and controls to be accepted for release. Record the exact good version, clean saves for testing and device results. Work on a separate branch with an opt-in preview. The public and class builds keep their current behaviour until the checks below pass.

**First playable trip** · Start outside the house, walk to the snowy footbridge, turn back halfway, talk to a friend, collect something and go through a real doorway. Try it again with a short hero and a tall hero. Use the bridge visit for quick repeats. Bring back the overhead view at the threshold and restore Adventure on the way out. Close the page, continue, then reopen the same save in Overhead.

This short trip exposes the hardest dependencies early. A lower camera sees farther, turns tree crowns into obstructions, changes how large people look and allows the player to point at the sky. A convincing still picture would miss every one of those interaction problems.

## Work and decision points

These are planning ranges for one engineer familiar with this codebase, in focused person-days. They include iteration and checks. Device access, classroom sessions and substantial new artwork can add calendar time. Re-estimate at the bridge and after the first full island circuit.

| Order | Work | Effort | Evidence to proceed |
| --- | --- | ---: | --- |
| 0 | Freeze the reference routes and capture existing controls and frame times | 0.5–1 | The same starting state runs on keyboard and touch. |
| 1 | Prototype the lens, walking and a reliable way back to Overhead | 0.5–1 | A short recording shows forward, reverse, turn, stop and reset with two heroes. |
| 2 | Make the bridge trip playable, including obstruction, taps, guidance and touch | 2–4 | A player can cross, turn, talk and enter the house. Old saves round-trip. |
| 3 | Cover the outdoor island, horizon, lighting, scenery loading, combat and cast | 4–7 | Complete the [place checks](places.md) on the lowest intended graphics setting. |
| 4 | Integrate camera handovers, activities, accessibility, the ending and recovery | 2–4 | Every transition restores input and the correct camera. Both views finish the story. |
| 5 | Test, tune, repeat with players, check the build and rehearse rollback | 2–5 | Meet the [release checks](verification.md) on actual target hardware. |

Allow **11–22 person-days** for the optional outdoor view through a release candidate. A camera proof in a few hours is plausible. The larger estimate covers the parts players rely on between demonstrations. The biggest uncertainties are what the island looks like at eye level and how much distant detail the slower laptop can draw.

Keep one owner for the camera and frame order. Once the projection and control contracts are stable, scenery artists can work on the route captures while another developer prepares the input and save checks. Review the first route together before widening the change.

## What stays together

Reuse Phaser for scenes and controls, Three.js for the island, and the existing game rules, 79 character designs, 14 hero choices, 114 quests and eight mini-games. Keep character identity, resources, quest flags, enemy timing, door tests and shared play independent of camera position. Audit the models from behind before promising every costume will work unchanged.

Three larger features deserve separate decisions after the outdoor trial.

- **Walk inside at shoulder height.** Budget this room by room. Small interiors need ceilings, complete walls, space for the camera and different conversation framing.
- **Climb or jump freely.** Multiple walkable heights at one location would change the map, pathfinding, the enemies, followers, save positions and multiplayer. Start with the present slopes and shaped bridge decks.
- **See through the hero’s eyes.** This would need new near-field art, different interaction and combat cues and a fresh comfort trial. It is outside the proposed follow view.

## Implementation notes for a future branch

1. [Controls, interaction and camera ownership](controls.md) describes what every input does and when to return control.
2. [Projection, collision and rendering](rendering.md) maps the work to the code and gives initial tuning values.
3. [Places and activities](places.md) lists the scenes to inspect and the fallback for each one.
4. [Verification and rollout](verification.md) sets out the proof, performance targets and rollback.

If the bridge trial needs constant manual steering or runs poorly, keep Overhead as the default and fix that trial first. A narrower release can offer Adventure as a scenic walk in practice visits while the full game keeps its present controls.
