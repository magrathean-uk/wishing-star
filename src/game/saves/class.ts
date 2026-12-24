// Class play: one save per player instead of the slots, also sent to the server. Each save carries its counter `n` (it
// only grows on this device), `dev` (this device) and `base` (the server's `n` this copy was made from), so the server
// never takes a stale game over the real one (package 62f).
import { summary } from '../../core/save.ts';
import type { Content } from '../../core/types.ts';
import { content } from '../../data/content.ts';
import {
  deviceId,
  discardUploads,
  dropOpenSave,
  fetchSave,
  freshOpenLogin,
  isOpenPlayer,
  net,
  upload,
  uploads,
} from '../net.ts';
import { savePrefix } from '../viewMode.ts';
import { type SaveRevision, contains, descends, knownRevision, revisionOf } from './lineage.ts';
import {
  type SaveSession,
  acquireSaveSessionLease,
  beginSaveWriter,
  releaseSaveSession,
  writerId,
  writerIds,
  writerSequences,
} from './locks.ts';
import { key, page, slotKey } from './page.ts';
import {
  attempted,
  baseline,
  baselines,
  hasStoredCopy,
  lastSlot,
  loadable,
  localCopiesReadable,
  newestLocal,
  playerFallback,
  putCopies,
  remoteCopy,
  slotInfo,
  writeLocalTo,
} from './store.ts';

type PendingUpload = { n: number; dev: string; writer: string; base: number; revision: string };
let offeredSource: { slot: number; json: string } | null = null;
const counterCache = new Map<string, number>();
const baseCache = new Map<string, number>();
type PlayerBase = { n: number; revision: string; writer: string; sequence: number };
const playerBaseRevisions = new Map<string, PlayerBase>();
const pendingUploads = new Map<string, PendingUpload>();
/** Players mode: from now on the save is this player's own (and '' goes back to the slots). */
export function usePlayer(id: string): void {
  if (page.player !== id) {
    releaseSaveSession();
    writerIds.clear();
    writerSequences.clear();
    discardUploads();
    page.playerNeedsReconcile = false;
  }
  page.player = id;
  if (id) baseline(key(1));
  const n = id ? counter() : 0;
  const confirmed = id && playerBaseRevision();
  page.syncStatus = n
    ? n === base() && confirmed && confirmed === revisionOf(newestLocal(key(1), content)?.json ?? null)?.id
      ? 'synced'
      : 'pending'
    : '';
  page.lastJson = '';
  page.lastLocalSaved = true;
  page.last = 0;
}
export function counter(): number {
  const saveKey = key(1);
  const cached = counterCache.get(saveKey) ?? 0;
  try {
    const stored = Number(localStorage.getItem(`${saveKey}_n`) ?? '0') || 0;
    const current = Math.max(cached, stored);
    counterCache.set(saveKey, current);
    return current;
  } catch {
    return cached;
  }
}
export function setCounter(n: number, id = page.player, authoritative = false): void {
  const saveKey = `ws_pl_${id}`;
  counterCache.set(saveKey, authoritative ? n : Math.max(counterCache.get(saveKey) ?? 0, n));
  try {
    localStorage.setItem(`${saveKey}_n`, String(n));
  } catch {
    // storage off: the server copy still counts
  }
}
/** The server's counter this device's copy came from (0: never synced). */
export function base(): number {
  const saveKey = key(1);
  const cached = baseCache.get(saveKey) ?? 0;
  try {
    const stored = Number(localStorage.getItem(`${saveKey}_base`) ?? '0') || 0;
    const current = Math.max(cached, stored);
    baseCache.set(saveKey, current);
    return current;
  } catch {
    return cached;
  }
}
function setBase(n: number, id = page.player, authoritative = false): void {
  const saveKey = `ws_pl_${id}`;
  baseCache.set(saveKey, authoritative ? n : Math.max(baseCache.get(saveKey) ?? 0, n));
  try {
    localStorage.setItem(`${saveKey}_base`, String(n));
  } catch {
    // storage off
  }
}
// Bind a hosted counter to the exact payload acknowledged at that counter. A counter alone
// can outlive a failed browser write and must not grant an older payload upload authority.
function rememberPlayerBase(id: string, n: number, acknowledged: NonNullable<SaveRevision>): void {
  const saved = { n, revision: acknowledged.id, writer: acknowledged.writer, sequence: acknowledged.sequence };
  playerBaseRevisions.set(`ws_pl_${id}`, saved);
  try {
    localStorage.setItem(`ws_pl_${id}_base_revision`, JSON.stringify(saved));
  } catch {
    /* kept for this page */
  }
}
function playerBase(): PlayerBase | null {
  const saveKey = key(1);
  let saved = playerBaseRevisions.get(saveKey);
  if (!saved) {
    try {
      const raw = JSON.parse(localStorage.getItem(`${saveKey}_base_revision`) ?? 'null') as {
        n?: unknown;
        revision?: unknown;
        writer?: unknown;
        sequence?: unknown;
      } | null;
      if (raw && typeof raw.n === 'number' && typeof raw.revision === 'string') {
        // An older build stored no writer. Its record still names the revision, but proves nothing more.
        saved = {
          n: raw.n,
          revision: raw.revision,
          writer: typeof raw.writer === 'string' ? raw.writer : '',
          sequence: Number.isSafeInteger(raw.sequence) ? Number(raw.sequence) : 0,
        };
        playerBaseRevisions.set(saveKey, saved);
      }
    } catch {
      /* no durable proof */
    }
  }
  return saved?.n === base() ? saved : null;
}
export function playerBaseRevision(): string {
  return playerBase()?.revision ?? '';
}
export function playerBaseAllows(json: string): boolean {
  if (base() === 0) return true;
  const acknowledged = playerBase();
  if (!acknowledged) return false;
  return contains(revisionOf(json), knownRevision(acknowledged.revision, acknowledged.writer, acknowledged.sequence));
}
/** What the server keeps: the core's save wrapped with the counter, the device and the copy it came from. */
const wrap = (n: number, json: string, dev = deviceId(), writer = writerId(key(1)), baseRevision = base()) =>
  `{"n":${n},"dev":${JSON.stringify(dev)},"writer":${JSON.stringify(writer)},"base":${baseRevision},"save":${json}}`;
function pendingUpload(saveKey: string): PendingUpload | null {
  const cached = pendingUploads.get(saveKey);
  if (cached) return cached;
  try {
    const raw = localStorage.getItem(`${saveKey}_pending`);
    if (!raw) return null;
    const value = JSON.parse(raw) as Partial<PendingUpload>;
    if (
      Number.isSafeInteger(value.n) &&
      typeof value.dev === 'string' &&
      typeof value.writer === 'string' &&
      Number.isSafeInteger(value.base) &&
      typeof value.revision === 'string'
    ) {
      const pending = value as PendingUpload;
      pendingUploads.set(saveKey, pending);
      return pending;
    }
  } catch {
    // A denied or broken pending marker cannot hide the local save.
  }
  return null;
}
function rememberPending(saveKey: string, pending: PendingUpload): void {
  pendingUploads.set(saveKey, pending);
  try {
    localStorage.setItem(`${saveKey}_pending`, JSON.stringify(pending));
  } catch {
    // The online attempt still runs; the save itself is the source for a later CAS retry.
  }
}
function forgetPending(saveKey: string, n?: number): void {
  const pending = pendingUpload(saveKey);
  if (n !== undefined && pending?.n !== n) return;
  pendingUploads.delete(saveKey);
  try {
    localStorage.removeItem(`${saveKey}_pending`);
  } catch {
    // A stale marker is ignored when it no longer matches the local revision.
  }
}
export function playerEnvelope(n: number, json: string): string {
  const saveKey = key(1);
  const pending = {
    n,
    dev: deviceId(),
    writer: writerId(saveKey),
    base: base(),
    revision: revisionOf(json)?.id ?? '',
  };
  rememberPending(saveKey, pending);
  return wrap(n, json, pending.dev, pending.writer, pending.base);
}
function sendPlayerSave(n: number, json: string, force = false): void {
  upload(n, playerEnvelope(n, json), page.player, force);
}
/**
 * Play on this device the server never took: kept aside for Dad (it is never uploaded). The newest is `_fork`; up to
 * two older ones from other lines of play move to `_fork_2` and `_fork_3`.
 */
function keepFork(id = page.player, copy?: string): void {
  const saveKey = `ws_pl_${id}`;
  try {
    const j = copy ?? newestLocal(saveKey, content)?.json ?? localStorage.getItem(saveKey);
    if (!j) return;
    const places = ['_fork', '_fork_2', '_fork_3'].map((suffix) => saveKey + suffix);
    const kept = places.map((k) => localStorage.getItem(k));
    if (kept[0] === j) return;
    // A later save of the same play already holds everything the earlier one did. The same copy can be there twice when
    // the page was closed while they moved.
    const older = kept.filter(
      (k, i): k is string => k !== null && k !== j && kept.indexOf(k) === i && !descends(revisionOf(j), revisionOf(k)),
    );
    try {
      // The oldest moves first, so every copy is in the store all the time.
      if (older[1]) localStorage.setItem(places[2]!, older[1]);
      if (older[0]) localStorage.setItem(places[1]!, older[0]);
      localStorage.setItem(places[0]!, j);
      return;
    } catch {
      // No room to move them like that. Start again with the three places empty.
    }
    for (const k of places) localStorage.removeItem(k);
    // The newest matters most: it goes in first, and the older ones have what is left.
    if (putCopies(places, [j, ...older])[0] === j) return;
    // The new copy does not fit even alone, so nothing changes.
    for (const k of places) localStorage.removeItem(k);
    places.forEach((k, i) => {
      if (kept[i]) putCopies([k], [kept[i]]);
    });
  } catch {
    // storage off
  }
}
/** Status of this player's last local write, updated without polling browser storage in the pause menu. */
export function playerSaveStatus(): typeof page.syncStatus {
  return page.player === net.id ? page.syncStatus : '';
}
/** A failed initial read must be retried at the title before this game can sync. */
export function playerSyncNeedsReconcile(): boolean {
  return !!page.player && page.player === net.id && page.playerNeedsReconcile;
}
uploads.accepted = (n, id, body) => {
  // A newer save may already be queued. Bind the acknowledgement to the actual PUT.
  if (id) {
    const sent = JSON.parse(body) as { save: unknown };
    const revision = revisionOf(JSON.stringify(sent.save));
    if (revision) rememberPlayerBase(id, n, revision);
    setBase(n, id);
  }
  if (id === page.player) {
    const saveKey = `ws_pl_${id}`;
    const isLatestPending = pendingUpload(saveKey)?.n === n;
    if (isLatestPending) forgetPending(saveKey, n);
    if (n === counter()) page.syncStatus = 'synced';
  }
};
uploads.movedOn = (_n, id) => {
  if (id) {
    forgetPending(`ws_pl_${id}`);
    keepFork(id);
  }
};
/**
 * The guest's copies in this browser, after a new login that found no game on the server: they are from a day that was
 * cleared, and sending one would bring that game back.
 */
function forgetOpenPlayer(saveKey: string): void {
  for (const cache of [
    counterCache,
    baseCache,
    playerBaseRevisions,
    pendingUploads,
    playerFallback,
    baselines,
    attempted,
  ])
    cache.delete(cache === playerFallback ? page.player : saveKey);
  try {
    const keys = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i));
    for (const k of keys) if (k === saveKey || k?.startsWith(`${saveKey}_`)) localStorage.removeItem(k);
  } catch {
    // storage off: nothing was kept
  }
  page.syncStatus = '';
}
/** Can this game open the server's answer? */
function opensHere(remote: string): boolean {
  try {
    return loadable(content, JSON.stringify((JSON.parse(remote) as { save?: unknown }).save));
  } catch {
    return false;
  }
}
/**
 * Players mode, at login and on the title. The server's save wins, unless this device's copy was made from it (its base
 * is the server's counter) and played on further here: then it goes up. Play the server never took is kept aside as the
 * fork. 'login' means the password again; 'offline' plays on the local copy, if there is one.
 */
export async function syncPlayer(alive: () => boolean = () => true): Promise<'ok' | 'login' | 'offline' | 'busy'> {
  if (!page.player) return 'ok';
  if (page.player !== net.id) return 'offline';
  // The title may time out or another tab may own this slot. Neither result
  // gives this page a confirmed server revision to build on.
  page.playerNeedsReconcile = true;
  discardUploads();
  const saveKey = key(1);
  const session = await acquireSaveSessionLease(1);
  if (!session) return 'busy';
  try {
    let remote = await fetchSave(alive);
    if (!alive()) return 'offline';
    if (remote === 'login' || remote === 'offline') return remote;
    if (remote !== null && isOpenPlayer(page.player) && !opensHere(remote) && (await dropOpenSave())) {
      remote = null;
      freshOpenLogin(true);
    }
    if (!alive()) return 'offline';
    // Only an explicit empty response proves the player has no game.
    // A malformed or newer save must not give a local game permission to replace it.
    let rn = -1;
    let rjson: string | null = null;
    let rwriter = '';
    if (remote !== null) {
      const o = JSON.parse(remote) as { n?: unknown; writer?: unknown; save?: unknown } | null;
      if (
        !o ||
        typeof o.n !== 'number' ||
        !Number.isSafeInteger(o.n) ||
        o.n < 0 ||
        !o.save ||
        typeof o.save !== 'object'
      )
        throw new Error('Invalid page.player save response');
      rn = o.n;
      rjson = JSON.stringify(o.save);
      if (!loadable(content, rjson)) throw new Error('Unsupported page.player save');
      rwriter = typeof o.writer === 'string' ? o.writer : '';
    }
    page.playerNeedsReconcile = false;
    if (isOpenPlayer(page.player) && freshOpenLogin()) {
      if (remote === null) forgetOpenPlayer(saveKey);
      freshOpenLogin(false);
    }
    const durableLocal = newestLocal(saveKey, content)?.json ?? null;
    const local = durableLocal ?? playerFallback.get(page.player)?.json ?? null;
    const localRevision = revisionOf(local);
    const remoteRevision = revisionOf(rjson);
    const localFollowsRemote = descends(localRevision, remoteRevision);
    const ln = counter();
    const lb = base();
    const pending = pendingUpload(saveKey);
    const pendingMatches = !!(pending && localRevision?.id === pending.revision && pending.dev === deviceId());
    const serverCounter = rjson ? rn : 0;
    discardUploads();
    const acknowledged = playerBaseRevision();
    if (rjson && remoteRevision) rememberPlayerBase(page.player, rn, remoteRevision);
    if (rjson && rjson === local) {
      forgetPending(saveKey);
      if (durableLocal) playerFallback.delete(page.player);
      setCounter(rn, page.player, true);
      setBase(rn, page.player, true);
      baselines.set(saveKey, { observed: local, anchor: localRevision?.id ?? null });
      page.syncStatus = 'synced';
      page.lastJson = '';
      page.lastLocalSaved = true;
      return 'ok';
    }
    const pendingFollowsRemote = !rjson ? pending?.base === 0 : localFollowsRemote && pending?.base === rn;
    const pendingSameWriter = !!(rjson && localFollowsRemote && pending?.writer === rwriter);
    if (pendingMatches && pending && pending.n > serverCounter && (pendingFollowsRemote || pendingSameWriter)) {
      setCounter(Math.max(ln, pending.n));
      setBase(serverCounter, page.player, true);
      page.syncStatus = 'pending';
      upload(pending.n, wrap(pending.n, local!, pending.dev, pending.writer, pending.base), page.player, true);
      page.lastJson = '';
      page.lastLocalSaved = true;
      return 'ok';
    }
    if (pending) forgetPending(saveKey);
    if (local && (!rjson || localFollowsRemote)) {
      playerFallback.delete(page.player);
      if (localFollowsRemote) setBase(rn, page.player, true);
      const pendingRetry = localFollowsRemote && lb === rn && ln > rn;
      const n = pendingRetry ? ln : localFollowsRemote ? Math.max(ln, rn) + 1 : Math.max(ln, 1);
      setCounter(n);
      page.syncStatus = 'pending';
      sendPlayerSave(n, local);
    } else if (rjson) {
      // A game the server has already acknowledged is not unsent play: keeping it would push out a copy that is. When
      // the server has gone back to an older copy, though, this one may be the only newer game left.
      if (local && local !== rjson && (localRevision?.id !== acknowledged || rn <= lb)) keepFork(page.player, local);
      const saved = writeLocalTo(saveKey, rjson);
      if (saved) playerFallback.delete(page.player);
      else playerFallback.set(page.player, remoteCopy(saveKey, rjson));
      setCounter(rn, page.player, true);
      setBase(rn, page.player, true);
      baselines.set(saveKey, {
        observed: rjson,
        anchor: revisionOf(rjson)?.id ?? null,
      });
      page.syncStatus = 'synced';
    } else {
      forgetPending(saveKey);
      playerFallback.delete(page.player);
    }
    page.lastJson = '';
    page.lastLocalSaved = true;
    return 'ok';
  } catch {
    page.playerNeedsReconcile = true;
    discardUploads();
    return 'offline';
  } finally {
    releaseSaveSession(session);
  }
}
/**
 * Class play: Back to title opens a fresh page for the child who is still there, so that one page does not ask her
 * "Is this you?". Any other fresh page does. With no network that page may not open, and the tab can be opened again by
 * another child the next day: so it counts for two minutes only.
 */
const SAME_PLAYER_MS = 120_000;
export function samePlayerNext(): void {
  if (!page.player) return;
  try {
    sessionStorage.setItem('ws_same_player', `${page.player} ${Date.now()}`);
  } catch {
    // storage off: the title asks
  }
}
/** Read once as the page starts, so it never speaks for a later one: the player it was left for, or ''. */
export function takeSamePlayer(): string {
  try {
    const [id = '', at] = (sessionStorage.getItem('ws_same_player') ?? '').split(' ');
    sessionStorage.removeItem('ws_same_player');
    return Math.abs(Date.now() - Number(at)) < SAME_PLAYER_MS ? id : '';
  } catch {
    return '';
  }
}
/** The "Your game moved on" card was answered: the title, after a fresh page, goes straight on with the server's game. */
export function carryOnNext(): void {
  samePlayerNext();
  try {
    sessionStorage.setItem(savePrefix + 'carry_on', '1');
  } catch {
    // storage off: she presses Play herself
  }
}
export function takeCarryOn(): boolean {
  try {
    const on = sessionStorage.getItem(savePrefix + 'carry_on') === '1';
    sessionStorage.removeItem(savePrefix + 'carry_on');
    return on;
  } catch {
    return false;
  }
}
/** Players mode: does this player have a save (on this computer, after a sync)? */
export function hasPlayerSave(c: Content): boolean {
  return !!page.player && !!slotInfo(c, 1);
}
/**
 * The first login of the hero's entry on a computer that holds a home-copy slot save, while the server has none for
 * her: the slot to offer ("Carry on your game?"), or 0. Asked once per computer.
 */
export function homeSaveToOffer(c: Content): number {
  if (page.player !== 'hero' || hasPlayerSave(c) || hasStoredCopy(1)) return 0;
  try {
    if (localStorage.getItem('ws_pl_hero_offered')) return 0;
    const last = lastSlot();
    const have = [1, 2, 3].filter((n) => !!newestLocal(slotKey(n), c));
    const chosen = have.includes(last) ? last : (have[0] ?? 0);
    const source = chosen && newestLocal(slotKey(chosen), c);
    offeredSource = source ? { slot: chosen, json: source.json } : null;
    return chosen;
  } catch {
    return 0;
  }
}
export function offeredHomeInfo(c: Content, n: number) {
  if (page.player !== 'hero' || ![1, 2, 3].includes(n)) return null;
  const copy = newestLocal(slotKey(n), c);
  return copy ? summary(c, copy.json) : null;
}
/** Yes: the slot's save becomes her save here and on the server (the slot itself is left as it is). No: not again. */
export async function carryOver(n: number, yes: boolean, alive: () => boolean = () => true): Promise<boolean> {
  let session: SaveSession | null = null;
  try {
    if (page.player !== 'hero' || net.id !== 'hero' || !alive()) return false;
    if (!yes) {
      localStorage.setItem('ws_pl_hero_offered', '1');
      return true;
    }
    session = await acquireSaveSessionLease(1);
    if (!session || !alive() || page.player !== 'hero' || net.id !== 'hero') return false;
    const remote = await fetchSave(alive);
    if (!alive() || page.player !== 'hero' || net.id !== 'hero' || remote !== null) return false;
    const saveKey = key(1);
    const j = newestLocal(slotKey(n), content)?.json;
    if (
      !j ||
      (offeredSource && (offeredSource.slot !== n || offeredSource.json !== j)) ||
      !localCopiesReadable(saveKey) ||
      hasStoredCopy(1) ||
      playerFallback.has(page.player)
    )
      return false;
    beginSaveWriter(1);
    const revision = revisionOf(j)?.id ?? null;
    // The destination is empty. Publish it in a single storage operation before
    // marking a transfer pending, so failure cannot leave a hidden temporary game.
    localStorage.setItem(saveKey, j);
    const c = counter() + 1;
    setCounter(c);
    page.syncStatus = 'pending';
    const body = playerEnvelope(c, j);
    baselines.set(saveKey, { observed: j, anchor: revision });
    upload(c, body, page.player);
    try {
      localStorage.setItem('ws_pl_hero_offered', '1');
    } catch {
      // The retained player game itself prevents a second transfer.
    }
    page.lastJson = '';
    page.lastLocalSaved = true;
    return true;
  } catch {
    return false;
  } finally {
    if (session) releaseSaveSession(session);
  }
}
