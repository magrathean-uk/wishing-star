// The stress test for the iPad (?soak on the public guest game): the game plays itself for two hours, tours every
// place, opens menus and mini-games, and keeps a report of freezes, errors, restarts and saves. It plays in save slots
// of its own (viewMode.ts), so nobody's game is touched. Keys go in the way the iPad's own buttons send them.
import type Phaser from 'phaser';
import type { Cmd, Game } from '../core/types.ts';
import { art } from '../game/assets.ts';
import { readSlot } from '../game/save.ts';
import { sendKey } from '../game/touch.ts';
import { savePrefix } from '../game/viewMode.ts';
import { type Log, add, batch, logText, newLog } from './soakLog.ts';
import { type Report, newReport, resumeReport, summary, tour, verdict } from './soakReport.ts';

const STORE = `${savePrefix}report`;
const LOG = `${savePrefix}log`;
const ARROWS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
/** each opens a page of its own: bag, quests, map, journal, pause */
const MENUS = ['KeyE', 'KeyQ', 'KeyM', 'KeyK', 'KeyP'];
const MINIS = ['keepy', 'puddles', 'hide', 'race', 'claw', 'snowball', 'minecart', 'targets'];

interface World {
  g?: Game;
  initialAssets?: unknown;
  areaHold?: unknown;
  keys: { send(c: Cmd): void };
  view?: { renderer?: { info: { memory: { textures: number; geometries: number } } } };
}

const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]!;

function load<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}
function store(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // a full store: the test goes on, and the report stays on screen
  }
}
const loadLog = (): Log => load<Log>(LOG) ?? newLog(Math.random().toString(36).slice(2, 7));

/** Lines go to the server one request at a time; a line it did not take is offered again. */
function sender(log: Log): { write(line: string): void; flush(): Promise<void>; ok(): boolean } {
  let busy = false;
  let ok = true;
  const flush = async () => {
    store(LOG, log);
    if (busy) return;
    busy = true;
    try {
      for (let i = 0; i < 6; i++) {
        const part = batch(log);
        if (!part) break;
        const reply = await fetch(`manifest.webmanifest?soaklog=${log.id}&d=${encodeURIComponent(part.text)}`, {
          method: 'HEAD',
          cache: 'no-store',
          keepalive: true,
        });
        if (!reply.ok) throw new Error(`status ${reply.status}`);
        log.sent = part.upto;
        store(LOG, log);
        ok = true;
      }
    } catch {
      ok = false;
    }
    busy = false;
  };
  return {
    write: (line) => add(log, `${new Date().toISOString().slice(11, 19)} ${line}`),
    flush,
    ok: () => ok,
  };
}
/** Only the test's own keys go. */
function forget(): void {
  for (const k of Object.keys(localStorage)) if (k.startsWith(savePrefix)) localStorage.removeItem(k);
}

function box(css: string): HTMLDivElement {
  const el = document.createElement('div');
  el.style.cssText = `position:fixed;z-index:99999;font:600 15px/1.45 system-ui,sans-serif;color:#fff;${css}`;
  document.body.append(el);
  return el;
}
function button(label: string, act: () => void): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = label;
  b.style.cssText = 'font:700 18px system-ui,sans-serif;margin:8px;padding:12px 24px;border-radius:12px;border:0';
  b.addEventListener('click', act);
  return b;
}

export function startSoak(game: Phaser.Game): void {
  const wanted = Number(new URLSearchParams(location.search).get('soak'));
  const minutes = wanted > 0 ? wanted : 120;
  const found = load<Report>(STORE);
  const card = box(
    'inset:0;background:#10131ff2;display:flex;flex-direction:column;align-items:center;justify-content:center;' +
      'text-align:center;padding:24px',
  );
  const head = document.createElement('h2');
  head.textContent = 'iPad stress test';
  const words = document.createElement('p');
  words.style.maxWidth = '34em';
  card.append(head, words);
  const begin = (r: Report) => {
    clearTimeout(auto);
    card.remove();
    run(game, r, loadLog());
  };
  const fresh = () => {
    forget();
    begin(newReport(minutes, navigator.userAgent, buildName()));
  };
  let auto: ReturnType<typeof setTimeout> | undefined;
  if (found && !found.done) {
    words.textContent =
      `The last test stopped at minute ${Math.round(found.ran / 60000)} without finishing: the page was reloaded or ` +
      'closed. It carries on by itself in 15 seconds and notes the restart.';
    const carryOn = () => begin(resumeReport(found));
    card.append(button('Carry on', carryOn), button('New test', fresh));
    auto = setTimeout(carryOn, 15000);
  } else {
    words.textContent =
      `The game plays itself for ${minutes} minutes in a save of its own. Plug the iPad in, set Auto-Lock to Never ` +
      'and leave this page in front.';
    card.append(button('Start', fresh));
    if (found) card.append(button('Last report', () => show(found, loadLog())));
  }
}

function buildName(): string {
  return document.querySelector<HTMLMetaElement>('meta[name="star-build"]')?.content ?? 'dev';
}

/** The whole report over the game, with a button that copies it and its log. */
function show(r: Report, log: Log): void {
  const panel = box('inset:0;background:#10131ff7;overflow:auto;padding:24px;-webkit-overflow-scrolling:touch');
  const text = document.createElement('pre');
  text.style.cssText =
    'white-space:pre-wrap;font:14px/1.5 ui-monospace,monospace;user-select:text;-webkit-user-select:text';
  text.textContent = summary(r);
  const copy = button('Copy report', () => {
    void navigator.clipboard?.writeText(`${summary(r)}\n\n${JSON.stringify(r)}\n\n${logText(log)}`).then(
      () => (copy.textContent = 'Copied'),
      () => (copy.textContent = 'Could not copy: take a screenshot'),
    );
  });
  panel.append(
    copy,
    button('Close', () => panel.remove()),
    text,
  );
}

function run(game: Phaser.Game, r: Report, log: Log): void {
  const out = sender(log);
  const minute = () => (r.ran / 60000).toFixed(1);
  const note = (line: string) => out.write(`m${minute()} ${line}`);
  const urgent = (line: string) => {
    note(line);
    void out.flush();
  };
  urgent(
    `${r.restarts.length ? `RESTART ${r.restarts.length}` : 'START'} log=${log.id} build=${r.build} minutes=${r.minutes} ` +
      `screen=${innerWidth}x${innerHeight}@${devicePixelRatio} ${r.device.slice(0, 160)}`,
  );
  store(STORE, r);
  const hud = box(
    'top:4px;left:50%;transform:translateX(-50%);background:#000c;border-radius:20px;padding:5px 14px;' +
      'white-space:nowrap;font-size:13px',
  );
  hud.addEventListener('click', () => show(r, log));

  // ---- the screen stays on
  let lock: { released: boolean } | null = null;
  const keepAwake = async () => {
    try {
      const api = (navigator as { wakeLock?: { request(kind: 'screen'): Promise<{ released: boolean }> } }).wakeLock;
      lock = (await api?.request('screen')) ?? null;
    } catch {
      lock = null;
    }
  };
  void keepAwake();

  // ---- frames: only time with the page on screen counts
  let last = 0;
  let jumpedAt = performance.now();
  let frames = 0;
  let where = 'title';
  const frame = (t: number) => {
    if (r.done) return;
    if (!document.hidden && last > 0) {
      const gap = t - last;
      r.frames++;
      frames++;
      r.ran += Math.min(gap, 5000);
      if (gap > 100) r.hitches++;
      if (gap > 300) note(`wait ${Math.round(gap)}ms at ${where}`);
      // a new place takes a moment to arrive: that is loading, not a freeze
      if (performance.now() - jumpedAt < 8000) r.worstLoad = Math.max(r.worstLoad, Math.round(gap));
      else {
        r.worst = Math.max(r.worst, Math.round(gap));
        if (gap > 1000) {
          r.freezes++;
          urgent(`FREEZE ${Math.round(gap)}ms at ${where}`);
          if (r.frozen.length < 40)
            r.frozen.push(`minute ${(r.ran / 60000).toFixed(1)}, ${Math.round(gap)} ms, ${where}`);
        }
      }
    }
    last = document.hidden ? 0 : t;
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  document.addEventListener('visibilitychange', () => {
    last = 0;
    jumpedAt = performance.now();
    urgent(document.hidden ? 'page hidden' : 'page shown');
    if (!document.hidden) void keepAwake();
  });
  const problem = (e: string) => {
    r.errorCount++;
    if (r.errors.length < 30) r.errors.push(`minute ${minute()}: ${e.slice(0, 300)}`);
    urgent(`ERROR ${e} at ${where}`);
    store(STORE, r);
  };
  window.addEventListener('error', (e) => problem(String(e.message)));
  window.addEventListener('unhandledrejection', (e) => problem(String(e.reason)));
  // the graphics memory being taken back is the usual sign of an iPad running short (the event does not bubble)
  document.addEventListener(
    'webglcontextlost',
    () => {
      r.lost++;
      urgent(`GRAPHICS LOST at ${where}`);
      store(STORE, r);
    },
    true,
  );
  document.addEventListener('webglcontextrestored', () => urgent('graphics restored'), true);
  window.addEventListener('pagehide', () => {
    urgent('page closing');
    store(STORE, r);
  });

  // ---- the player
  const world = () => game.scene.getScene('World') as unknown as World | null;
  const overlayOpen = () => !!(game.scene.getScene('UI') as unknown as { overlay?: unknown } | null)?.overlay;
  const releases: { at: number; code: string }[] = [];
  const press = (code: string, ms = 90) => {
    note(`key ${code}${ms > 90 ? ` ${Math.round(ms)}ms` : ''}`);
    sendKey('keydown', code);
    releases.push({ at: performance.now() + ms, code });
  };
  let stops: string[] = [];
  let next = 0;
  const due = { title: 0, act: 0, jump: 20000, menu: 45000, mini: 150000, night: 200000, crowd: 240000 };
  let menu = 0;
  let mini = 0;
  let since = performance.now(); // when she was last free to walk
  let titleSince = 0;
  let miniUntil = 0;
  let night = false;
  const seen = { scenes: '', area: '', mode: '', open: false };

  const reload = (why: string) => {
    r.stuck++;
    urgent(`STUCK ${why}`);
    problem(`stuck: ${why}; the page was reloaded`);
    location.reload();
  };

  const drive = () => {
    const now = performance.now();
    for (let i = releases.length - 1; i >= 0; i--)
      if (releases[i]!.at <= now) sendKey('keyup', releases.splice(i, 1)[0]!.code);
    if (document.hidden) return;
    const scenes = game.scene.getScenes(true).map((s) => s.scene.key);
    const entry = document.getElementById('name-entry');
    if (entry?.classList.contains('open')) return document.getElementById('name-done')?.click();
    const shown = scenes.join(',');
    if (shown !== seen.scenes) urgent(`screen ${shown}`);
    seen.scenes = shown;
    if (!scenes.includes('World')) {
      titleSince ||= now;
      if (now - titleSince > 180000) return reload(`no game after 3 minutes (${scenes.join(',')})`);
      if (now > due.title) {
        due.title = now + 1500;
        jumpedAt = now;
        // Escape gets out of a list or a page of the title; Space then takes the first choice: Play
        press(now - titleSince > 30000 && Math.random() < 0.3 ? 'Escape' : 'Space');
      }
      return;
    }
    titleSince = 0;
    const w = world();
    const g = w?.g;
    if (!w || !g || w.initialAssets || w.areaHold) {
      jumpedAt = now;
      return;
    }
    where = `${g.s.area} ${Math.round(g.s.x)},${Math.round(g.s.y)} (${g.rt.mode})`;
    const act = (what: string, arg?: string | number) => {
      urgent(`do ${what}${arg === undefined ? '' : ` ${arg}`} at ${where}`);
      w.keys.send({ c: 'debug', what, arg });
    };
    if (g.s.area !== seen.area) urgent(`area ${g.s.area}`);
    seen.area = g.s.area;
    if (g.rt.mode !== seen.mode) note(`mode ${g.rt.mode} at ${where}`);
    seen.mode = g.rt.mode;
    if (!stops.length) stops = tour(g.c.areas);
    if (!r.areas.includes(g.s.area)) r.areas.push(g.s.area);
    const open = overlayOpen();
    if (open !== seen.open) note(`page ${open ? 'opened' : 'closed'}`);
    seen.open = open;
    const free = g.rt.mode === 'play' && !g.rt.cut && !open;
    if (free) since = now;
    if (now - since > 120000) return reload(`held for 2 minutes at ${where}`);
    if (now < due.act) return;
    due.act = now + 700;

    if (overlayOpen()) {
      // only Escape and the arrows while a page is open: Space there could choose to leave the game
      due.act = now + 2500;
      return press(Math.random() < 0.3 ? pick(ARROWS) : 'Escape');
    }
    if (g.rt.cut) return act('skip');
    // half a minute for each game, one she walked into herself too
    miniUntil = g.rt.mini ? miniUntil || now + 30000 : 0;
    if (g.rt.mini) {
      if (now > miniUntil) return act('mini');
      due.act = now + 250;
      return press(Math.random() < 0.6 ? 'Space' : pick(ARROWS), 200);
    }
    if (g.rt.mode === 'talk' || g.rt.mode === 'card') {
      if (now - since > 30000) return act('skip');
      return press('Space');
    }
    if (g.rt.mode === 'build' || g.rt.mode === 'fishing') {
      if (now - since > 15000) return press(g.rt.mode === 'build' ? 'KeyB' : 'KeyX');
      return press(Math.random() < 0.5 ? 'Space' : pick(ARROWS), 300);
    }

    if (now > due.crowd) {
      due.crowd = now + 300000;
      return act('crowd', 25);
    }
    if (now > due.night) {
      due.night = now + 240000;
      night = !night;
      return act('time', night ? 680 : 200);
    }
    if (now > due.mini) {
      due.mini = now + 210000;
      jumpedAt = now;
      return act('mini', MINIS[mini++ % MINIS.length]!);
    }
    if (now > due.menu) {
      due.menu = now + 60000;
      due.act = now + 4000;
      return press(MENUS[menu++ % MENUS.length]!);
    }
    if (now > due.jump) {
      due.jump = now + 25000;
      due.act = now + 1500;
      jumpedAt = now;
      return act('tp', stops[next++ % stops.length]!);
    }
    // otherwise she wanders, and now and then does whatever is in front of her
    if (Math.random() < 0.12) return press('Space');
    const hold = 500 + Math.random() * 1500;
    due.act = now + hold;
    press(pick(ARROWS), hold);
  };
  const driver = setInterval(() => {
    try {
      drive();
    } catch (err) {
      problem(`the test itself: ${(err as Error).message}`);
    }
  }, 100);

  // ---- once a second: the saves, the counters and the line at the top
  let saved = readSlot(1) ?? '';
  let unsaved = 0;
  let sampled = Math.floor(r.ran / 60000);
  let ticks = 0;
  let fps = 0;
  const clock = setInterval(() => {
    if (document.hidden) return;
    fps = frames;
    frames = 0;
    const copy = readSlot(1) ?? '';
    if (copy !== saved) {
      saved = copy;
      r.saves++;
      note(`saved ${copy.length} bytes after ${unsaved}s`);
      unsaved = 0;
    } else if (world()?.g) {
      unsaved++;
      r.saveGap = Math.max(r.saveGap, unsaved);
    }
    const memory = world()?.view?.renderer?.info.memory;
    const artMB = Math.round(Object.values(art.bytes).reduce((a, b) => a + b, 0) / 1048576);
    const now = Math.floor(r.ran / 60000);
    if (now > sampled) {
      sampled = now;
      r.samples.push({
        min: now,
        fps,
        artMB,
        textures: memory?.textures ?? 0,
        geometries: memory?.geometries ?? 0,
      });
    }
    if (++ticks % 30 === 0)
      note(
        `beat fps=${fps}${artMB ? ` art=${artMB}MB` : ''} textures=${memory?.textures ?? 0} shapes=${memory?.geometries ?? 0} ` +
          `freezes=${r.freezes} errors=${r.errorCount} saves=${r.saves} areas=${r.areas.length} at ${where}`,
      );
    if (ticks % 4 === 0) {
      void out.flush();
      store(STORE, r);
    }
    const left = Math.max(0, r.minutes - r.ran / 60000);
    hud.textContent =
      `TEST ${Math.floor(r.ran / 60000)}/${r.minutes} min · ${fps} fps · freezes ${r.freezes} · ` +
      `errors ${r.errorCount} · restarts ${r.restarts.length} · saved ${unsaved}s ago` +
      ` · log ${out.ok() ? 'sending' : 'NOT SENDING'}` +
      (lock && !lock.released ? '' : ' · SET AUTO-LOCK TO NEVER');
    if (left > 0) return;
    r.done = true;
    store(STORE, r);
    const end = verdict(r);
    urgent(`DONE ${end.pass ? 'PASS' : `PROBLEMS: ${end.problems.join('; ')}`}`);
    clearInterval(driver);
    clearInterval(clock);
    for (const p of releases) sendKey('keyup', p.code);
    hud.textContent = `TEST FINISHED: ${end.pass ? 'PASS' : 'PROBLEMS'} (tap for the report)`;
    show(r, log);
  }, 1000);
}
