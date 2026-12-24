<p align="center">
  <img src=".github/icon.png" width="96" height="96" alt="">
</p>

<h1 align="center">Amelia and the Wishing Star</h1>

<p align="center">A cosy 3D quest game for the browser, made as a Christmas 2026 present.</p>

<p align="center">
  <a href="https://magrathean.uk/game/play/"><strong>Play as a guest</strong></a> ·
  <a href="https://magrathean.uk/game/">Class sign-in</a> ·
  <a href="https://github.com/magrathean-uk/wishing-star/tree/main/docs">Documentation</a> ·
  <a href="https://github.com/magrathean-uk/wishing-star/blob/main/README_FOR_DAD.md">Host notes</a>
</p>

- Browser game built with **Three.js**, **Phaser 4** and **TypeScript**, bundled with Vite.
- Play with a keyboard or use the on-screen controls on a landscape tablet.
- Press **Space** near a repair to use supplies straight from the bag. Press **H** for a hint or **P** to save.
- Story, names and letters are data. `src/data/personal.json` holds the words of this game, and everyone who plays as a guest reads them. For your own version, copy it to `src/data/personal.local.json`, which Git ignores, and write your own there; the home and class builds then use it.

> [!NOTE]
> Guests can play the whole story without an account. Guest saves stay in this browser profile. On a shared computer, use **Class sign-in** for a separate school game. See [saving and switching devices](README_FOR_DAD.md#joining-a-hosted-game) and [device checks](docs/reliability.md).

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

Open the address it prints in Chrome. The full game starts in 3D. If WebGL 2 is unavailable or the browser reports a known software renderer, it starts in the original 2D view. Add `?view=2d` to choose Classic or `?view=3d` to try 3D with WebGL 2.

### Continue an existing game

Use the same browser profile, address and player as before, then choose **Continue**. The 3D and 2D views share the same story slots. Save before closing a tab. On a new address, use **Options → Saved games → Keep a copy** at the old address, then **Put a copy back** in a free slot at the new one. For a hosted game, follow the [player guide](README_FOR_DAD.md#joining-a-hosted-game).

### Try a short visit

For a separate demo, run `npm run dev:3d` and open [the local island](http://127.0.0.1:5183/). **Explore the island** has 24 visits and **Mini-games** has eight practice rounds. To try the demo offline, run `npm run file:3d` and open `dist-3d-file/Amelia-3D.html` in Chrome. The demo has its own saves and built-in story text.

See [3D controls and checks](docs/3d-preview.md) and [how the cast is made](docs/3d-art.md).

In 3D, walk behind your chosen hero. On a tablet, drag on the left to walk and on the right to look around. Tap the compass needle to centre the view. Use **Pause → Camera** or press **V** to switch to Overhead. The [original proposal](docs/adventure-camera/README.md) records the design decisions.

To play on an iPad from a Mac, run `npm run ipad:3d` then open **Play on iPad.command** in `dist-3d-ipad`. See [iPad setup and speed checks](docs/3d-preview.md#play-on-an-ipad).

## Features

- A curious creeper blows up the Wishing Star on top of the Great Tree, and seven shards fly across a patchwork island.
- Explore, gather, craft, build a home and help friends; mobs roam at night.
- Chase the mobs off to win the shards back, then befriend the lonely Creeper King, rebuild the star and light the tree.
- No game over.
- A shared meadow with swings, a trampoline, a slide and a race when played from a players server.
- A Christmas layer from 1 December to 6 January with snow, lights and twelve presents under the tree, one for each morning in the game.

## Security

Report vulnerabilities privately through GitHub's private vulnerability reporting on this repository.

## Licence

The code is under the [MIT licence](LICENSE). The characters from children's television
shows that appear in the game belong to their owners. This is a non-commercial fan project,
not connected with or endorsed by them; their pictures were generated for a private family
present.

## Credits

- Engine: [Phaser](https://phaser.io) (MIT). Audio uses [recordings and soundscapes](art/src/foley/CREDITS.txt) with fallback effects from [ZzFX](https://github.com/KilledByAPixel/ZzFX) (MIT).
- The [Three.js](https://threejs.org/) renderer powers the 3D game under the MIT licence.
- Fonts: Fredoka and Nunito, through Fontsource (SIL Open Font Licence).
- Pictures: generated with an AI image model; nothing was copied from official artwork.
- The original score in `src/game/music.ts` plays through sampled instruments. No show music, songs or episode text are used.
- Code, writing and tests: made with AI coding agents under one product owner.
