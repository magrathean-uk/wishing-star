// The title's New game and Play rows, as plain rules (issue 12): no Phaser, no storage.

/** The row after the three games in the full-slots panel: the way back, where the panel opens. */
export const WAY_BACK = 3;

/** New game asks first when a game is saved and a slot is free; with none saved, or all three full, it does not. */
export function newGameAsks(have: number[]): boolean {
  return have.length > 0 && have.length < 3;
}

/** The slot Play carries on: the last game played if it is still saved, else the first saved one (0 for none). */
export function playSlot(have: number[], last: number): number {
  return have.includes(last) ? last : (have[0] ?? 0);
}

/** The Play row's words, "Play: Ellie, day 5"; plain "Play" when a field is missing. */
export function playRow(template: string | undefined, hero: string | undefined, day: number | undefined): string {
  if (!template || !hero || !day) return 'Play';
  return template.replace('{hero}', hero).replace('{day}', String(day));
}

/** What a row of the full-slots panel does: the slot it starts a new game in, or null for the way back. */
export function replaceTarget(sel: number): number | null {
  return sel === WAY_BACK ? null : sel + 1;
}
