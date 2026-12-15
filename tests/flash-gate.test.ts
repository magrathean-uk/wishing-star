import { describe, expect, it } from 'vitest';
import { judge, type Sample } from '../tools/bot/flash.ts';

const sample = (area: string, hold = false, lum = 100): Sample => ({ area, hold, lum });
describe('flash handoff gate', () => {
  it('requires the destination and thirty settled frames', () => {
    const good = [sample('cottage'), sample('island', true), ...Array.from({ length: 31 }, () => sample('island'))];
    expect(judge('door', good, 'island').pass).toBe(true);
    expect(judge('door', good.slice(0, -2), 'island').pass).toBe(false);
    expect(judge('door', good, 'cottage').pass).toBe(false);
    expect(
      judge('door', [sample('cottage'), ...Array.from({ length: 40 }, () => sample('island', true))], 'island').pass,
    ).toBe(false);
    expect(
      judge(
        'door',
        good.map((s) => ({ ...s, lum: 0 })),
        'island',
      ).pass,
    ).toBe(false);
  });
});
