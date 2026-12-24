// Saves in the browser: three slots, each with a "previous" copy, and one save per player in class play. This file starts,
// writes, reads and deletes them for the rest of the game. src/game/saves holds the parts: which save descends from which
// (lineage.ts), the locks between tabs (locks.ts), the copies in the browser (store.ts), the home server (home.ts) and
// the class server (class.ts).
import { miniSaves, withoutRound } from '../core/minigames.ts';
import { load, serialize } from '../core/save.ts';
import type { Content, Game } from '../core/types.ts';
import { content } from '../data/content.ts';
import {
  discardUploads,
  homeDelete,
  homeDrop,
  homeFlush,
  homePrepareReplace,
  homeSend,
  onLeave,
  retryUpload,
  upload,
} from './net.ts';
import { savePrefix } from './viewMode.ts';
import {
  counter,
  playerBaseAllows,
  playerBaseRevision,
  playerEnvelope,
  samePlayerNext,
  setCounter,
} from './saves/class.ts';
import { emptyLineage, homeAcknowledgement, homeEmptyRevision } from './saves/home.ts';
import { revisionOf, stampRevision } from './saves/lineage.ts';
import {
  acquireSaveSessionLease,
  lockHolds,
  ownsSessionLease,
  releaseSaveSession,
  sessionOwned,
  writerId,
  writerIds,
} from './saves/locks.ts';
import { key, page, slotKey } from './saves/page.ts';
import {
  attempted,
  badKeys,
  baseline,
  baselines,
  copyKeys,
  hasStoredCopy,
  homeFallback,
  loadable,
  localAnchor,
  localCopiesReadable,
  newestLocal,
  nextWriterSequence,
  playerFallback,
  preserveUnreadable,
  slotCopy,
  slotInfo,
  writeLocalTo,
} from './saves/store.ts';

export {
  type SaveSession,
  acquireSaveSession,
  acquireSaveSessionLease,
  beginSaveWriter,
  releaseSaveSession,
} from './saves/locks.ts';
export { hasStoredCopy, lastSlot, slotInfo } from './saves/store.ts';
export { prepareHomeSlotForContinue, seedHomeFrom, takeBackHome } from './saves/home.ts';
export {
  carryOnNext,
  carryOver,
  hasPlayerSave,
  homeSaveToOffer,
  offeredHomeInfo,
  playerSaveStatus,
  playerSyncNeedsReconcile,
  syncPlayer,
  takeCarryOn,
  takeSamePlayer,
  usePlayer,
} from './saves/class.ts';

/** the day of the game last sent to the server's copy: a new morning is sent at once */
let homeDay = -1;
export function currentSlot(): number {
  return page.slot;
}
export function useSlot(n: number): void {
  const changed = page.slot !== n;
  page.slot = n;
  baseline(key(n));
  if (changed) {
    page.lastJson = '';
    page.lastLocalSaved = true;
    page.last = 0;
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
  page.slot = n;
  const saveKey = key(n);
  const current = newestLocal(saveKey, content);
  baselines.set(saveKey, {
    observed: current?.json ?? null,
    anchor: current ? localAnchor(saveKey, content, current) : null,
  });
  attempted.delete(saveKey);
  page.lastJson = '';
  page.lastLocalSaved = true;
  page.last = 0;
  if (!remember) return;
  try {
    localStorage.setItem(savePrefix + 'slot', String(n));
  } catch {
    // storage may be off: the game still plays
  }
}
// One game at a time in one browser (re-check 62r): two tabs share the saved game, so the tab that saves first after
// a game starts takes over, and an older tab stops saving and goes back to its title when it is next looked at (the
// title reads the newest game again). A tab at its title never saves, so two tabs cannot send each other round.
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
    if (!page.passedOn && lockHolds.has(key(page.slot))) {
      try {
        onLeave.save();
      } catch {
        // a best try: the older save stays
      }
    }
    page.passedOn = true;
    discardUploads();
    homeDrop();
    if (document.visibilityState === 'visible') location.reload();
  };
  document.addEventListener('visibilitychange', () => {
    if (page.passedOn && document.visibilityState === 'visible') location.reload();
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
/** Write the save now. Safe to call often: it does nothing if nothing changed or it has just been written. */
export function saveNow(g: Game, force = false, leaving = false): boolean {
  const now = performance.now();
  // Never in the middle of a story scene: its step is already done but the scene's own effects are not, so a save
  // here would lose them for good (the lit tree, the last letter). The save before the scene stays in place.
  if (g.rt.cut) return false;
  // the page going is the last chance: it is not held back by a save a moment ago
  if (!force && !leaving && now - page.last < 1500) return false;
  // A cast and a mini-game are not in the save, so a load never resumes one: she stands where she stood. Fish already
  // landed and stars already won are kept. A mini-game is only saved part way when the page goes.
  const mini = leaving && g.rt.mode === 'mini' && miniSaves(g);
  if (!['play', 'card', 'build', 'fishing'].includes(g.rt.mode) && !mini && !force) return false;
  if (page.passedOn) return decline(g);
  try {
    const raw = serialize(withoutRound(g));
    const saveKey = key(page.slot);
    if (!page.player && !sessionOwned(saveKey)) return decline(g);
    const state = baseline(saveKey);
    const local = newestLocal(saveKey, content);
    const priorAttempt = attempted.get(saveKey);
    const storageReadable = localCopiesReadable(saveKey);
    const remote = page.player ? playerFallback.get(page.player) : homeFallback.get(page.slot);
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
    const emptied = changed && lockHolds.has(saveKey) && !hasStoredCopy(page.slot);
    if (changed && !emptied) return decline(g);
    declined.delete(g);
    if (raw === page.lastJson && !emptied) {
      if (!page.lastLocalSaved) {
        const retry = priorAttempt;
        if (!retry || retry.raw !== raw) return decline(g);
        page.lastLocalSaved = writeLocalTo(saveKey, retry.json);
        if (page.lastLocalSaved) {
          state.observed = retry.json;
          state.anchor = retry.revision;
          if (page.player) playerFallback.delete(page.player);
          else homeFallback.delete(page.slot);
          attempted.delete(saveKey);
        }
        if (page.player) {
          if (force && !page.playerNeedsReconcile) retryUpload(page.player);
        } else {
          try {
            homeSend(page.slot, retry.json, force || leaving || g.s.day !== homeDay);
          } catch {
            // The in-memory game and local copy remain usable; a later save retries the home copy.
          }
          homeDay = g.s.day;
        }
        return page.lastLocalSaved;
      }
      // Nothing new for the browser. Save now still retries its outstanding second copy.
      if (force) {
        if (page.player) {
          if (!page.playerNeedsReconcile) retryUpload(page.player);
        } else homeFlush();
      }
      return true;
    }
    if (!claimed) {
      claimed = true;
      tabs?.postMessage('mine');
    }
    const acknowledged = !page.player && homeAcknowledgement(page.slot);
    // The live World may have advanced past a failed local write. Only this page still
    // has that payload. Reload and slot changes must start from recoverable bytes.
    const previousJson = page.player && !page.lastLocalSaved && priorAttempt ? priorAttempt.json : state.observed;
    const previous = revisionOf(previousJson);
    const uploadRoot =
      page.player && previous
        ? previous.id === playerBaseRevision()
          ? previous.id
          : previous.uploadRoot || previous.id
        : !page.player && acknowledged && previous && previous.id !== acknowledged.id
          ? previous.uploadRoot || previous.id
          : '';
    const empty =
      !page.player && !acknowledged
        ? state.observed === null && state.anchor === null
          ? { base: homeEmptyRevision.get(page.slot) ?? '', root: '' }
          : state.observed
            ? emptyLineage(page.slot, state.observed)
            : null
        : null;
    const home = page.player ? '' : (homeAcknowledgement(page.slot)?.id ?? '');
    const next = stampRevision(raw, previous, {
      anchor: state.anchor,
      home,
      emptyBase: empty?.base ?? '',
      emptyRoot: empty?.root ?? '',
      uploadRoot,
      writer: writerId(saveKey),
      sequence: nextWriterSequence(saveKey),
      known: page.player ? playerBaseRevision() : home,
    });
    attempted.set(saveKey, { raw, ...next });
    let localSaved = false;
    if (page.player) {
      const n = counter() + 1;
      setCounter(n);
      page.syncStatus = 'pending';
      const body = playerEnvelope(n, next.json);
      localSaved = writeLocalTo(saveKey, next.json);
      if (!page.playerNeedsReconcile && playerBaseAllows(next.json)) upload(n, body, page.player, force);
    } else {
      try {
        localSaved = writeLocalTo(saveKey, next.json);
      } finally {
        // Still send the newest save if browser storage is full or unavailable.
        try {
          homeSend(page.slot, next.json, force || leaving || g.s.day !== homeDay);
        } catch {
          // A later save retries the home copy.
        }
        homeDay = g.s.day;
      }
    }
    page.lastLocalSaved = localSaved;
    if (localSaved) {
      state.observed = next.json;
      state.anchor = next.revision;
      attempted.delete(saveKey);
      if (page.player) playerFallback.delete(page.player);
      else homeFallback.delete(page.slot);
    }
    page.last = now;
    page.lastJson = raw;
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
export function readSlot(n: number): string | null {
  return slotCopy(content, n);
}
/**
 * Every stored copy of a home slot that this build cannot open, and all those kept aside (an update can have made one of
 * them good again): for Keep a copy.
 */
export function unreadableCopies(n: number): string[] {
  if (page.player) return [];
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
export function loadSlot(c: Content, n: number, names: Record<string, string>, xmas: boolean): Game | null {
  if (page.player && n !== 1) return null;
  const json = slotCopy(c, n);
  if (!json) return null;
  try {
    const g = load(c, json, names, xmas);
    page.slot = n;
    const saveKey = key(n);
    const local = newestLocal(saveKey, c);
    const revision = revisionOf(json)?.id ?? null;
    baselines.set(saveKey, {
      observed: json,
      anchor: local?.json === json ? localAnchor(saveKey, c, local) : revision,
    });
    page.lastJson = '';
    page.lastLocalSaved = true;
    return g;
  } catch {
    return null;
  }
}
/** `aside`: the copies kept aside because they cannot be opened go as well. Only when she was asked about those. */
export async function deleteSlot(n: number, aside = false): Promise<boolean> {
  if (page.player) return false;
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
  if (page.player || slotInfo(content, n)) return false;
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
/** Hand Dad a file to keep, from the game in memory: for when the browser will not keep it. */
export function exportSave(g: Game): void {
  const blob = new Blob([serialize(withoutRound(g))], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `ellie-wishing-star-slot${page.slot}-day${g.s.day}.json`;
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
  if (page.player || ![1, 2, 3].includes(n)) return null;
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
    if (!alive() || page.player) return null;
    while (confirm) {
      original = slotCopy(c, n);
      if (original === null && !hasStoredCopy(n)) break;
      if (!(await confirm(text)) || !alive() || page.player) return null;
      // The game in play can be saved while the question is up. A yes counts only for the game it showed.
      if (slotCopy(c, n) === original) break;
    }
    adopt(game);
    const owned = await acquireSaveSessionLease(n);
    if (!owned) return null;
    try {
      const wanted = () =>
        alive() &&
        !page.player &&
        !page.passedOn &&
        ownsSessionLease(n, owned) &&
        slotCopy(c, n) === original &&
        localCopiesReadable(saveKey);
      let accepted = '';
      const commit = (disk: string | null | undefined, etag: string) => {
        if (!wanted()) return false;
        const prior = revisionOf(original);
        const diskId = disk === undefined ? homeAcknowledgement(n)?.id : revisionOf(disk)?.id;
        const next = stampRevision(serialize(game), prior, {
          anchor: prior?.id ?? null,
          home: diskId ?? '',
          emptyBase: disk === null ? etag : '',
          emptyRoot: '',
          uploadRoot: '',
          writer: writerId(saveKey),
          sequence: nextWriterSequence(saveKey),
          known: diskId ?? '',
        });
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
        if (page.slot === n) {
          page.lastJson = '';
          page.lastLocalSaved = true;
          page.last = 0;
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
  return page.lastLocalSaved && !(page.player ? playerFallback.has(page.player) : homeFallback.has(page.slot));
}
/** If storage refused this checkpoint, only a matching disk acknowledgement counts. */
export function savedOnlyOnDisk(): boolean {
  if (page.player) return false;
  if (page.lastLocalSaved) return homeFallback.has(page.slot);
  const latest = attempted.get(slotKey(page.slot));
  return !!latest && latest.revision === homeAcknowledgement(page.slot)?.id;
}
export function autosave(g: Game, site = false): boolean | null {
  // A finished job can lead straight into an activity. Preserve the material
  // debit and the site flag together even inside the usual 1.5 s quiet time.
  if (site && g.rt.mode === 'play' && !g.rt.talk && !g.rt.cut) return saveNow(g, true);
  if (g.rt.cut || !['play', 'card', 'build', 'fishing'].includes(g.rt.mode)) return null;
  if (performance.now() - page.last < 1500) return null;
  return saveNow(g);
}
/** Christmas layer: on from 1 December to 6 January when set to Auto. */
export function isChristmas(setting: 'auto' | 'on' | 'off', now = new Date()): boolean {
  if (setting === 'on') return true;
  if (setting === 'off') return false;
  const m = now.getMonth();
  const d = now.getDate();
  return m === 11 || (m === 0 && d <= 6);
}
