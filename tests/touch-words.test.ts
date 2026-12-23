// On a touch screen a line names the button that is really there, never a key: every line she can see that names a key
// has a touch version (touchLine in src/data/strings.ts), and that version names no key itself.
import { describe, expect, it } from 'vitest';
import type { Line } from '../src/core/types.ts';
import { content } from '../src/data/content.ts';
import { touchLine } from '../src/data/strings.ts';

const KEY = /\b(Space|Escape|Enter|Shift|Backspace|[Aa]rrow keys)\b|\b([Pp]ress|[Hh]old|[Tt]ap|with) [B-Z]\b|\b[A-Z]: /;

/** Every sentence of the content outside the strings table, with where it stands. */
function lines(): [where: string, text: string][] {
  const out: [string, string][] = [];
  const add = (where: string, l: Line | undefined): void => {
    if (!l) return;
    const text = typeof l === 'string' ? l : l.l;
    // "speaker: words", as src/core/talk.ts reads it
    const i = text.indexOf(': ');
    out.push([where, i >= 1 && i <= 24 ? text.slice(i + 2) : text]);
    if (typeof l === 'string') return;
    for (const c of l.choices ?? []) {
      out.push([where, c.text]);
      for (const t of c.then ?? []) add(where, t);
    }
  };
  for (const [id, q] of Object.entries(content.quests)) {
    for (const l of [...(q.open ?? []), ...(q.close ?? []), ...(q.openAlt ?? []), ...(q.closeAlt ?? [])]) add(id, l);
    q.steps.forEach((s, n) => {
      const where = `${id} step ${n}`;
      for (const l of [...(s.say ?? []), ...(s.sayAlt ?? [])]) add(where, l);
      for (const t of [s.goal, s.far]) if (t) out.push([where, t]);
    });
  }
  for (const [id, it] of Object.entries(content.items)) if (it.desc) out.push([`item ${id}`, it.desc]);
  for (const [id, c] of Object.entries(content.cutscenes)) for (const a of c.acts) add(`scene ${id}`, a.l);
  for (const [id, l] of Object.entries(content.letters)) for (const t of l.text ?? []) out.push([`letter ${id}`, t]);
  for (const [id, c] of Object.entries(content.chars))
    for (const pool of c.chat) for (const t of pool.lines) out.push([`chat ${id}`, t]);
  return out;
}

describe('words on a touch screen', () => {
  it('knows a line that names a key when it sees one', () => {
    for (const t of ['Press R to eat it.', 'Place it with B', 'Hold X to skip', 'Press Space', 'H: help'])
      expect(t).toMatch(KEY);
    for (const t of ['Dig the X with your spade', 'Tap Bow to shoot.', 'Hold Skip to skip the ride.'])
      expect(t).not.toMatch(KEY);
  });

  it('gives every talk line, goal, item and letter that names a key a touch version', () => {
    const all = lines();
    // the two lines that did: the check must still be reading them
    expect(all.filter(([, t]) => KEY.test(t)).length).toBeGreaterThanOrEqual(2);
    for (const [where, t] of all) expect(touchLine(t), where).not.toMatch(KEY);
  });

  it('gives every line of the strings table that names a key a touch version, or the touch screen never shows it', () => {
    // the keys under a menu or the shared place, and the caption on the bottom bar: the view hides them on a touch screen
    const HIDDEN = new Set([
      'proj_keys_take',
      'proj_keys_close',
      'bag_tidy_keys',
      'train_where',
      'journal_grid',
      'letter_next',
      'letter_done',
      'post_help',
      'meet_keys',
      'meet_space',
    ]);
    // these have words of their own under another name
    const OWN: Record<string, string> = {
      hint_key: 'touch_help',
      choose_keys: 'touch_choose',
      credits_key: 'touch_credits',
      meet_pick_keys: 'meet_pick_tap',
      meet_type_keys: 'meet_type_keys_tap',
    };
    const S = content.strings;
    for (const [k, v] of Object.entries(S)) {
      if (!KEY.test(v) || /^(tok|keys):/.test(k) || HIDDEN.has(k)) continue;
      // (the Eat button drops the letter: worldTouchAction in src/game/touch.ts)
      if (k === 'r_eat') continue;
      const own = S[OWN[k] ?? `touch_${k}`] ?? S[`${k}_touch`] ?? touchLine(v);
      expect(own, k).not.toMatch(KEY);
    }
  });

  it('has no touch version left over for a line that is gone', () => {
    const now = new Set([...Object.values(content.strings), ...lines().map(([, t]) => t)]);
    for (const k of Object.keys(content.strings)) if (k.startsWith('touch:')) expect(now.has(k.slice(6)), k).toBe(true);
  });
});
