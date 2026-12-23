// Saves in the browser: three slots, each with a "previous" copy, written to a temporary key first and then swapped.
// Players mode (D67): one save per player instead of the slots, also sent to the server. Each save carries its counter
// `n` (it only grows on this device), `dev` (this device) and `base` (the server's `n` this copy was made from), so the
// server never takes a stale game over the real one (package 62f).
import { miniSaves, withoutRound } from '../core/minigames.ts';
import { load, serialize, summary } from '../core/save.ts';
import type { Content, Game } from '../core/types.ts';
import { content } from '../data/content.ts';
import { savePrefix } from './viewMode.ts';
import {
  deviceId,
  discardUploads,
  fetchSave,
  homeDelete,
  homeDrop,
  homeFetch,
  homeFlush,
  homePrepareReplace,
  homeSend,
  homeSync,
  net,
  onLeave,
  retryUpload,
  upload,
  uploads,
} from './net.ts';

/** players mode: the logged-in player's id; '' is the home copy with its three slots */
let player = '';
let syncStatus: 'pending' | 'synced' | '' = '';
// After an unavailable initial read, local progress may descend from a stale copy.
// Wait for reconciliation before sending anything from this page.
let playerNeedsReconcile = false;
const slotKey = (n: number) => `${savePrefix}save_${n}`;
const key = (n: number) => (player ? `ws_pl_${player}` : slotKey(n));
let slot = 1;
type SaveRevision = {
  id: string;
  parent: string;
  anchor: string;
  home: string;
  emptyBase: string;
  emptyRoot: string;
  uploadRoot: string;
  handover?: string;
  firstPending?: string;
  writer: string;
  sequence: number;
} | null;
type SaveCandidate = { json: string; revision: SaveRevision; order: number };
type SaveBaseline = { observed: string | null; anchor: string | null };
type PendingUpload = { n: number; dev: string; writer: string; base: number; revision: string };
export type SaveSession = { key: string; token: object | null };
const baselines = new Map<string, SaveBaseline>();
// A server restore can be playable even when it could not be stored here.
// Only the exact browser copy left behind by that restore may be replaced.
type RemoteCopy = { json: string; local: string | null };
const playerFallback = new Map<string, RemoteCopy>();
const homeFallback = new Map<number, RemoteCopy>();
function remoteCopy(saveKey: string, json: string): RemoteCopy {
  return { json, local: newestLocal(saveKey, content)?.json ?? null };
}
const lockHolds = new Map<string, { release: () => void; users: number; token: object }>();
/**
 * Saves opened without a lock, because this browser refused the request itself (it can when site storage is blocked).
 * A lock granted later does not take that back, or the open game could not be saved any more once that one is released.
 */
const lockRefused = new Set<string>();
const writerIds = new Map<string, string>();
const writerSequences = new Map<string, number>();
let offeredSource: { slot: number; json: string } | null = null;
const counterCache = new Map<string, number>();
const baseCache = new Map<string, number>();
type PlayerBase = { n: number; revision: string; writer: string; sequence: number };
const playerBaseRevisions = new Map<string, PlayerBase>();
const attempted = new Map<string, { raw: string; json: string; revision: string }>();
const homeAck = new Map<number, SaveRevision>();
const homeEmptyRevision = new Map<number, string>();
const pendingUploads = new Map<string, PendingUpload>();
const revisionField = '__wsSave';
const revisionSeed = new Uint8Array(16);
let fallbackRevision = 0;
const revisions = new Map<string, SaveRevision>();

function lockKey(saveKey: string): string {
  return `wishing-star-save:${saveKey}`;
}
function activeSaveKey(n = slot): string {
  return key(n);
}
function lockManager(): LockManager | null {
  try {
    if (typeof window === 'undefined' || typeof document === 'undefined' || window.document !== document) return null;
    return navigator.locks ?? null;
  } catch {
    return null;
  }
}
function writerId(saveKey: string): string {
  // A reload may start from an older durable save after a lost response.
  // Only an exact retry can reuse the writer stored in the pending envelope.
  const id = writerIds.get(saveKey) ?? 'w-' + revisionId();
  writerIds.set(saveKey, id);
  return id;
}
export function beginSaveWriter(n = slot): void {
  const saveKey = key(n);
  writerIds.delete(saveKey);
  writerSequences.set(saveKey, 0);
}
/** Take a per-save, cross-tab writer lock before opening a game. Older browsers retain the revision-check fallback. */
export async function acquireSaveSessionLease(n = slot): Promise<SaveSession | null> {
  const saveKey = activeSaveKey(n);
  const heldByThisPage = lockHolds.get(saveKey);
  if (heldByThisPage) {
    heldByThisPage.users++;
    return { key: saveKey, token: heldByThisPage.token };
  }
  const manager = lockManager();
  if (!manager) {
    writerId(saveKey);
    return { key: saveKey, token: null };
  }
  return new Promise<SaveSession | null>((done) => {
    let answered = false;
    const answer = (session: SaveSession | null) => {
      if (answered) return;
      answered = true;
      done(session);
    };
    void manager
      .request(lockKey(saveKey), { mode: 'exclusive', ifAvailable: true }, (lock) => {
        if (!lock) {
          answer(null);
          return;
        }
        let release!: () => void;
        const held = new Promise<void>((resolve) => {
          release = resolve;
        });
        const token = {};
        lockHolds.set(saveKey, { release, users: 1, token });
        writerId(saveKey);
        answer({ key: saveKey, token });
        return held;
      })
      .catch(() => {
        if (answered) return;
        // Nobody holds the save: the browser would not hand out locks at all. The revision check still guards the game.
        lockRefused.add(saveKey);
        writerId(saveKey);
        answer({ key: saveKey, token: null });
      });
  });
}
/** Boolean compatibility for existing callers and tests that only need to claim the current page's lock. */
export async function acquireSaveSession(n = slot): Promise<boolean> {
  return !!(await acquireSaveSessionLease(n));
}
function releaseSaveKey(saveKey: string, token?: object | null, all = false): void {
  const held = lockHolds.get(saveKey);
  if (!held || (token !== undefined && (token === null || held.token !== token))) return;
  if (!all && held.users > 1) {
    held.users--;
    return;
  }
  lockHolds.delete(saveKey);
  held.release();
}
/** Release this page's save locks when it returns to the title or changes player. */
export function releaseSaveSession(n?: number | SaveSession): void {
  if (typeof n === 'object' && n !== null) {
    releaseSaveKey(n.key, n.token);
    return;
  }
  if (typeof n === 'number') {
    releaseSaveKey(activeSaveKey(n));
    return;
  }
  for (const saveKey of [...lockHolds.keys()]) releaseSaveKey(saveKey, undefined, true);
  lockRefused.clear();
}
function sessionOwned(saveKey: string): boolean {
  return !lockManager() || lockHolds.has(saveKey) || lockRefused.has(saveKey);
}
function ownsSessionLease(n: number, session: SaveSession): boolean {
  const saveKey = activeSaveKey(n);
  if (session.key !== saveKey) return false;
  const held = lockHolds.get(saveKey);
  if (held) return held.token === session.token;
  return (!lockManager() || lockRefused.has(saveKey)) && session.token === null;
}

function readRevision(json: string | null): SaveRevision {
  if (!json) return null;
  if (revisions.has(json)) return revisions.get(json)!;
  try {
    const meta = (JSON.parse(json) as Record<string, unknown>)[revisionField];
    if (
      meta &&
      typeof meta === 'object' &&
      typeof (meta as Record<string, unknown>).id === 'string' &&
      typeof (meta as Record<string, unknown>).parent === 'string'
    ) {
      const revision: SaveRevision = {
        id: (meta as Record<string, string>).id,
        parent: (meta as Record<string, string>).parent,
        anchor:
          typeof (meta as Record<string, unknown>).anchor === 'string'
            ? (meta as Record<string, string>).anchor
            : (meta as Record<string, string>).parent,
        home: typeof (meta as Record<string, unknown>).home === 'string' ? (meta as Record<string, string>).home : '',
        emptyBase:
          typeof (meta as Record<string, unknown>).emptyBase === 'string'
            ? (meta as Record<string, string>).emptyBase
            : '',
        emptyRoot:
          typeof (meta as Record<string, unknown>).emptyRoot === 'string'
            ? (meta as Record<string, string>).emptyRoot
            : '',
        firstPending: 'firstPending' in meta && typeof meta.firstPending === 'string' ? meta.firstPending : '',
        handover: 'handover' in meta && typeof meta.handover === 'string' ? meta.handover : '',
        uploadRoot:
          typeof (meta as Record<string, unknown>).uploadRoot === 'string'
            ? (meta as Record<string, string>).uploadRoot
            : '',
        writer:
          typeof (meta as Record<string, unknown>).writer === 'string' ? (meta as Record<string, string>).writer : '',
        sequence: Number.isSafeInteger((meta as Record<string, unknown>).sequence)
          ? ((meta as Record<string, number>).sequence ?? 0)
          : 0,
      };
      if (revisions.size >= 12) revisions.clear();
      revisions.set(json, revision);
      return revision;
    }
  } catch {
    // broken or legacy save
  }
  if (revisions.size >= 12) revisions.clear();
  revisions.set(json, null);
  return null;
}
function revisionOf(json: string | null): SaveRevision {
  const marked = readRevision(json);
  if (marked || !json) return marked;
  // Legacy copies have no marker. Fingerprint the bytes so a marked save can descend without a clock.
  let hash = 2166136261;
  for (let i = 0; i < json.length; i++) hash = Math.imul(hash ^ json.charCodeAt(i), 16777619);
  const id = `legacy:${(hash >>> 0).toString(16)}`;
  return {
    id,
    parent: '',
    anchor: id,
    home: '',
    emptyBase: '',
    emptyRoot: '',
    uploadRoot: '',
    writer: '',
    sequence: 0,
  };
}
function revisionId(): string {
  try {
    globalThis.crypto.getRandomValues(revisionSeed);
    return Array.from(revisionSeed, (x) => x.toString(16).padStart(2, '0')).join('');
  } catch {
    // The game still opens in older browsers; their revision guard is best-effort without cryptographic randomness.
    return `legacy-${Math.random().toString(36).slice(2)}-${++fallbackRevision}`;
  }
}
function stampRevision(
  json: string,
  parent: SaveRevision,
  anchor: string | null,
  home: string,
  emptyBase: string,
  emptyRoot: string,
  uploadRoot: string,
  writer: string,
  sequence: number,
): { json: string; revision: string } {
  const save = JSON.parse(json) as Record<string, unknown>;
  const revision = revisionId();
  // The first write after an acknowledgement may have reached the other store even
  // if its reply never arrived. Keep that exact ancestor across long offline play.
  const known = player ? playerBaseRevision() : home;
  const handover = parent?.writer && parent.writer !== writer ? parent.id : parent?.handover;
  const firstPending =
    !parent || parent.id === known ? revision : parent.parent === known ? parent.id : parent.firstPending || parent.id;
  return {
    json: JSON.stringify({
      ...save,
      [revisionField]: {
        id: revision,
        parent: parent?.id ?? '',
        anchor: anchor ?? parent?.id ?? '',
        home,
        emptyBase,
        ...(emptyBase ? { emptyRoot: emptyRoot || revision } : {}),
        ...(known ? { firstPending } : {}),
        ...(uploadRoot ? { uploadRoot } : {}),
        // Pin the preceding writer's last revision, even after hundreds of local writes.
        ...(handover ? { handover } : {}),
        writer,
        sequence,
      },
    }),
    revision,
  };
}
function nextWriterSequence(saveKey: string): number {
  let current = writerSequences.get(saveKey);
  if (current === undefined) {
    const last = newestLocal(saveKey, content)?.revision;
    current = last?.writer === writerId(saveKey) ? last.sequence : 0;
  }
  current++;
  writerSequences.set(saveKey, current);
  return current;
}
function follows(candidate: SaveRevision, ancestor: SaveRevision): boolean {
  return !!(
    candidate &&
    ancestor &&
    (candidate.parent === ancestor.id ||
      candidate.anchor === ancestor.id ||
      candidate.firstPending === ancestor.id ||
      candidate.handover === ancestor.id ||
      candidate.home === ancestor.id ||
      (candidate.emptyRoot !== '' && candidate.emptyRoot === ancestor.id) ||
      (candidate.uploadRoot !== '' && candidate.uploadRoot === ancestor.id) ||
      (candidate.writer !== '' && candidate.writer === ancestor.writer && candidate.sequence > ancestor.sequence))
  );
}

function baseline(saveKey: string): SaveBaseline {
  let state = baselines.get(saveKey);
  if (!state) {
    const candidate = newestLocal(saveKey, content);
    state = {
      observed: candidate?.json ?? null,
      anchor: candidate ? localAnchor(saveKey, content, candidate) : null,
    };
    baselines.set(saveKey, state);
  }
  return state;
}
function newest(candidates: SaveCandidate[]): SaveCandidate | null {
  if (!candidates.length) return null;
  let selected = candidates[0]!;
  for (const next of candidates.slice(1)) {
    const a = selected.revision;
    const b = next.revision;
    if (a && b) {
      if (follows(b, a) || (selected.order === 0 && next.order === 1 && b.anchor === a.id)) selected = next;
      else if (follows(a, b)) continue;
      else if (b.id === a.id && next.json === selected.json) continue;
      // Concurrent branches have no clock-based ordering. Keep the current-copy order deterministically.
    } else if (b && !a) {
      // A marked save descends from the legacy main copy when its parent is empty.
      const legacy = revisionOf(selected.json)!;
      if (b.parent === legacy.id || (selected.order === 0 && next.order === 1 && b.anchor === legacy.id))
        selected = next;
    }
  }
  return selected;
}
function newestLocal(saveKey: string, c: Content): SaveCandidate | null {
  const keys = [saveKey, `${saveKey}_tmp`, `${saveKey}_prev`];
  const candidates: SaveCandidate[] = [];
  for (const [order, k] of keys.entries()) {
    try {
      const json = localStorage.getItem(k);
      if (!json || !loadable(c, json)) continue;
      candidates.push({ json, revision: readRevision(json), order });
    } catch {
      // A denied or broken copy does not hide another readable copy.
    }
  }
  return newest(candidates);
}
function localCopiesReadable(saveKey: string): boolean {
  try {
    localStorage.getItem(saveKey);
    localStorage.getItem(`${saveKey}_tmp`);
    localStorage.getItem(`${saveKey}_prev`);
    return true;
  } catch {
    return false;
  }
}
function localAnchor(saveKey: string, c: Content, candidate: SaveCandidate): string | null {
  try {
    const main = localStorage.getItem(saveKey);
    if (main && loadable(c, main)) return revisionOf(main)?.id ?? null;
  } catch {
    // A temp or previous copy can still be recovered when the main key cannot be read.
  }
  return candidate.revision?.anchor || candidate.revision?.id || null;
}
function homeAcknowledgement(n: number): SaveRevision {
  if (homeAck.has(n)) return homeAck.get(n) ?? null;
  try {
    const saved = localStorage.getItem(`${slotKey(n)}_home`);
    if (!saved) return null;
    try {
      const value = JSON.parse(saved) as { id?: unknown; writer?: unknown; sequence?: unknown };
      if (typeof value.id === 'string') {
        const ack: SaveRevision = {
          id: value.id,
          parent: '',
          anchor: value.id,
          home: '',
          emptyBase: '',
          emptyRoot: '',
          uploadRoot: '',
          writer: typeof value.writer === 'string' ? value.writer : '',
          sequence: Number.isSafeInteger(value.sequence) ? Number(value.sequence) : 0,
        };
        homeAck.set(n, ack);
        return ack;
      }
    } catch {
      // The first revision marker stored only the acknowledged id.
    }
    const ack: SaveRevision = {
      id: saved,
      parent: '',
      anchor: saved,
      home: '',
      emptyBase: '',
      emptyRoot: '',
      uploadRoot: '',
      writer: '',
      sequence: 0,
    };
    homeAck.set(n, ack);
    return ack;
  } catch {
    return null;
  }
}
function rememberHome(n: number, json: string | null, baseRevision = ''): void {
  const revision = json ? revisionOf(json) : null;
  homeAck.set(n, revision);
  if (json === null && baseRevision) homeEmptyRevision.set(n, baseRevision);
  else homeEmptyRevision.delete(n);
  try {
    if (revision)
      localStorage.setItem(
        `${slotKey(n)}_home`,
        JSON.stringify({ id: revision.id, writer: revision.writer, sequence: revision.sequence }),
      );
    else localStorage.removeItem(`${slotKey(n)}_home`);
  } catch {
    // The page-local acknowledgement remains usable for this session.
  }
}
type EmptyLineage = { base: string; root: string };
function emptyLineage(n: number, json: string): EmptyLineage | null {
  const revision = revisionOf(json);
  if (!revision) return null;
  if (revision.emptyBase !== '') return { base: revision.emptyBase, root: revision.emptyRoot || revision.id };
  if (newestLocal(slotKey(n), content)?.json !== json) return null;
  try {
    for (const copy of rawCopies(localStorage, n)) {
      if (!copy) continue;
      const ancestor = revisionOf(copy);
      if (ancestor?.emptyBase && (ancestor.id === revision.id || follows(revision, ancestor))) {
        return { base: ancestor.emptyBase, root: ancestor.emptyRoot || ancestor.id };
      }
    }
  } catch {
    // A missing durable predecessor cannot prove a deletion lineage.
  }
  return null;
}
function freshBlank(n: number, json: string, baseRevision: string): boolean {
  const lineage = emptyLineage(n, json);
  return !!lineage && lineage.base === baseRevision;
}
homeSync.accepted = rememberHome;
homeSync.matched = rememberHome;
homeSync.freshBlank = (n, json, baseRevision) => freshBlank(n, json, baseRevision);
homeSync.hasFreshBlankBase = (n, json) => emptyLineage(n, json) !== null;
homeSync.canRebaseFreshBlank = (n, local, remote) => {
  if (newestLocal(slotKey(n), content)?.json !== local) return false;
  const ours = revisionOf(local);
  const theirs = revisionOf(remote);
  const lineage = emptyLineage(n, local);
  return !!(
    ours &&
    theirs &&
    lineage &&
    (ours.id === theirs.id || follows(ours, theirs) || theirs.id === lineage.root)
  );
};
homeSync.canRebase = (n, local, remote) => {
  if (newestLocal(slotKey(n), content)?.json !== local) return false;
  const ours = revisionOf(local);
  const theirs = revisionOf(remote);
  return !!(
    ours &&
    theirs &&
    (ours.id === theirs.id || follows(ours, theirs) || homeSync.canRebaseFreshBlank(n, local, remote))
  );
};
homeSync.isNewRoot = (_n, json) => {
  const revision = revisionOf(json);
  return !!(revision && revision.parent === '' && revision.anchor === '' && revision.home === '');
};
homeSync.canSend = (n, json, baseRevision) => {
  const revision = revisionOf(json);
  if (!revision) return false;
  const acknowledged = homeAcknowledgement(n);
  if (acknowledged) {
    try {
      const local = localStorage.getItem(slotKey(n));
      if (local && revisionOf(local)?.id === acknowledged.id) return true;
    } catch {
      // A marked descendant can still be uploaded from its in-memory remote base.
    }
    return follows(revision, acknowledged);
  }
  if (homeEmptyRevision.get(n) === baseRevision && freshBlank(n, json, baseRevision)) return true;
  if (baseRevision === '"empty"') {
    if (revision.parent === '' && revision.anchor === '' && revision.home === '') return true;
    return newestLocal(slotKey(n), content)?.json === json;
  }
  return false;
};

/** Players mode: from now on the save is this player's own (and '' goes back to the slots). */
export function usePlayer(id: string): void {
  if (player !== id) {
    releaseSaveSession();
    writerIds.clear();
    writerSequences.clear();
    discardUploads();
    playerNeedsReconcile = false;
  }
  player = id;
  if (id) baseline(key(1));
  const n = id ? counter() : 0;
  const confirmed = id && playerBaseRevision();
  syncStatus = n
    ? n === base() && confirmed && confirmed === revisionOf(newestLocal(key(1), content)?.json ?? null)?.id
      ? 'synced'
      : 'pending'
    : '';
  lastJson = '';
  lastLocalSaved = true;
  last = 0;
}
function counter(): number {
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
function setCounter(n: number, id = player, authoritative = false): void {
  const saveKey = `ws_pl_${id}`;
  counterCache.set(saveKey, authoritative ? n : Math.max(counterCache.get(saveKey) ?? 0, n));
  try {
    localStorage.setItem(`${saveKey}_n`, String(n));
  } catch {
    // storage off: the server copy still counts
  }
}
/** The server's counter this device's copy came from (0: never synced). */
function base(): number {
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
function setBase(n: number, id = player, authoritative = false): void {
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
function playerBaseRevision(): string {
  return playerBase()?.revision ?? '';
}
function playerBaseAllows(json: string): boolean {
  if (base() === 0) return true;
  const acknowledged = playerBase();
  if (!acknowledged) return false;
  const baseRevision = acknowledged.revision;
  const rev = revisionOf(json);
  return !!(
    baseRevision &&
    rev &&
    (rev.id === baseRevision ||
      rev.parent === baseRevision ||
      rev.anchor === baseRevision ||
      rev.uploadRoot === baseRevision ||
      rev.firstPending === baseRevision ||
      rev.handover === baseRevision ||
      // A save made between two acknowledgements names neither of them. One writer's saves are a single line of play,
      // so its later save still descends from its acknowledged one.
      (rev.writer.startsWith('w-') && rev.writer === acknowledged.writer && rev.sequence > acknowledged.sequence))
  );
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
function playerEnvelope(n: number, json: string): string {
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
  upload(n, playerEnvelope(n, json), player, force);
}
/** Put these copies in these places in order, passing over one that does not fit. Answers with the ones that are in. */
function putCopies(places: string[], copies: string[]): string[] {
  const put: string[] = [];
  for (const json of copies) {
    const place = places[put.length];
    if (!place) break;
    try {
      localStorage.setItem(place, json);
      put.push(json);
    } catch {
      // A shorter one after it can still fit.
    }
  }
  return put;
}
/**
 * Play on this device the server never took: kept aside for Dad (it is never uploaded). The newest is `_fork`; up to
 * two older ones from other lines of play move to `_fork_2` and `_fork_3`.
 */
function keepFork(id = player, copy?: string): void {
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
      (k, i): k is string => k !== null && k !== j && kept.indexOf(k) === i && !follows(revisionOf(j), revisionOf(k)),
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
/**
 * The older set-aside copies are extra. In a full store they make room, oldest first, for the game being played.
 * `dropped` gets what was removed, so it can be put back if there is room for it afterwards.
 */
function dropOldestFork(saveKey: string, dropped: [key: string, json: string][]): boolean {
  try {
    for (const k of [`${saveKey}_fork_3`, `${saveKey}_fork_2`]) {
      const json = localStorage.getItem(k);
      if (json === null) continue;
      localStorage.removeItem(k);
      if (localStorage.getItem(k) !== null) return false;
      dropped.push([k, json]);
      return true;
    }
  } catch {
    // storage off
  }
  return false;
}
/** Status of this player's last local write, updated without polling browser storage in the pause menu. */
export function playerSaveStatus(): typeof syncStatus {
  return player === net.id ? syncStatus : '';
}
/** A failed initial read must be retried at the title before this game can sync. */
export function playerSyncNeedsReconcile(): boolean {
  return !!player && player === net.id && playerNeedsReconcile;
}
uploads.accepted = (n, id, body) => {
  // A newer save may already be queued. Bind the acknowledgement to the actual PUT.
  if (id) {
    const sent = JSON.parse(body) as { save: unknown };
    const revision = revisionOf(JSON.stringify(sent.save));
    if (revision) rememberPlayerBase(id, n, revision);
    setBase(n, id);
  }
  if (id === player) {
    const saveKey = `ws_pl_${id}`;
    const isLatestPending = pendingUpload(saveKey)?.n === n;
    if (isLatestPending) forgetPending(saveKey, n);
    if (n === counter()) syncStatus = 'synced';
  }
};
uploads.movedOn = (_n, id) => {
  if (id) {
    forgetPending(`ws_pl_${id}`);
    keepFork(id);
  }
};
// Never rotate a newer-version or damaged game out of storage. Reuse the
// existing recovery key first, keep distinct originals separate, and refuse
// the replacement if the browser cannot keep them. These are not Play slots.
const badKeys = (saveKey: string) => ['_bad', '_bad_2', '_bad_3'].map((suffix) => saveKey + suffix);
function preserveUnreadable(store: Pick<Storage, 'getItem' | 'setItem'>, saveKey: string, c: Content): boolean {
  const copies = [saveKey, saveKey + '_tmp', saveKey + '_prev'].map((k) => store.getItem(k));
  const originals = copies.filter((j): j is string => j !== null && !loadable(c, j));
  if (!originals.length) return true;
  const keys = badKeys(saveKey);
  const kept = keys.map((k) => store.getItem(k));
  for (const original of originals) {
    if (kept.includes(original)) continue;
    const index = kept.indexOf(null);
    if (index < 0) return false;
    store.setItem(keys[index]!, original);
    kept[index] = original;
  }
  return true;
}

function writeLocalTo(saveKey: string, json: string): boolean {
  const dropped: [key: string, json: string][] = [];
  const putBack = (): void => {
    for (const [k, text] of dropped.reverse()) putCopies([k], [text]);
  };
  const failed = (): boolean => {
    putBack();
    return false;
  };
  for (;;) {
    try {
      if (!preserveUnreadable(localStorage, saveKey, content)) return failed();
      const old = localStorage.getItem(saveKey);
      localStorage.setItem(`${saveKey}_tmp`, json);
      if (old && loadable(content, old)) localStorage.setItem(`${saveKey}_prev`, old);
      localStorage.setItem(saveKey, json);
      break;
    } catch {
      if (!dropOldestFork(saveKey, dropped)) return failed();
    }
  }
  try {
    localStorage.removeItem(`${saveKey}_tmp`);
  } catch {
    // The main copy has committed; a duplicate temp copy is safe to recover.
  }
  // Saving needs room for the game twice, but only for a moment.
  putBack();
  return true;
}
let last = 0;
let lastJson = '';
let lastLocalSaved = true;
/** the day of the game last sent to the server's copy: a new morning is sent at once */
let homeDay = -1;

export function currentSlot(): number {
  return slot;
}
export function useSlot(n: number): void {
  const changed = slot !== n;
  slot = n;
  baseline(key(n));
  if (changed) {
    lastJson = '';
    lastLocalSaved = true;
    last = 0;
  }
  try {
    localStorage.setItem(savePrefix + 'slot', String(n));
  } catch {
    // storage may be off: the game still plays
  }
}
/**
 * Start or replace a game only after owning the slot lock; take a fresh baseline at that point. `remember` makes it
 * the slot Play carries on, which is right only once the new game really starts.
 */
export function prepareNewSave(n: number, remember = true): void {
  slot = n;
  const saveKey = key(n);
  const current = newestLocal(saveKey, content);
  baselines.set(saveKey, {
    observed: current?.json ?? null,
    anchor: current ? localAnchor(saveKey, content, current) : null,
  });
  attempted.delete(saveKey);
  lastJson = '';
  lastLocalSaved = true;
  last = 0;
  if (!remember) return;
  try {
    localStorage.setItem(savePrefix + 'slot', String(n));
  } catch {
    // storage may be off: the game still plays
  }
}
export function lastSlot(): number {
  try {
    return Number(localStorage.getItem(savePrefix + 'slot') ?? '0') || 0;
  } catch {
    return 0;
  }
}

/** Write the save now. Safe to call often: it does nothing if nothing changed or it has just been written. */
// One game at a time in one browser (re-check 62r): two tabs share the saved game, so the tab that saves first after
// a game starts takes over, and an older tab stops saving and goes back to its title when it is next looked at (the
// title reads the newest game again). A tab at its title never saves, so two tabs cannot send each other round.
let passedOn = false;
let claimed = false;
let tabs: BroadcastChannel | null = null;
try {
  if (typeof document === 'undefined') throw new Error('no page');
  tabs = new BroadcastChannel(savePrefix + 'tab');
  tabs.onmessage = (e) => {
    if (e.data !== 'mine') return;
    // While this page holds its slot's lock no other tab can be playing that slot, so its play since the last
    // autosave is safe to keep. This save must not claim the browser back from the tab that has just started.
    claimed = true;
    if (!passedOn && lockHolds.has(key(slot))) {
      try {
        onLeave.save();
      } catch {
        // a best try: the older save stays
      }
    }
    passedOn = true;
    discardUploads();
    homeDrop();
    if (document.visibilityState === 'visible') location.reload();
  };
  document.addEventListener('visibilitychange', () => {
    if (passedOn && document.visibilityState === 'visible') location.reload();
  });
} catch {
  // no page (a tool or a test) or no BroadcastChannel (an old browser): as before
}

// A rejected attempt must not inherit the success message of the previous
// checkpoint. Keep the last valid lineage for the next real write.
const declined = new WeakSet<Game>();
export function saveDeclined(g: Game): boolean {
  return declined.has(g);
}
function decline(g: Game): false {
  declined.add(g);
  return false;
}

export function saveNow(g: Game, force = false, leaving = false): boolean {
  const now = performance.now();
  // Never in the middle of a story scene: its step is already done but the scene's own effects are not, so a save
  // here would lose them for good (the lit tree, the last letter). The save before the scene stays in place.
  if (g.rt.cut) return false;
  // the page going is the last chance: it is not held back by a save a moment ago
  if (!force && !leaving && now - last < 1500) return false;
  // A cast and a mini-game are not in the save, so a load never resumes one: she stands where she stood. Fish already
  // landed and stars already won are kept. A mini-game is only saved part way when the page goes.
  const mini = leaving && g.rt.mode === 'mini' && miniSaves(g);
  if (!['play', 'card', 'build', 'fishing'].includes(g.rt.mode) && !mini && !force) return false;
  if (passedOn) return decline(g);
  try {
    const raw = serialize(withoutRound(g));
    const saveKey = key(slot);
    if (!player && !sessionOwned(saveKey)) return decline(g);
    const state = baseline(saveKey);
    const local = newestLocal(saveKey, content);
    const priorAttempt = attempted.get(saveKey);
    const storageReadable = localCopiesReadable(saveKey);
    const remote = player ? playerFallback.get(player) : homeFallback.get(slot);
    const stored = local?.json ?? null;
    const unchangedFallback = remote && remote.json === state.observed && stored === remote.local;
    // This tab may retry its own interrupted temp write, or a still earlier one that a refused retry left behind: only
    // this page writes with its writer id. Any other changed copy wins, even if the tabs never exchanged a
    // BroadcastChannel message.
    // The empty baseline is null. Two missing revision IDs do not identify
    // our retry: a different tab may have just installed a legacy save.
    const ownWriter = writerIds.get(saveKey);
    const ownRetry =
      !!local && (local.json === priorAttempt?.json || (!!ownWriter && local.revision?.writer === ownWriter));
    const changed = storageReadable && stored !== state.observed && !ownRetry && !unchangedFallback;
    // The browser's store was cleared while she played. Deleting a slot needs its lock, so while this page holds the
    // lock no one emptied the slot on purpose, and the game in memory is the only copy left.
    const emptied = changed && lockHolds.has(saveKey) && !hasStoredCopy(slot);
    if (changed && !emptied) return decline(g);
    declined.delete(g);
    if (raw === lastJson && !emptied) {
      if (!lastLocalSaved) {
        const retry = priorAttempt;
        if (!retry || retry.raw !== raw) return decline(g);
        lastLocalSaved = writeLocalTo(saveKey, retry.json);
        if (lastLocalSaved) {
          state.observed = retry.json;
          state.anchor = retry.revision;
          if (player) playerFallback.delete(player);
          else homeFallback.delete(slot);
          attempted.delete(saveKey);
        }
        if (player) {
          if (force && !playerNeedsReconcile) retryUpload(player);
        } else {
          try {
            homeSend(slot, retry.json, force || leaving || g.s.day !== homeDay);
          } catch {
            // The in-memory game and local copy remain usable; a later save retries the home copy.
          }
          homeDay = g.s.day;
        }
        return lastLocalSaved;
      }
      // Nothing new for the browser. Save now still retries its outstanding second copy.
      if (force) {
        if (player) {
          if (!playerNeedsReconcile) retryUpload(player);
        } else homeFlush();
      }
      return true;
    }
    if (!claimed) {
      claimed = true;
      tabs?.postMessage('mine');
    }
    const acknowledged = !player && homeAcknowledgement(slot);
    // The live World may have advanced past a failed local write. Only this page still
    // has that payload. Reload and slot changes must start from recoverable bytes.
    const previousJson = player && !lastLocalSaved && priorAttempt ? priorAttempt.json : state.observed;
    const previous = revisionOf(previousJson);
    const uploadRoot =
      player && previous
        ? previous.id === playerBaseRevision()
          ? previous.id
          : previous.uploadRoot || previous.id
        : !player && acknowledged && previous && previous.id !== acknowledged.id
          ? previous.uploadRoot || previous.id
          : '';
    const empty =
      !player && !acknowledged
        ? state.observed === null && state.anchor === null
          ? { base: homeEmptyRevision.get(slot) ?? '', root: '' }
          : state.observed
            ? emptyLineage(slot, state.observed)
            : null
        : null;
    const emptyBase = empty?.base ?? '';
    const emptyRoot = empty?.root ?? '';
    const next = stampRevision(
      raw,
      previous,
      state.anchor,
      player ? '' : (homeAcknowledgement(slot)?.id ?? ''),
      emptyBase,
      emptyRoot,
      uploadRoot,
      writerId(saveKey),
      nextWriterSequence(saveKey),
    );
    attempted.set(saveKey, { raw, ...next });
    let localSaved = false;
    if (player) {
      const n = counter() + 1;
      setCounter(n);
      syncStatus = 'pending';
      const body = playerEnvelope(n, next.json);
      localSaved = writeLocalTo(saveKey, next.json);
      if (!playerNeedsReconcile && playerBaseAllows(next.json)) upload(n, body, player, force);
    } else {
      try {
        localSaved = writeLocalTo(saveKey, next.json);
      } finally {
        // Still send the newest save if browser storage is full or unavailable.
        try {
          homeSend(slot, next.json, force || leaving || g.s.day !== homeDay);
        } catch {
          // A later save retries the home copy.
        }
        homeDay = g.s.day;
      }
    }
    lastLocalSaved = localSaved;
    if (localSaved) {
      state.observed = next.json;
      state.anchor = next.revision;
      attempted.delete(saveKey);
      if (player) playerFallback.delete(player);
      else homeFallback.delete(slot);
    }
    last = now;
    lastJson = raw;
    return localSaved;
  } catch {
    return decline(g);
  }
}

/**
 * The page is hidden or closing (issue 52): the game being played is saved if it changed, in the same places an
 * autosave would save it, and in a mini-game too. Never save in a story scene or a talk.
 */
export function saveOnLeave(g: Game): boolean {
  return saveNow(g, false, true);
}

/**
 * The save before going back to the title: 'saved', 'story' (never in the middle of a story scene: she finishes it
 * first) or 'failed' (the browser would not keep it). Only 'saved' may leave the game.
 */
export function saveToLeave(g: Game): 'saved' | 'story' | 'failed' {
  if (g.rt.cut) return 'story';
  if (!saveNow(g, true)) return 'failed';
  samePlayerNext();
  return 'saved';
}

/**
 * Can the game open this copy? A full load takes a few milliseconds, and the title and the slots panel ask on every
 * redraw, so each answer is kept for the exact text it was given.
 */
const opens = new Map<string, boolean>();
function loadable(c: Content, json: string): boolean {
  let ok = opens.get(json);
  if (ok === undefined) {
    try {
      load(c, json);
      ok = true;
    } catch {
      ok = false;
    }
    if (opens.size >= 12) opens.clear();
    opens.set(json, ok);
  }
  return ok;
}
/** The slot's copies in the order they are tried: the game, then the temporary copy, then the previous one. */
const copyKeys = (n: number) => [key(n), key(n) + '_tmp', key(n) + '_prev'];
/** Choose the first copy the game can actually load, in the same order for every slot action. */
function slotCopy(c: Content, n: number): string | null {
  if (player && n !== 1) return null;
  if (player) {
    const remote = playerFallback.get(player)?.json;
    if (remote && loadable(c, remote)) return remote;
  } else {
    const remote = homeFallback.get(n)?.json;
    if (remote && loadable(c, remote)) return remote;
  }
  const local = newestLocal(key(n), c);
  if (local) return local.json;
  return null;
}

export function readSlot(n: number): string | null {
  return slotCopy(content, n);
}
/** New games prefer a genuinely empty home slot over an unreadable one. */
export function hasStoredCopy(n: number): boolean {
  try {
    return copyKeys(n).some((k) => localStorage.getItem(k) !== null);
  } catch {
    // Storage denied: keep the existing ability to play in memory.
    return false;
  }
}
/**
 * Every stored copy of a home slot that this build cannot open, and all those kept aside (an update can have made one of
 * them good again): for Keep a copy.
 */
export function unreadableCopies(n: number): string[] {
  if (player) return [];
  try {
    const own = copyKeys(n)
      .map((k) => localStorage.getItem(k))
      .filter((j) => j !== null && !loadable(content, j));
    const copies = [...own, ...badKeys(slotKey(n)).map((k) => localStorage.getItem(k))];
    return copies.filter((j, i): j is string => j !== null && copies.indexOf(j) === i);
  } catch {
    return [];
  }
}
export function slotInfo(c: Content, n: number) {
  const json = slotCopy(c, n);
  return json ? summary(c, json) : null;
}
export function loadSlot(c: Content, n: number, names: Record<string, string>, xmas: boolean): Game | null {
  if (player && n !== 1) return null;
  const json = slotCopy(c, n);
  if (!json) return null;
  try {
    const g = load(c, json, names, xmas);
    slot = n;
    const saveKey = key(n);
    const local = newestLocal(saveKey, c);
    const revision = revisionOf(json)?.id ?? null;
    baselines.set(saveKey, {
      observed: json,
      anchor: local?.json === json ? localAnchor(saveKey, c, local) : revision,
    });
    lastJson = '';
    lastLocalSaved = true;
    return g;
  } catch {
    return null;
  }
}
/** `aside`: the copies kept aside because they cannot be opened go as well. Only when she was asked about those. */
export async function deleteSlot(n: number, aside = false): Promise<boolean> {
  if (player) return false;
  const saveKey = slotKey(n);
  const session = await acquireSaveSessionLease(n);
  if (!session) return false;
  try {
    let before: (string | null)[];
    try {
      before = copyKeys(n).map((k) => localStorage.getItem(k));
    } catch {
      return false;
    }
    // Another tab can have put a good game here since she was asked about the ones that cannot open.
    if (aside && before.some((j) => j !== null && loadable(content, j))) return false;
    // With only set-aside copies here there is no game to take off the disk.
    if (!(aside && before.every((j) => j === null)) && !(await homeDelete(n))) return false;
    if (copyKeys(n).some((k, i) => localStorage.getItem(k) !== before[i])) return false;
    for (const k of copyKeys(n)) localStorage.removeItem(k);
    // A copy kept aside that opens after an update is a game: nobody was asked about that one.
    if (aside)
      for (const k of badKeys(saveKey)) {
        const j = localStorage.getItem(k);
        if (j !== null && !loadable(content, j)) localStorage.removeItem(k);
      }
    homeFallback.delete(n);
    baselines.delete(saveKey);
    attempted.delete(saveKey);
    return true;
  } catch {
    return false;
  } finally {
    releaseSaveSession(session);
  }
}

/**
 * Delete for a slot this build cannot open. The disk copy goes with it, so one that does open is never thrown away
 * unseen: 'good' means that it is there, nothing was deleted, and the title brings it back.
 */
export async function deleteUnreadable(n: number): Promise<boolean | 'good'> {
  if (player || slotInfo(content, n)) return false;
  if (hasStoredCopy(n)) {
    let good = false;
    const only = (disk: string | null | undefined) => {
      good = !!disk && loadable(content, disk);
      return !good;
    };
    if (!(await homePrepareReplace(n, () => true, undefined, false, only))) return good ? 'good' : false;
  }
  return deleteSlot(n, true);
}

/** A slot's three copies as the browser holds them: the game, the temporary copy and the previous one. */
function rawCopies(store: Pick<Storage, 'getItem'>, n: number): (string | null)[] {
  const k = slotKey(n);
  return [store.getItem(k), store.getItem(`${k}_tmp`), store.getItem(`${k}_prev`)];
}
/**
 * On the title, home copy only, before the slots are read (package 80): the server's copy comes back into a slot the
 * browser cannot open, or one it has played on from. Unreadable originals are kept aside, and a slot another tab writes
 * to meanwhile is left alone. Returns how many games came back.
 */
export async function takeBackHome(c: Content): Promise<number> {
  if (player) return 0;
  const back: number[] = [];
  const restored = new Set<number>();
  const unowned = new Set<number>();
  for (const n of [1, 2, 3]) {
    const session = await acquireSaveSessionLease(n);
    if (!session) {
      unowned.add(n);
      continue;
    }
    const saveKey = slotKey(n);
    try {
      let before: (string | null)[];
      try {
        before = rawCopies(localStorage, n);
      } catch {
        // Still ask the hosted copy; it can be kept in memory if browser storage is denied.
        before = [null, null, null];
      }
      const local = newestLocal(saveKey, c);
      const ask = () => homeFetch(n, () => local?.json ?? slotCopy(c, n));
      const remote = await ask();
      if (!remote || !loadable(c, remote)) continue;
      const theirs = revisionOf(remote);
      const ours = local ? revisionOf(local.json) : null;
      const newer = !ours || follows(theirs, ours);
      if (!newer || remote === local?.json) continue;
      const wanted = () => {
        try {
          return rawCopies(localStorage, n).every((j, at) => j === before[at]);
        } catch {
          return false;
        }
      };
      // Refresh the ETag only if the hosted bytes are still exactly the copy just compared.
      if (!(await homePrepareReplace(n, wanted, remote)) || !wanted()) continue;
      const saved = writeLocalTo(saveKey, remote);
      if (!saved) {
        homeFallback.set(n, remoteCopy(saveKey, remote));
        continue;
      }
      homeFallback.delete(n);
      baselines.set(saveKey, { observed: remote, anchor: revisionOf(remote)?.id ?? null });
      restored.add(n);
      back.push(n);
    } catch {
      // One unavailable slot does not prevent the other hosted copies from being checked.
    } finally {
      releaseSaveSession(session);
    }
  }
  // A different tab can take over between restoration and seeding. Read and compare again under a lease.
  for (const n of [1, 2, 3]) {
    if (restored.has(n) || unowned.has(n)) continue;
    const lease = await acquireSaveSessionLease(n);
    if (!lease) continue;
    try {
      const active = () => !player && !passedOn && ownsSessionLease(n, lease);
      if (!active()) continue;
      await seedHomeFrom(
        localStorage,
        () => homeFetch(n, () => slotCopy(c, n), active),
        (_, json) => {
          if (active()) homeSend(n, json, true);
        },
        [1, 2, 3].filter((other) => other !== n),
        (json) => loadable(c, json),
        (_, wanted, expected) => homePrepareReplace(n, () => active() && wanted(), expected),
      );
    } finally {
      releaseSaveSession(lease);
    }
  }
  return back.length;
}

/** Refresh a home slot only after Continue has acquired its writer lease. Offline keeps the browser copy playable. */
export async function prepareHomeSlotForContinue(
  n: number,
  c: Content,
  session: SaveSession,
  wanted: () => boolean = () => true,
): Promise<boolean> {
  const active = () => wanted() && ownsSessionLease(n, session);
  if (!active()) return false;
  if (player) return true;

  const localNow = () => newestLocal(slotKey(n), c);
  const remote = await homeFetch(n, () => localNow()?.json ?? slotCopy(c, n), active);
  if (!active()) return false;
  let before: (string | null)[];
  try {
    before = rawCopies(localStorage, n);
  } catch {
    return true;
  }
  const local = localNow();
  const queueLatest = () => {
    const latest = localNow();
    if (active() && latest) homeSend(n, latest.json, true);
  };
  if (remote === undefined) {
    if (local) homeSend(n, local.json, true);
    return true;
  }
  if (remote === null) {
    if (local) homeSend(n, local.json, true);
    return true;
  }
  if (!loadable(c, remote)) return true;

  const theirs = revisionOf(remote);
  const ours = local ? revisionOf(local.json) : null;
  const serverAhead = !ours || follows(theirs, ours);
  const localAhead = !!ours && follows(ours, theirs);
  if (remote === local?.json) return true;
  const unchanged = () => {
    if (!active()) return false;
    try {
      return rawCopies(localStorage, n).every((json, at) => json === before[at]);
    } catch {
      return false;
    }
  };

  if (localAhead) {
    if (!(await homePrepareReplace(n, unchanged, remote)) || !unchanged()) {
      queueLatest();
      return active();
    }
    // The server has a confirmed ancestor. The current browser branch can now advance it using this fresh ETag.
    homeSend(n, local!.json, true);
    return true;
  }
  if (!serverAhead) return true;
  if (!(await homePrepareReplace(n, unchanged, remote)) || !unchanged()) {
    queueLatest();
    return active();
  }

  if (!writeLocalTo(slotKey(n), remote)) {
    homeFallback.set(n, remoteCopy(slotKey(n), remote));
    return true;
  }
  homeFallback.delete(n);
  baselines.set(slotKey(n), { observed: remote, anchor: theirs?.id ?? null });
  return true;
}
/**
 * The other way round: a game that is in the browser but that the server has no copy of yet (it was saved before the
 * server kept copies, or put back from a file) is sent, so it is safe before it is next played. A slot the server
 * already has a copy of is left to the next save. Returns the slots sent.
 */
export async function seedHomeFrom(
  store: Pick<Storage, 'getItem'>,
  ask: (n: number) => Promise<string | null | undefined>,
  send: (n: number, json: string) => void,
  skip: number[] = [],
  valid: (json: string) => boolean = () => true,
  prepare?: (n: number, wanted: () => boolean, expected: string | null) => Promise<boolean>,
): Promise<number[]> {
  const sent: number[] = [];
  const copy = (n: number): SaveCandidate | null => {
    const candidates: SaveCandidate[] = [];
    for (const [order, k] of [slotKey(n), `${slotKey(n)}_tmp`, `${slotKey(n)}_prev`].entries()) {
      try {
        const json = store.getItem(k);
        if (json && valid(json)) candidates.push({ json, revision: readRevision(json), order });
      } catch {
        // A temporarily unreadable browser copy cannot be seeded.
      }
    }
    return newest(candidates);
  };
  for (const n of [1, 2, 3]) {
    if (skip.includes(n)) continue;
    const local = copy(n);
    if (!local) continue;
    // only a clear "none", or a server copy this save causally follows, grants write authority
    const remote = await ask(n).catch(() => undefined);
    if (remote === undefined) continue;
    if (remote !== null) {
      const theirs = revisionOf(remote);
      const ours = revisionOf(local.json);
      if (!follows(ours, theirs)) continue;
      if (remote === local.json) continue;
    }
    const wanted = () => copy(n)?.json === local.json;
    if (!wanted()) continue;
    if (prepare && !(await prepare(n, wanted, remote))) continue;
    if (!wanted()) continue;
    const json = local.json;
    send(n, json);
    sent.push(n);
  }
  return sent;
}

/** Hand Dad a file to keep, from the game in memory: for when the browser will not keep it. */
export function exportSave(g: Game): void {
  const blob = new Blob([serialize(withoutRound(g))], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `ellie-wishing-star-slot${slot}-day${g.s.day}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/**
 * A file chooser can remain open while the active World saves on hide. Never switch its destination. `confirm` is asked
 * with the text of a file the game can read, before anything is written, when the slot is not empty.
 */
export async function importSave(
  c: Content,
  names: Record<string, string>,
  xmas: boolean,
  n: number,
  alive: () => boolean,
  adopt: (game: Game) => void,
  confirm?: (text: string) => Promise<boolean>,
): Promise<Game | null> {
  if (player || ![1, 2, 3].includes(n)) return null;
  const saveKey = slotKey(n);
  let original = slotCopy(c, n);
  try {
    const file = await new Promise<File | null>((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.json,application/json';
      input.onchange = () => resolve(input.files?.[0] ?? null);
      input.oncancel = () => resolve(null);
      input.click();
    });
    if (!file || !alive()) return null;
    const text = await file.text();
    const game = load(c, text, names, xmas);
    if (!alive() || player) return null;
    while (confirm) {
      original = slotCopy(c, n);
      if (original === null && !hasStoredCopy(n)) break;
      if (!(await confirm(text)) || !alive() || player) return null;
      // The game in play can be saved while the question is up. A yes counts only for the game it showed.
      if (slotCopy(c, n) === original) break;
    }
    adopt(game);
    const owned = await acquireSaveSessionLease(n);
    if (!owned) return null;
    try {
      const wanted = () =>
        alive() &&
        !player &&
        !passedOn &&
        ownsSessionLease(n, owned) &&
        slotCopy(c, n) === original &&
        localCopiesReadable(saveKey);
      let accepted = '';
      const commit = (disk: string | null | undefined, etag: string) => {
        if (!wanted()) return false;
        const prior = revisionOf(original);
        const diskId = disk === undefined ? homeAcknowledgement(n)?.id : revisionOf(disk)?.id;
        const next = stampRevision(
          serialize(game),
          prior,
          prior?.id ?? null,
          diskId ?? '',
          disk === null ? etag : '',
          '',
          '',
          writerId(saveKey),
          nextWriterSequence(saveKey),
        );
        // One atomic replacement. A rejected file must never become a recoverable temporary copy.
        if (!preserveUnreadable(localStorage, saveKey, c)) return false;
        const previous = localStorage.getItem(saveKey + '_prev');
        if (original) localStorage.setItem(saveKey + '_prev', original);
        try {
          localStorage.setItem(saveKey, next.json);
        } catch (error) {
          // Restore the previous recovery copy if the replacement itself was refused.
          if (original) {
            try {
              if (previous === null) localStorage.removeItem(saveKey + '_prev');
              else localStorage.setItem(saveKey + '_prev', previous);
            } catch {
              // Storage may have become unavailable altogether; leave the old main copy intact.
            }
          }
          throw error;
        }
        homeFallback.delete(n);
        baselines.set(saveKey, { observed: next.json, anchor: next.revision });
        attempted.delete(saveKey);
        if (slot === n) {
          lastJson = '';
          lastLocalSaved = true;
          last = 0;
        }
        accepted = next.json;
        return true;
      };
      if (!wanted() || !(await homePrepareReplace(n, wanted, undefined, true, commit))) return null;
      homeSend(n, accepted, true);
      return game;
    } finally {
      releaseSaveSession(owned);
    }
  } catch {
    return null;
  }
}

export function localSaveRetained(): boolean {
  return lastLocalSaved && !(player ? playerFallback.has(player) : homeFallback.has(slot));
}

/** If storage refused this checkpoint, only a matching disk acknowledgement counts. */
export function savedOnlyOnDisk(): boolean {
  if (player) return false;
  if (lastLocalSaved) return homeFallback.has(slot);
  const latest = attempted.get(slotKey(slot));
  return !!latest && latest.revision === homeAcknowledgement(slot)?.id;
}

export function autosave(g: Game, site = false): boolean | null {
  // A finished job can lead straight into an activity. Preserve the material
  // debit and the site flag together even inside the usual 1.5 s quiet time.
  if (site && g.rt.mode === 'play' && !g.rt.talk && !g.rt.cut) return saveNow(g, true);
  if (g.rt.cut || !['play', 'card', 'build', 'fishing'].includes(g.rt.mode)) return null;
  if (performance.now() - last < 1500) return null;
  return saveNow(g);
}

/**
 * Players mode, at login and on the title. The server's save wins, unless this device's copy was made from it (its base
 * is the server's counter) and played on further here: then it goes up. Play the server never took is kept aside as the
 * fork. 'login' means the password again; 'offline' plays on the local copy, if there is one.
 */
export async function syncPlayer(alive: () => boolean = () => true): Promise<'ok' | 'login' | 'offline' | 'busy'> {
  if (!player) return 'ok';
  if (player !== net.id) return 'offline';
  // The title may time out or another tab may own this slot. Neither result
  // gives this page a confirmed server revision to build on.
  playerNeedsReconcile = true;
  discardUploads();
  const saveKey = key(1);
  const session = await acquireSaveSessionLease(1);
  if (!session) return 'busy';
  try {
    const remote = await fetchSave(alive);
    if (!alive()) return 'offline';
    if (remote === 'login' || remote === 'offline') return remote;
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
        throw new Error('Invalid player save response');
      rn = o.n;
      rjson = JSON.stringify(o.save);
      if (!loadable(content, rjson)) throw new Error('Unsupported player save');
      rwriter = typeof o.writer === 'string' ? o.writer : '';
    }
    playerNeedsReconcile = false;
    const durableLocal = newestLocal(saveKey, content)?.json ?? null;
    const local = durableLocal ?? playerFallback.get(player)?.json ?? null;
    const localRevision = revisionOf(local);
    const remoteRevision = revisionOf(rjson);
    const localFollowsRemote = !!(
      localRevision &&
      remoteRevision &&
      ((localRevision.writer.startsWith('w-') &&
        localRevision.writer === remoteRevision.writer &&
        localRevision.sequence > remoteRevision.sequence) ||
        localRevision.parent === remoteRevision.id ||
        localRevision.anchor === remoteRevision.id ||
        localRevision.uploadRoot === remoteRevision.id ||
        localRevision.firstPending === remoteRevision.id ||
        localRevision.handover === remoteRevision.id)
    );
    const ln = counter();
    const lb = base();
    const pending = pendingUpload(saveKey);
    const pendingMatches = !!(pending && localRevision?.id === pending.revision && pending.dev === deviceId());
    const serverCounter = rjson ? rn : 0;
    discardUploads();
    const acknowledged = playerBaseRevision();
    if (rjson && remoteRevision) rememberPlayerBase(player, rn, remoteRevision);
    if (rjson && rjson === local) {
      forgetPending(saveKey);
      if (durableLocal) playerFallback.delete(player);
      setCounter(rn, player, true);
      setBase(rn, player, true);
      baselines.set(saveKey, { observed: local, anchor: localRevision?.id ?? null });
      syncStatus = 'synced';
      lastJson = '';
      lastLocalSaved = true;
      return 'ok';
    }
    const pendingFollowsRemote = !rjson ? pending?.base === 0 : localFollowsRemote && pending?.base === rn;
    const pendingSameWriter = !!(rjson && localFollowsRemote && pending?.writer === rwriter);
    if (pendingMatches && pending && pending.n > serverCounter && (pendingFollowsRemote || pendingSameWriter)) {
      setCounter(Math.max(ln, pending.n));
      setBase(serverCounter, player, true);
      syncStatus = 'pending';
      upload(pending.n, wrap(pending.n, local!, pending.dev, pending.writer, pending.base), player, true);
      lastJson = '';
      lastLocalSaved = true;
      return 'ok';
    }
    if (pending) forgetPending(saveKey);
    if (local && (!rjson || localFollowsRemote)) {
      playerFallback.delete(player);
      if (localFollowsRemote) setBase(rn, player, true);
      const pendingRetry = localFollowsRemote && lb === rn && ln > rn;
      const n = pendingRetry ? ln : localFollowsRemote ? Math.max(ln, rn) + 1 : Math.max(ln, 1);
      setCounter(n);
      syncStatus = 'pending';
      sendPlayerSave(n, local);
    } else if (rjson) {
      // A game the server has already acknowledged is not unsent play: keeping it would push out a copy that is. When
      // the server has gone back to an older copy, though, this one may be the only newer game left.
      if (local && local !== rjson && (localRevision?.id !== acknowledged || rn <= lb)) keepFork(player, local);
      const saved = writeLocalTo(saveKey, rjson);
      if (saved) playerFallback.delete(player);
      else playerFallback.set(player, remoteCopy(saveKey, rjson));
      setCounter(rn, player, true);
      setBase(rn, player, true);
      baselines.set(saveKey, {
        observed: rjson,
        anchor: revisionOf(rjson)?.id ?? null,
      });
      syncStatus = 'synced';
    } else {
      forgetPending(saveKey);
      playerFallback.delete(player);
    }
    lastJson = '';
    lastLocalSaved = true;
    return 'ok';
  } catch {
    playerNeedsReconcile = true;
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
function samePlayerNext(): void {
  if (!player) return;
  try {
    sessionStorage.setItem('ws_same_player', `${player} ${Date.now()}`);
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
  return !!player && !!slotInfo(c, 1);
}

/**
 * The first login of the hero's entry on a computer that holds a home-copy slot save, while the server has none for
 * her: the slot to offer ("Carry on your game?"), or 0. Asked once per computer.
 */
export function homeSaveToOffer(c: Content): number {
  if (player !== 'hero' || hasPlayerSave(c) || hasStoredCopy(1)) return 0;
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
  if (player !== 'hero' || ![1, 2, 3].includes(n)) return null;
  const copy = newestLocal(slotKey(n), c);
  return copy ? summary(c, copy.json) : null;
}
/** Yes: the slot's save becomes her save here and on the server (the slot itself is left as it is). No: not again. */
export async function carryOver(n: number, yes: boolean, alive: () => boolean = () => true): Promise<boolean> {
  let session: SaveSession | null = null;
  try {
    if (player !== 'hero' || net.id !== 'hero' || !alive()) return false;
    if (!yes) {
      localStorage.setItem('ws_pl_hero_offered', '1');
      return true;
    }
    session = await acquireSaveSessionLease(1);
    if (!session || !alive() || player !== 'hero' || net.id !== 'hero') return false;
    const remote = await fetchSave(alive);
    if (!alive() || player !== 'hero' || net.id !== 'hero' || remote !== null) return false;
    const saveKey = key(1);
    const j = newestLocal(slotKey(n), content)?.json;
    if (
      !j ||
      (offeredSource && (offeredSource.slot !== n || offeredSource.json !== j)) ||
      !localCopiesReadable(saveKey) ||
      hasStoredCopy(1) ||
      playerFallback.has(player)
    )
      return false;
    beginSaveWriter(1);
    const revision = revisionOf(j)?.id ?? null;
    // The destination is empty. Publish it in a single storage operation before
    // marking a transfer pending, so failure cannot leave a hidden temporary game.
    localStorage.setItem(saveKey, j);
    const c = counter() + 1;
    setCounter(c);
    syncStatus = 'pending';
    const body = playerEnvelope(c, j);
    baselines.set(saveKey, { observed: j, anchor: revision });
    upload(c, body, player);
    try {
      localStorage.setItem('ws_pl_hero_offered', '1');
    } catch {
      // The retained player game itself prevents a second transfer.
    }
    lastJson = '';
    lastLocalSaved = true;
    return true;
  } catch {
    return false;
  } finally {
    if (session) releaseSaveSession(session);
  }
}

/** Christmas layer: on from 1 December to 6 January when set to Auto. */
export function isChristmas(setting: 'auto' | 'on' | 'off', now = new Date()): boolean {
  if (setting === 'on') return true;
  if (setting === 'off') return false;
  const m = now.getMonth();
  const d = now.getDate();
  return m === 11 || (m === 0 && d <= 6);
}
