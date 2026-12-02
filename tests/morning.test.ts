import { describe, expect, it } from 'vitest';
import { load, serialize } from '../src/core/save.ts';
import { newGame } from '../src/core/state.ts';
import { content } from '../src/data/content.ts';
import { visitGreeting } from '../src/game/ui/morning.ts';

describe('a visitor morning card', () => {
  it('shows the authored greeting for the same visitor and gift after a save round trip', () => {
    const g = newGame(content, { seed: 7, hero: 'ellie' });
    const visit = content.chars.bingo!.visit!;
    g.s.flags['visited:bingo'] = g.s.day;
    g.s.visit = { who: 'bingo', gift: visit.gift, n: visit.n ?? 1 };
    expect(visitGreeting(g, 'bingo', visit.gift, visit.n)).toBe(visit.line);
    const restored = load(content, serialize(g));
    expect(visitGreeting(restored, 'bingo', visit.gift, visit.n)).toBe(visit.line);
  });

  it('leaves arrivals, quest cards, fallback gifts and old visits without the greeting', () => {
    const g = newGame(content, { seed: 7, hero: 'ellie' });
    const visit = content.chars.bingo!.visit!;
    g.s.visit = { who: 'bingo', gift: visit.gift, n: visit.n ?? 1 };
    expect(visitGreeting(g, 'bingo', visit.gift, visit.n)).toBe('');
    g.s.flags['visited:bingo'] = g.s.day;
    expect(visitGreeting(g, 'bingo')).toBe('');
    expect(visitGreeting(g, 'bingo', 'bread', 1)).toBe('');
    expect(visitGreeting(g, 'bingo', visit.gift, (visit.n ?? 1) + 1)).toBe('');
    g.s.visit = { who: 'bingo', gift: 'bread', n: 1 };
    expect(visitGreeting(g, 'bingo', visit.gift, visit.n)).toBe('');
    g.s.day++;
    expect(visitGreeting(g, 'bingo', visit.gift, visit.n)).toBe('');
    expect(visitGreeting(g, 'unknown', 'bread', 1)).toBe('');
  });
});
