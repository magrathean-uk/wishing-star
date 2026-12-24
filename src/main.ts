import '@fontsource/nunito/latin-700.css';
import '@fontsource/nunito/latin-ext-700.css';
import '@fontsource/fredoka/latin-600.css';
import '@fontsource/fredoka/latin-ext-600.css';
import Phaser from 'phaser';
import type { Game } from './core/types.ts';
import { installDebug } from './debug/debug.ts';
import { followAudioFocus } from './game/audio.ts';
import { installDisplay } from './game/display.ts';
import { calmFullscreen } from './game/fullscreen.ts';
import { installGfxArcs } from './game/gfxArcs.ts';
import { graphicsHelp } from './game/graphicsHelp.ts';
import { installHalfRate } from './game/halfRate.ts';
import { onLeave } from './game/net.ts';
import { installAssetCache } from './game/registerAssetCache.ts';
import { saveOnLeave } from './game/save.ts';
import { Boot } from './game/scenes/Boot.ts';
import { HeroSelect } from './game/scenes/HeroSelect.ts';
import { Title } from './game/scenes/Title.ts';
import { UI } from './game/scenes/UI.ts';
import { World } from './game/scenes/World.ts';
import { previewBuild, soakRun, threeView, useClassicView, viewPreference } from './game/viewMode.ts';
import { installTouch, phoneCard } from './game/touch.ts';

/** The game starts without its own letters rather than wait longer than this for them. */
const FONT_WAIT_MS = 2000;
/** The page's plain "Loading..." goes: the game's own loading screen, or a card, is there instead. */
const clearLoading = () => document.getElementById('loading')?.remove();

async function start(): Promise<void> {
  // a phone gets one calm card instead of the game (D72: iPad or laptop)
  if (phoneCard()) return clearLoading();
  calmFullscreen();
  followAudioFocus(window, document);
  // The 3D code is a large download, so it starts now, beside the fonts. A failure is caught here and answered
  // below, once the fonts are in.
  const bookCode = threeView
    ? import('./game/three/front.ts').catch((error: unknown) => {
        console.warn('Could not load the 3D view.', error);
        return null;
      })
    : null;
  // Fonts should be in before Phaser draws any text, with the Hungarian letters Dad's words may use (no word of his
  // lives in the bundle: D67). A font request that hangs must not keep the game shut.
  const sample = 'Aa áéíóöőúüű ÁÉÍÓÖŐÚÜŰ';
  await Promise.race([
    Promise.all([
      document.fonts.load('700 24px Nunito', sample),
      document.fonts.load('600 48px Fredoka', sample),
    ]).catch(() => undefined),
    new Promise((resolve) => setTimeout(resolve, FONT_WAIT_MS)),
  ]);
  // Rounded shapes cut to their real size, not 100 steps an arc on every frame (gfxArcs.ts).
  installGfxArcs(Phaser);
  // Select a renderer before the first scene. Both views run the same story
  // and use the same writer, personal messages and player service.
  let book = await bookCode;
  if (threeView && !book?.startGraphics(previewBuild || viewPreference === '3d')) {
    if (previewBuild) {
      clearLoading();
      return graphicsHelp(book ? 'webgl' : 'download');
    }
    useClassicView();
    book = null;
  }
  const three = book !== null;
  const scenes = book
    ? [new Boot(book.loadBook), new Title(book.Cover), new HeroSelect(book.Gallery), book.World3D, UI]
    : [Boot, Title, HeroSelect, World, UI];
  const game = new Phaser.Game({
    // The original view can still draw on Canvas if WebGL is switched off.
    type: three ? Phaser.WEBGL : Phaser.AUTO,
    parent: 'game',
    width: 1920,
    height: 1080,
    backgroundColor: '#10131f',
    transparent: three,
    // Phaser otherwise moves just the HUD canvas to a temporary wrapper.
    // Include the sibling 3D scene and the touch elements as well.
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
      ...(three ? { fullscreenTarget: document.documentElement } : {}),
    },
    render: {
      antialias: true,
      antialiasGL: book?.multisample ?? true,
      pixelArt: false,
      roundPixels: false,
      powerPreference: 'high-performance',
      failIfMajorPerformanceCaveat: false,
      batchSize: 4096,
      // Phaser 4 can draw circles and rounded boxes in the shader, with other edges, joins and gradients. The game was
      // drawn with triangles, so keep them. gfxArcs.ts chooses the points; Phaser must not drop any of them again.
      sdfShapes: false,
      pathDetailThreshold: 0,
    },
    fps: { target: 60, smoothStep: false, forceSetTimeOut: false },
    disableContextMenu: true,
    autoFocus: true,
    input: { keyboard: { capture: [32, 37, 38, 39, 40, 9, 8, 191] }, gamepad: false, mouse: false, touch: false },
    audio: { disableWebAudio: false },
    banner: false,
    scene: scenes,
  });
  // on a 200 Hz or faster panel, draw every second refresh (halfRate.ts); nothing changes on slower screens
  installHalfRate(game);
  installDisplay(game);
  installDebug(game);
  installAssetCache(game, !previewBuild && import.meta.env.PROD && import.meta.env.VITE_REQUIRE_PLAYERS === '1');
  // on an iPad: the stick and buttons, taps on menus, the turn card (package 65); nothing on a laptop
  installTouch(game, three, book?.shortcuts);
  // the iPad stress test (?soak): only the guest game has its code, and fetches it only then
  if (import.meta.env.MODE === 'guest' && soakRun) void import('./debug/soak.ts').then((m) => m.startSoak(game));
  // Fit the canvas whenever the window changes (and once more after start, in case the page opened hidden or tiny).
  const refit = () => game.scale.refresh();
  window.addEventListener('resize', refit);
  document.addEventListener('visibilitychange', refit);
  new ResizeObserver(refit).observe(document.getElementById('game')!);
  game.events.once('ready', refit);
  setTimeout(refit, 400);
  // Keep the keyboard: focus the game on any click or key, and forget held keys when the window loses focus.
  window.addEventListener('click', () => {
    // not while the password's hidden box has the iPad's keyboard
    if (!(document.activeElement instanceof HTMLInputElement)) game.canvas.focus();
  });
  window.addEventListener('blur', () => {
    for (const sc of game.scene.getScenes(true)) sc.input.keyboard?.resetKeys();
  });
  document.addEventListener('visibilitychange', () => {
    const ctx = (game.sound as Phaser.Sound.WebAudioSoundManager).context;
    if (ctx && document.hidden) void ctx.suspend().catch(() => {});
  });
  // The page is hidden or closing: the game being played is saved first, so play since the last autosave is kept
  // (net.ts then sends every save that waits). Only while a game is open: the title has nothing to save.
  onLeave.save = () => {
    const g = game.registry.get('game') as Game | undefined;
    if (g && game.scene.isActive('World')) saveOnLeave(g);
  };
  // an iPad drops a page it has hidden: the sound stops at once
  window.addEventListener('pagehide', () => {
    const ctx = (game.sound as Phaser.Sound.WebAudioSoundManager).context;
    if (ctx) void ctx.suspend().catch(() => {});
  });
}
void start();
