// What this page is doing with saves now: who plays, in which slot, and how the last save went. One page plays one game.
import { savePrefix } from '../viewMode.ts';

export const page = {
  /** players mode: the logged-in player's id; '' is the home copy with its three slots */
  player: '',
  slot: 1,
  syncStatus: '' as 'pending' | 'synced' | '',
  // After an unavailable initial read, local progress may descend from a stale copy.
  // Wait for reconciliation before sending anything from this page.
  playerNeedsReconcile: false,
  /** when the last save was written, its text without the marker, and whether the browser kept it */
  last: 0,
  lastJson: '',
  lastLocalSaved: true,
  /** another tab has taken over: this one no longer saves */
  passedOn: false,
};
export const slotKey = (n: number) => `${savePrefix}save_${n}`;
export const key = (n: number) => (page.player ? `ws_pl_${page.player}` : slotKey(n));
