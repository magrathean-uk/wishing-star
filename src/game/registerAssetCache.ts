import type Phaser from 'phaser';

const DELAY_MS = 1000;
const IDLE_TIMEOUT_MS = 2000;

/**
 * Register only the hosted worker, after the title has been drawn and the browser has had a chance to paint it.
 * Failure to register never blocks the game. A hidden page waits until it is visible again.
 */
export function installAssetCache(
  game: Phaser.Game,
  hosted: boolean,
  win: Window = window,
  doc: Document = document,
): () => void {
  const location = win.location;
  if (
    !hosted ||
    !win.isSecureContext ||
    location.protocol !== 'https:' ||
    !['/game/', '/game/index.html'].includes(location.pathname) ||
    !('serviceWorker' in win.navigator)
  )
    return () => {};

  let stopped = false;
  let titleDrawn = false;
  let frame = 0;
  let timer = 0;
  let idle = 0;

  const cancelScheduled = () => {
    if (frame) win.cancelAnimationFrame(frame);
    if (timer) win.clearTimeout(timer);
    if (idle && win.cancelIdleCallback) win.cancelIdleCallback(idle);
    frame = 0;
    timer = 0;
    idle = 0;
  };

  const stop = () => {
    if (stopped) return;
    stopped = true;
    cancelScheduled();
    game.events.off('postrender', onRender);
    game.events.off('destroy', stop);
    doc.removeEventListener('visibilitychange', onVisibility);
    win.removeEventListener('pagehide', stop);
  };

  const register = () => {
    idle = 0;
    if (stopped || doc.hidden) return;
    // Recheck navigation before creating a worker. Both URL and scope stay on this origin.
    if (!['/game/', '/game/index.html'].includes(win.location.pathname)) {
      stop();
      return;
    }
    try {
      void win.navigator.serviceWorker.register('/game/sw.js', { scope: '/game/' }).catch(() => {});
    } catch {
      // A disabled or unavailable service-worker implementation must not interrupt startup.
    }
    stop();
  };

  const schedule = () => {
    if (stopped || doc.hidden || !titleDrawn || frame || timer || idle) return;
    frame = win.requestAnimationFrame(() => {
      frame = win.requestAnimationFrame(() => {
        frame = 0;
        if (stopped || doc.hidden) return;
        timer = win.setTimeout(() => {
          timer = 0;
          if (stopped || doc.hidden) return;
          if (win.requestIdleCallback) idle = win.requestIdleCallback(register, { timeout: IDLE_TIMEOUT_MS });
          else register();
        }, DELAY_MS);
      });
    });
  };

  const onVisibility = () => {
    if (doc.hidden) cancelScheduled();
    else schedule();
  };

  const onRender = () => {
    if (!game.scene.isActive('Title')) return;
    titleDrawn = true;
    game.events.off('postrender', onRender);
    schedule();
  };

  game.events.on('postrender', onRender);
  game.events.once('destroy', stop);
  doc.addEventListener('visibilitychange', onVisibility);
  win.addEventListener('pagehide', stop);
  return stop;
}
