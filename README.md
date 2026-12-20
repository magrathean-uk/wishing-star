<p align="center">
  <img src=".github/icon.png" width="96" height="96" alt="">
</p>

<h1 align="center">Amelia and the Wishing Star</h1>

<p align="center">A cosy 3D quest game for the browser, made as a Christmas 2026 present.</p>

<p align="center">
  <a href="https://github.com/magrathean-uk/wishing-star/tree/main/docs">Documentation</a> ·
  <a href="https://github.com/magrathean-uk/wishing-star/blob/main/README_FOR_DAD.md">Host notes</a>
</p>

- Browser game built with **Three.js**, **Phaser 3** and **TypeScript**, bundled with Vite.
- Made for a desktop keyboard in Chrome; also plays on an iPad with on-screen buttons.
- Saves live in the browser, with an optional local or hosted server keeping a second copy; before switching devices, check [where the last save was kept](README_FOR_DAD.md#joining-a-hosted-game).
- Story, names and letters are data in `src/data/personal.json`, so a personal build needs no code changes.

> [!NOTE]
> A release is on hold while the remaining recovery and device checks are open; see [reliability](docs/reliability.md).

## Documentation

[Development and controls](docs/development.md) has the commands, key bindings, source layout
and how to personalise a build. [Reliability and recovery](docs/reliability.md) lists the
checks and open work. [README_FOR_DAD.md](README_FOR_DAD.md) is the host guide: joining a
hosted game, offline play, saving, the players server and iPad use.

Getting started needs Node.js 24.x or 26.x:

```
npm ci
npm run dev
```

Open the address it prints in Chrome. The game uses 3D by default. On a device without WebGL 2 it opens the original 2D view. To choose that view yourself, add `?view=2d` to the address.

## Continue an existing game

Use the same browser profile, address and player as before, then choose **Continue**. The 3D and 2D views share the same story slots. Save before closing a tab. On a new address, use **Options → Saved games → Keep a copy** at the old address, then **Put a copy back** in a free slot at the new one. For a hosted game, follow the [player guide](README_FOR_DAD.md#joining-a-hosted-game).

## Try a short visit

For a separate demo, run `npm run dev:3d` and open [the local island](http://127.0.0.1:5183/). **Explore the island** has 24 visits and **Mini-games** has eight practice rounds. To try the demo offline, run `npm run file:3d` and open `dist-3d-file/Amelia-3D.html` in Chrome. The demo has its own saves and built-in story text.

See [3D controls and checks](docs/3d-preview.md) and [how the cast is made](docs/3d-art.md).

## Features

- A curious creeper blows up the Wishing Star on top of the Great Tree, and seven shards fly across a patchwork island.
- Explore, gather, craft, build a home and help friends; mobs roam at night.
- Chase the mobs off to win the shards back, then befriend the lonely Creeper King, rebuild the star and light the tree.
- No game over.
- A shared meadow with swings, a trampoline, a slide and a race when played from a players server.
- A Christmas layer with snow, lights and a present each morning from 1 December to 6 January.

## Security

Report vulnerabilities privately through GitHub's private vulnerability reporting on this repository.

## Licence

The code is under the [MIT licence](LICENSE). The characters from children's television
shows that appear in the game belong to their owners. This is a non-commercial fan project,
not connected with or endorsed by them; their pictures were generated for a private family
present.

## Credits

- Engine: [Phaser](https://phaser.io) (MIT). Sound effects: [ZzFX](https://github.com/KilledByAPixel/ZzFX) (MIT).
- The [Three.js](https://threejs.org/) renderer powers the 3D game under the MIT licence.
- Fonts: Fredoka and Nunito, through Fontsource (SIL Open Font Licence).
- Pictures: generated with an AI image model; nothing was copied from official artwork.
- Music: composed as code in `tools/music`. No show music, songs or episode text are used.
- Code, writing and tests: made with AI coding agents under one product owner.
