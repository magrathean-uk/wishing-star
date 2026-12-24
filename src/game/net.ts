// Players mode (D67): when the page is served by play-server --players, there is a player list, a password each and
// one save per player on the server. With no answer from api/players this is the home copy and nothing here runs.
import { localOnly } from './viewMode.ts';

export interface PlayerEntry {
  id: string;
  label: string;
  /** the guest: no password, and the server clears the save every day */
  open?: boolean;
}

export const net = {
  /** the server answered api/players: players mode */
  on: false,
  players: [] as PlayerEntry[],
  /** the player chosen on this computer (kept in the browser), '' for none */
  id: '',
  /** their login, '' when they must type the password (again) */
  token: '',
  /** the login was left here by an earlier page: the title asks "Is this you?" before it opens that game */
  leftOver: false,
};

/** The official hosted build must wait for its players server, never open a home game instead. */
export function playersUnavailable(): boolean {
  return import.meta.env.VITE_REQUIRE_PLAYERS === '1' && !net.on;
}

/** A player without a password: the server's daily guest. */
export function isOpenPlayer(id: string): boolean {
  return net.players.some((p) => p.id === id && p.open === true);
}
const FRESH = 'ws_open_fresh';
let fresh = false; // for a browser with no room for the mark
/**
 * A new login as the guest: a copy left in this browser may be from a day that the server has cleared. The mark is kept
 * in the browser until the server has said whether there is a guest game, so a page loaded again still knows.
 */
export function freshOpenLogin(on?: boolean): boolean {
  if (on !== undefined) fresh = on;
  try {
    if (on === true) localStorage.setItem(FRESH, '1');
    else if (on === false) localStorage.removeItem(FRESH);
    return fresh || localStorage.getItem(FRESH) === '1';
  } catch {
    return fresh;
  }
}

/** The credit line (D68): every player but the hero's own entry, in players mode only. */
export function showCredit(): boolean {
  return net.on && net.id !== '' && net.id !== 'hero';
}
/** The red-haired hero is hers (D71): the class players cannot choose her. The open guest plays the public story. */
export function heroAllowed(hero: string): boolean {
  return hero !== 'ellie' || !net.on || net.id === 'hero' || net.id === 'guest';
}
export function labelOf(id: string): string {
  return net.players.find((p) => p.id === id)?.label ?? '';
}

const api = (p: string) => `${import.meta.env.BASE_URL}api/${p}`;
const auth = (): Record<string, string> => ({ Authorization: `Bearer ${net.token}` });

let rememberedLogin = false;
function remember(): void {
  rememberedLogin = false;
  try {
    if (net.id) localStorage.setItem('ws_player', net.id);
    else localStorage.removeItem('ws_player');
    if (net.token) localStorage.setItem('ws_token', net.token);
    else localStorage.removeItem('ws_token');
    rememberedLogin = !!net.token;
  } catch {
    // storage off: she logs in again next time
  }
}

/** Ask once at the start whether this is players mode, and who played here last. */
export async function probe(): Promise<void> {
  // A guest or a practice visit must not discover or adopt an existing login.
  if (localOnly) return;
  try {
    const r = await fetch(api('players'), { cache: 'no-store', signal: AbortSignal.timeout(5000) });
    if (!r.ok || !(r.headers.get('content-type') ?? '').includes('json')) return;
    const list: unknown = ((await r.json()) as { players?: unknown } | null)?.players;
    if (!Array.isArray(list)) return;
    const players: PlayerEntry[] = list.filter(
      (p): p is PlayerEntry =>
        p !== null &&
        typeof p === 'object' &&
        typeof p.id === 'string' &&
        !!p.id &&
        typeof p.label === 'string' &&
        !!p.label,
    );
    if (!players.length) return;
    net.players = players;
    net.on = true;
  } catch {
    return;
  }
  try {
    const id = localStorage.getItem('ws_player') ?? '';
    if (net.players.some((p) => p.id === id)) {
      discardUploads();
      net.id = id;
      net.token = localStorage.getItem('ws_token') ?? '';
      rememberedLogin = !!net.token;
      net.leftOver = rememberedLogin;
    }
  } catch {
    // nobody remembered
  }
}

export type LoginResult = 'ok' | 'wrong' | 'locked' | 'day' | 'offline';

/** This browser's device key for a player (from an earlier login): it lets her past the daily cap, never alone. */
const deviceKey = (id: string) => `ws_dk_${id}`;

export async function login(id: string, password: string, alive: () => boolean = () => true): Promise<LoginResult> {
  const session = uploadSession.signal;
  let device = '';
  try {
    device = localStorage.getItem(deviceKey(id)) ?? '';
  } catch {
    // storage off: no device key
  }
  try {
    const r = await fetch(api('login'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(device ? { id, password, device } : { id, password }),
      signal: AbortSignal.timeout(20000),
    });
    if (r.status === 429) {
      const j = (await r.json().catch(() => ({}))) as { day?: boolean };
      return j.day ? 'day' : 'locked';
    }
    if (!r.ok) return r.status === 401 || r.status === 400 ? 'wrong' : 'offline';
    const j = (await r.json()) as { token?: string; device?: string };
    if (typeof j.token !== 'string' || !alive() || session.aborted) return 'offline';
    restoreSession(id, j.token);
    if (isOpenPlayer(id)) freshOpenLogin(true);
    try {
      if (typeof j.device === 'string') localStorage.setItem(deviceKey(id), j.device);
    } catch {
      // storage off
    }
    return 'ok';
  } catch {
    return 'offline';
  }
}

/** This browser's id, sent with every save so the server knows a device's own newer save (made once, kept). */
let devId = '';
export function deviceId(): string {
  if (devId) return devId;
  try {
    devId = localStorage.getItem('ws_device') ?? '';
  } catch {
    // storage off: a new id for this page
  }
  if (!/^[a-z0-9]{16,64}$/.test(devId)) {
    const b = new Uint8Array(16);
    crypto.getRandomValues(b);
    devId = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
    try {
      localStorage.setItem('ws_device', devId);
    } catch {
      // storage off
    }
  }
  return devId;
}

/** Install the chosen login, including when the title restores an earlier session after Back. */
export function restoreSession(id: string, token: string): void {
  discardUploads();
  net.id = id;
  net.token = token;
  net.leftOver = false;
  remember();
}

/** Change player: the server forgets the login, and so does this computer. */
export function logout(): void {
  if (net.token) void fetch(api('logout'), { method: 'POST', headers: auth(), keepalive: true }).catch(() => undefined);
  if (otherLogin()) {
    // Somebody else signed in from another tab meanwhile. This page forgets its own login and leaves theirs alone.
    discardUploads();
    net.id = '';
    net.token = '';
    net.leftOver = false;
    rememberedLogin = false;
  } else restoreSession('', '');
}
/** Does this computer remember a login that is not this page's? */
function otherLogin(): boolean {
  try {
    const token = localStorage.getItem('ws_token');
    return !!token && (token !== net.token || localStorage.getItem('ws_player') !== net.id);
  } catch {
    return false;
  }
}

/** Another tab can change the remembered login before its storage event reaches this tab. */
function ownsLogin(): boolean {
  if (!rememberedLogin) return true;
  try {
    if (localStorage.getItem('ws_token') === net.token && localStorage.getItem('ws_player') === net.id) return true;
  } catch {
    return true;
  }
  discardUploads();
  rememberedLogin = false;
  net.token = '';
  return false;
}

/** The login no longer works (401): keep playing on the local copy; the title asks for the password again. */
function lost(): void {
  restoreSession(net.id, '');
}

/** The server's save for the player: its text, null when there is none, or 'login' / 'offline'. */
export async function fetchSave(alive: () => boolean = () => true): Promise<string | null | 'login' | 'offline'> {
  if (!net.token) return 'login';
  const session = uploadSession.signal;
  try {
    const r = await fetch(api('save'), { headers: auth(), cache: 'no-store', signal: AbortSignal.timeout(10000) });
    if (session.aborted || !alive() || !ownsLogin()) return 'offline';
    if (r.status === 204) return null;
    if (r.status === 401) {
      lost();
      return 'login';
    }
    const body = r.ok ? await r.text() : 'offline';
    return session.aborted || !alive() || !ownsLogin() ? 'offline' : body;
  } catch {
    return 'offline';
  }
}

/** The guest's save that this game cannot open goes, so that a new game can start. True when the server took it away. */
export async function dropOpenSave(): Promise<boolean> {
  if (!net.token || !isOpenPlayer(net.id)) return false;
  try {
    const r = await fetch(api('save'), { method: 'DELETE', headers: auth(), signal: AbortSignal.timeout(10000) });
    return r.status === 204;
  } catch {
    return false;
  }
}

/** Dad's personal words, for the hero's own entry only: the text, or null. */
export async function fetchPersonal(url: string): Promise<Response | null> {
  if (!net.token || (net.id !== 'hero' && net.id !== 'guest')) return null;
  try {
    return await fetch(url, { cache: 'no-store', headers: auth() });
  } catch {
    return null;
  }
}

// ---- hosted saves: keep the latest local write until the server accepts it.
interface Pending {
  n: number;
  body: string;
  id: string;
  token: string;
}
const UPLOAD_GAP = 5000;
const MAX_BACKOFF = 60000;
let uploadSession = new AbortController();
let pending: Pending | null = null;
let busy = false;
let timer: ReturnType<typeof setTimeout> | null = null;
let nextStart = 0;
let backoff = UPLOAD_GAP;
let urgent = false;
let paused = false;

export const uploads = {
  accepted: (_n: number, _id: string, _body: string): void => undefined,
  movedOn: (_serverN: number, _id: string): void => undefined,
};

function clearTimer(): void {
  if (timer !== null) clearTimeout(timer);
  timer = null;
}

/** Change of session or tab ownership. An outstanding PUT still owns the pump until it settles. */
export function discardUploads(): void {
  uploadSession.abort();
  uploadSession = new AbortController();
  clearTimer();
  pending = null;
  urgent = false;
  paused = false;
  nextStart = 0;
  backoff = UPLOAD_GAP;
}

export function movedOn(): boolean {
  return paused;
}

export function upload(n: number, body: string, id = net.id, now = false): void {
  if (!net.on || !net.token || !id || id !== net.id || paused) return;
  pending = { n, body, id, token: net.token };
  // A permanent refusal only blocks automatic retries of that particular payload.
  if (nextStart === Infinity) nextStart = performance.now() + UPLOAD_GAP;
  if (now) urgent = true;
  pump();
}

/** Reconnect, Save now and page leave can bring the next attempt forward, including during an earlier PUT. */
export function retryUpload(id = net.id): void {
  if (!pending || pending.id !== id || paused) return;
  urgent = true;
  pump();
}

function pump(): void {
  if (busy || !pending || paused) return;
  if (pending.id !== net.id || pending.token !== net.token || !ownsLogin()) return;
  const wait = nextStart - performance.now();
  if (!urgent && wait > 0) {
    if (Number.isFinite(wait))
      timer ??= setTimeout(() => {
        timer = null;
        pump();
      }, wait);
    return;
  }
  clearTimer();
  urgent = false;
  busy = true;
  nextStart = performance.now() + UPLOAD_GAP;
  void send(pending, uploadSession.signal);
}

async function send(p: Pending, session: AbortSignal): Promise<void> {
  const current = () => !session.aborted && p.id === net.id && p.token === net.token && ownsLogin();
  try {
    const timeout = AbortSignal.timeout(20000);
    const r = await fetch(api('save'), {
      method: 'PUT',
      headers: { Authorization: `Bearer ${p.token}`, 'Content-Type': 'application/json' },
      body: p.body,
      keepalive: p.body.length < 60000,
      signal: AbortSignal.any?.([session, timeout]) ?? timeout,
    });
    if (!current()) return;
    if (r.ok) {
      const ack = await r.json();
      if (!current()) return;
      if (ack?.ok !== true || ack.n !== p.n) {
        backOffUpload();
        return;
      }
      if (pending === p) pending = null;
      backoff = UPLOAD_GAP;
      uploads.accepted(p.n, p.id, p.body);
    } else if (r.status === 401) {
      lost();
    } else if (r.status === 409) {
      const j = await r.json().catch(() => null);
      if (!current()) return;
      paused = true;
      pending = null;
      uploads.movedOn(typeof j?.n === 'number' ? j.n : 0, p.id);
    } else if (r.status === 408 || r.status === 429 || r.status >= 500) {
      backOffUpload();
    } else if (pending === p) {
      nextStart = Infinity;
    }
  } catch {
    if (current()) backOffUpload();
  } finally {
    busy = false;
    if (!pending) urgent = false;
    pump();
  }
}

function backOffUpload(): void {
  nextStart = performance.now() + backoff;
  backoff = Math.min(backoff * 2, MAX_BACKOFF);
}

// ---- the home copy's second copy on disk (package 80, D87)
// The browser can lose its storage (Chrome made G's again on 21 Nov 2026), so the home copy's server keeps a copy of each
// saved game too (api/home/save/N). Nothing here waits on the frame path, and every failure is silent. A server with no
// such route (vite dev and preview, an old server) is given up on after its first "no such route" answer.
const home = { gone: false };

/** A bot's browser (Playwright sets navigator.webdriver; `launch()` also puts TEST in the title): never G's copies. */
export function testRun(): boolean {
  try {
    return navigator.webdriver === true || document.title.startsWith('TEST');
  } catch {
    return false;
  }
}
/** Home copy, a real player's browser, and a server that has the route (so far). */
export function homeCopyOn(): boolean {
  return !localOnly && typeof fetch === 'function' && !net.on && !playersUnavailable() && !home.gone && !testRun();
}
const homeUrl = (n: number) => api(`home/save/${n}`);
const isJson = (r: Response) => (r.headers.get('content-type') ?? '').includes('json');
/** The route is missing, not just a missing copy: the server's own "none" answer is JSON, a missing route's is not. */
function noRoute(r: Response): boolean {
  return r.status === 405 || ((r.status === 404 || r.status === 200) && !isJson(r));
}

const HOME_GAP = 20000;
const homePending = new Map<number, string>();
const homeRevisions = new Map<number, string>();
const homeBlocked = new Set<number>();
const homeRetryable = new Set<number>();
let homeBusy = false;
let sendingSlot = 0;
let homeLast = -1e9;
let homeTimer: ReturnType<typeof setTimeout> | null = null;
let homeFlushWanted = false;
let homeGeneration = 0;
export const homeSync = {
  accepted: (_n: number, _json: string, _revision: string): void => undefined,
  matched: (_n: number, _json: string | null, _revision: string): void => undefined,
  freshBlank: (_n: number, _json: string, _revision: string): boolean => false,
  hasFreshBlankBase: (_n: number, _json: string): boolean => false,
  canRebaseFreshBlank: (_n: number, _local: string, _remote: string): boolean => false,
  canRebase: (_n: number, _local: string, _remote: string): boolean => false,
  isNewRoot: (_n: number, _json: string): boolean => false,
  canSend: (_n: number, _json: string, _base: string): boolean => true,
};

/** A disk copy could not be advanced. The browser copy remains available for export. */
export function homeNeedsHelp(n?: number): boolean {
  return n === undefined ? homeBlocked.size > 0 : homeBlocked.has(n);
}

/** A queued copy remains pending while its PUT is in flight. */
export function homeCopyPending(n: number): boolean {
  return homePending.has(n) || sendingSlot === n;
}

function localValue(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function rememberRevision(n: number, revision: string): void {
  homeRevisions.set(n, revision);
}

export function homeSend(n: number, json: string, now = false): void {
  if (!homeCopyOn()) return;
  homePending.set(n, json);
  if (now) homeFlushWanted = true;
  if (homeRetryable.has(n)) {
    if (!now) {
      retryLater(n, json);
      return;
    }
    // A new checkpoint on Save now also retries a transient failure. Keep
    // the observed revision, and never unblock a genuine disk conflict here.
    homeRetryable.delete(n);
    homeBlocked.delete(n);
  }
  homePump();
}
function homePump(): void {
  if (homeBusy || !homePending.size || !homeCopyOn()) return;
  const next = [...homePending.entries()].find(([slot]) => !homeBlocked.has(slot));
  if (!next) return;
  const [n, body] = next;
  const revision = homeRevisions.get(n);
  if (!revision) {
    homeBlocked.add(n);
    homeBusy = true;
    reconcilePendingHome(n, body, homeGeneration, true);
    return;
  }
  if (!homeSync.canSend(n, body, revision)) {
    homeBlocked.add(n);
    homePending.delete(n);
    homePump();
    return;
  }
  if (!homeFlushWanted) {
    const wait = homeLast + HOME_GAP - performance.now();
    if (wait > 0) {
      homeTimer ??= setTimeout(() => {
        homeTimer = null;
        homePump();
      }, wait);
      return;
    }
  }
  if (homeTimer) clearTimeout(homeTimer);
  homeTimer = null;
  homeFlushWanted = false;
  homePending.delete(n);
  sendingSlot = n;
  homeBusy = true;
  homeLast = performance.now();
  const generation = homeGeneration;
  fetch(homeUrl(n), {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', 'If-Match': revision },
    body,
    keepalive: body.length < 60000,
    signal: AbortSignal.timeout(10000),
  })
    .then((r) => {
      if (generation !== homeGeneration) return;
      const next = r.headers.get('etag');
      if (r.ok && next) {
        rememberRevision(n, next);
        homeBlocked.delete(n);
        homeRetryable.delete(n);
        homeSync.accepted(n, body, next);
      } else if (r.status >= 500 || r.status === 408 || r.status === 429) {
        retryLater(n, body);
      } else if (r.status === 412) {
        homeBlocked.add(n);
        reconcilePendingHome(n, body, generation);
      } else {
        if (noRoute(r)) home.gone = true;
        homeBlocked.add(n);
      }
    })
    .catch(() => {
      if (generation !== homeGeneration) return;
      retryLater(n, body);
    })
    .finally(() => {
      sendingSlot = 0;
      homeBusy = false;
      if (generation === homeGeneration && homePending.size) homePump();
    });
}
function retryLater(n: number, body: string): void {
  if (!homePending.has(n)) homePending.set(n, body);
  homeBlocked.add(n);
  homeRetryable.add(n);
  const generation = homeGeneration;
  homeTimer ??= setTimeout(() => {
    homeTimer = null;
    if (generation !== homeGeneration) return;
    for (const slot of [...homeRetryable]) {
      if (!homePending.has(slot)) continue;
      homeRetryable.delete(slot);
      homeBlocked.delete(slot);
    }
    homePump();
  }, HOME_GAP);
}
function reconcilePendingHome(n: number, body: string, generation: number, busyHeld = false): void {
  void (async () => {
    const remote = await homeFetch(n, undefined, () => generation === homeGeneration, false);
    if (busyHeld) homeBusy = false;
    if (generation !== homeGeneration) return;
    let latest = homePending.get(n) ?? body;
    if (remote === undefined) {
      retryLater(n, latest);
      return;
    }
    if (remote !== null && remote !== latest && !homeSync.canRebase(n, latest, remote)) {
      homePending.delete(n);
      homeBlocked.add(n);
      return;
    }
    if (
      !(await homePrepareReplace(n, () => generation === homeGeneration, remote, true)) ||
      generation !== homeGeneration
    ) {
      retryLater(n, homePending.get(n) ?? latest);
      return;
    }
    latest = homePending.get(n) ?? latest;
    const confirmedEmpty = homeRevisions.get(n) === '"empty"' && homeSync.isNewRoot(n, latest);
    if (remote === null && !homeSync.hasFreshBlankBase(n, latest) && !(busyHeld && confirmedEmpty)) {
      homePending.delete(n);
      homeBlocked.add(n);
      return;
    }
    if (remote === latest) {
      if (homePending.get(n) === latest) homePending.delete(n);
      homeBlocked.delete(n);
      return;
    }
    const refreshed = homeRevisions.get(n);
    if (!refreshed || !homeSync.canSend(n, latest, refreshed)) {
      homePending.delete(n);
      homeBlocked.add(n);
      return;
    }
    homePending.set(n, latest);
    homeBlocked.delete(n);
    homeRetryable.delete(n);
    homeFlushWanted = true;
    homePump();
  })();
}
/** Explicit retry keeps the same revision; only a proven descendant of the same deleted-slot base can rebase a 412. */
export function homeFlush(): void {
  for (const n of homePending.keys()) {
    homeBlocked.delete(n);
    homeRetryable.delete(n);
  }
  if (homeTimer) clearTimeout(homeTimer);
  homeTimer = null;
  homeFlushWanted = true;
  homePump();
}

// ---- the page is going (hidden, or closed): the game is saved first, then every save that waits is sent at once
/** Set by main.ts: save the game being played, if it changed, before what waits is sent (issue 52). */
export const onLeave = { save: (): void => undefined };
function leave(): void {
  try {
    onLeave.save();
  } catch {
    // the save is a best try here: what waits is still sent
  }
  retryUpload();
  homeFlush();
}
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key === 'ws_token' || event.key === 'ws_player' || event.key === null) ownsLogin();
  });
  window.addEventListener('online', () => {
    retryUpload();
    homeFlush();
  });
  window.addEventListener('pagehide', leave);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') leave();
  });
}

/**
 * Another tab of this browser took the game over (save.ts): the saves still waiting here are older than its game, so
 * they are dropped and never land on top of its newer ones. A deletion she asked for here still goes.
 */
export function homeDrop(): void {
  homeGeneration++;
  homePending.clear();
  homeRevisions.clear();
  homeRetryable.clear();
  if (homeTimer) clearTimeout(homeTimer);
  homeTimer = null;
}

/** Read a slot without treating a failed request as an empty one. */
export async function homeFetch(
  n: number,
  localCopy: () => string | null = () => localValue(`ws_save_${n}`),
  wanted: () => boolean = () => true,
  waitForIdle = true,
): Promise<string | null | undefined> {
  if (!homeCopyOn()) return undefined;
  const generation = homeGeneration;
  const current = () => generation === homeGeneration && wanted();
  try {
    while (waitForIdle && homeBusy && current()) await new Promise((resolve) => setTimeout(resolve, 10));
    if (!current()) return undefined;
    const r = await fetch(homeUrl(n), { cache: 'no-store', signal: AbortSignal.timeout(2500) });
    if (!current()) return undefined;
    if (noRoute(r)) {
      home.gone = true;
      return undefined;
    }
    if (!isJson(r) || (r.status !== 200 && r.status !== 404)) {
      homeBlocked.add(n);
      if (r.status >= 500 || r.status === 408 || r.status === 429) homeRetryable.add(n);
      return undefined;
    }
    const revision = r.headers.get('etag');
    if (!revision) {
      homeBlocked.add(n);
      return undefined;
    }
    let text: string | null;
    if (r.status === 404) {
      const body: unknown = await r.json();
      if (
        !body ||
        typeof body !== 'object' ||
        Array.isArray(body) ||
        Object.keys(body).length !== 1 ||
        !('error' in body) ||
        body.error !== 'none'
      )
        return undefined;
      text = null;
    } else {
      text = await r.text();
    }
    if (!current()) return undefined;
    const local = localCopy();
    // A tombstone can start a fresh game or resume a save from that exact deletion. An older local game cannot.
    const freshBlank = local !== null && homeSync.freshBlank(n, local, revision);
    if (
      (text === null && (local === null || revision === '"empty"' || freshBlank)) ||
      (text !== null && local === text)
    ) {
      rememberRevision(n, revision);
      homeBlocked.delete(n);
      homeRetryable.delete(n);
      homeSync.matched(n, text, revision);
      return text;
    }
    if (homeRevisions.has(n)) return text;
    homeBlocked.add(n);
    return text === null ? undefined : text;
  } catch {
    if (current()) {
      homeBlocked.add(n);
      homeRetryable.add(n);
      if (homePending.has(n)) retryLater(n, homePending.get(n)!);
    }
    return undefined;
  }
}

/** Deliberate import reads a base once. Later concurrent changes still cause a conflict. */
export async function homePrepareReplace(
  n: number,
  wanted: () => boolean = () => true,
  expected?: string | null,
  preservePending = false,
  commit?: (current: string | null | undefined, revision: string) => boolean,
): Promise<boolean> {
  if (!homeCopyOn()) return commit ? wanted() && commit(undefined, '') : true;
  const generation = homeGeneration;
  const isCurrent = () => generation === homeGeneration && wanted();
  if (!preservePending && homePending.has(n) && !homeBlocked.has(n)) homeFlush();
  while (homeBusy && isCurrent()) {
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  if (!isCurrent()) return false;
  homeBusy = true;
  try {
    const r = await fetch(homeUrl(n), { cache: 'no-store', signal: AbortSignal.timeout(2500) });
    if (!isCurrent()) return false;
    const revision = r.headers.get('etag');
    if (!revision || !isJson(r) || (r.status !== 200 && r.status !== 404)) {
      homeBlocked.add(n);
      if (r.status >= 500 || r.status === 408 || r.status === 429) homeRetryable.add(n);
      return false;
    }
    let current: string | null;
    if (r.status === 404) {
      const body: unknown = await r.json();
      if (
        !body ||
        typeof body !== 'object' ||
        Array.isArray(body) ||
        Object.keys(body).length !== 1 ||
        !('error' in body) ||
        body.error !== 'none'
      ) {
        if (isCurrent()) homeBlocked.add(n);
        return false;
      }
      if (expected !== undefined && expected !== null) {
        if (isCurrent()) {
          homeBlocked.add(n);
          homeRetryable.add(n);
        }
        return false;
      }
      current = null;
    } else {
      current = await r.text();
      if (expected !== undefined && current !== expected) {
        if (isCurrent()) {
          homeBlocked.add(n);
          homeRetryable.add(n);
        }
        return false;
      }
    }
    if (!isCurrent()) return false;
    // An abandoned restore must not authorise the old World to replace the disk game.
    if (commit && !commit(current, revision)) return false;
    if (!preservePending || commit) homePending.delete(n);
    homeRevisions.set(n, revision);
    homeBlocked.delete(n);
    homeRetryable.delete(n);
    homeSync.matched(n, current, revision);
    return true;
  } catch {
    if (isCurrent()) {
      homeBlocked.add(n);
      homeRetryable.add(n);
    }
    return false;
  } finally {
    homeBusy = false;
    if (!preservePending && generation === homeGeneration && homePending.size) homePump();
  }
}

/** Wait for this tab's queued write, then delete with its observed revision. */
export async function homeDelete(n: number): Promise<boolean> {
  if (!homeCopyOn()) return true;
  homePending.delete(n);
  const generation = homeGeneration;
  while (homeBusy && generation === homeGeneration) {
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  if (generation !== homeGeneration) return false;
  const revision = homeRevisions.get(n);
  if (!revision || homeBlocked.has(n)) return false;
  homeBusy = true;
  try {
    const r = await fetch(homeUrl(n), {
      method: 'DELETE',
      headers: { 'If-Match': revision },
      keepalive: true,
      signal: AbortSignal.timeout(10000),
    });
    const next = r.headers.get('etag');
    if (generation !== homeGeneration || !next || (!r.ok && r.status !== 404)) {
      homeBlocked.add(n);
      return false;
    }
    rememberRevision(n, next);
    homeSync.matched(n, null, next);
    return true;
  } catch {
    homeBlocked.add(n);
    return false;
  } finally {
    homeBusy = false;
    homePump();
  }
}
