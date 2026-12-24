import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

vi.mock('phaser', () => ({ default: { Scene: class {} } }));
vi.mock('../src/game/app.ts', () => ({
  app: {
    content: {
      strings: { meet_no: 'Try other words.', meet_no_number: 'Long numbers stay out. Open chat to change it.' },
    },
  },
}));
vi.mock('../src/game/audio.ts', () => ({ Sound: { sfx: vi.fn() } }));
vi.mock('../src/game/input.ts', () => ({ touchState: { device: false } }));
vi.mock('../src/game/net.ts', () => ({ heroAllowed: vi.fn(), showCredit: vi.fn() }));
vi.mock('../src/game/puppet.ts', () => ({ Puppet: class {} }));
vi.mock('../src/game/save.ts', () => ({ slotInfo: vi.fn() }));
vi.mock('../src/game/ui/kit.ts', () => ({
  W: 1920,
  H: 1080,
  INK: '#000000',
  panel: vi.fn(),
  text: () => ({
    setOrigin() {
      return this;
    },
    setText() {
      return this;
    },
  }),
}));
vi.mock('../src/game/ui/players.ts', () => ({}));

import { MeetHud } from '../src/game/meet/MeetHud.ts';

describe('Meadow ready phrases', () => {
  it('sends one phrase in two seconds, however fast the keys are pressed', () => {
    let now = 5000;
    const clock = vi.spyOn(performance, 'now').mockImplementation(() => now);
    try {
      const hud = new MeetHud() as any;
      const phrase = vi.fn();
      Object.assign(hud, { mode: 'play', meet: { phrase } });
      for (let i = 0; i < 6; i++) {
        hud.phrase(i);
        now += 150;
      }
      expect(phrase.mock.calls).toEqual([[0]]);
      now = 7000;
      hud.phrase(3);
      expect(phrase.mock.calls).toEqual([[0], [3]]);
    } finally {
      clock.mockRestore();
    }
  });
});

describe('Meadow chat box', () => {
  it('says above the line that a grown-up can read what is typed', async () => {
    const { strings } = await import('../src/data/strings.ts');
    expect(strings.meet_type_note).toBe('A grown-up can read what you type.');
    const source = readFileSync(new URL('../src/game/meet/MeetHud.ts', import.meta.url), 'utf8');
    const box = source.slice(source.indexOf('private makeLine()'), source.indexOf('private typeOn()'));
    // The note belongs to the box itself, so it shows whenever a child can type.
    expect(box).toMatch(/const note = text\(this, [^\n]*S\('meet_type_note'\)/);
    expect(box).toMatch(/this\.lineBox = this\.add\.container\(0, 0, \[[^\]]*\bnote\b/);
  });
});

describe('Meadow chat draft', () => {
  it('retains a refused line for editing and ignores acknowledgements for an older submission', () => {
    const hud = new MeetHud() as any;
    const field = { value: '', focus: vi.fn(), blur: vi.fn() };
    const say = vi.fn();
    const messages: string[] = [];
    Object.assign(hud, {
      mode: 'play',
      field,
      meet: { chatOn: true, frozen: false, keys: { reset: vi.fn() }, say, notes: [] },
      lineHelp: { setText: vi.fn() },
      lineText: { setText: vi.fn() },
      lineBox: { setVisible: vi.fn() },
      say: (line: string) => messages.push(line),
    });
    hud.openLine();
    field.value = 'Merry Christmas 2026!';
    hud.closeLine(true);
    expect(say).toHaveBeenCalledWith('Merry Christmas 2026!', 1);
    hud.meet.notes.push({ kind: 'no', n: 1, reason: 'number' });
    hud.notes();
    expect(messages).toContain('Long numbers stay out. Open chat to change it.');
    hud.openLine();
    expect(field.value).toBe('Merry Christmas 2026!');
    field.value = 'Merry Christmas!';
    hud.closeLine(true);
    hud.meet.notes.push({ kind: 'sent', n: 1 });
    hud.notes();
    hud.openLine();
    expect(field.value).toBe('Merry Christmas!');
    hud.closeLine(true);
    hud.meet.notes.push({ kind: 'sent', n: 3 });
    hud.notes();
    hud.openLine();
    expect(field.value).toBe('');
  });

  it('keeps the line being typed when the connection breaks, and Back leaves during the wait', () => {
    const hud = new MeetHud() as any;
    const field = { value: '', focus: vi.fn(), blur: vi.fn() };
    const shown = (visible: boolean) => ({
      visible,
      setVisible(v: boolean) {
        this.visible = v;
        return this;
      },
    });
    const buttons = [24, 500].map((x) => ({ x, y: 24, w: 150, h: 64, act: vi.fn(), g: shown(true), t: shown(true) }));
    const leave = vi.fn();
    Object.assign(hud, {
      mode: 'play',
      field,
      buttons,
      big: { setText: () => ({ setVisible: vi.fn() }) },
      meet: { chatOn: true, frozen: false, keys: { reset: vi.fn() }, notes: [], leave },
      lineHelp: { setText: vi.fn() },
      lineText: { setText: vi.fn() },
      lineBox: { setVisible: vi.fn() },
    });
    hud.openLine();
    field.value = 'Shall we race';
    hud.meet.rejoining = true;
    hud.meet.notes.push({ kind: 'rejoin' });
    hud.notes();
    expect(hud.mode).toBe('wait');
    expect(hud.draft).toBe('Shall we race');
    expect(hud.meet.frozen).toBe(true);
    expect(buttons.map((b) => b.g.visible)).toEqual([true, false]);
    hud.tap(550, 50);
    expect(leave).not.toHaveBeenCalled();
    hud.tap(50, 50);
    expect(leave).toHaveBeenCalledTimes(1);
    // back in the meadow with a keyboard, the line is open again with the same words
    hud.mode = 'play';
    hud.typeOn();
    expect(hud.mode).toBe('chat');
    expect(field.value).toBe('Shall we race');
  });

  it('keeps a changed draft when the answer to the line before it comes late', () => {
    const handlers: Record<string, () => void> = {};
    const field = {
      value: '',
      style: {},
      setAttribute: vi.fn(),
      addEventListener: (type: string, act: () => void) => {
        handlers[type] = act;
      },
      focus: vi.fn(),
      blur: () => handlers.blur!(),
    };
    vi.stubGlobal('document', {
      createElement: () => field,
      body: { appendChild: vi.fn() },
      hasFocus: () => true,
    });
    try {
      const hud = new MeetHud() as any;
      const box = {
        setDepth() {
          return this;
        },
        setVisible() {
          return this;
        },
      };
      Object.assign(hud, {
        mode: 'play',
        add: { graphics: () => ({}), container: () => box },
        meet: { chatOn: true, frozen: false, keys: { reset: vi.fn() }, say: vi.fn(), notes: [] },
      });
      hud.makeLine();
      hud.openLine();
      field.value = 'Hello';
      hud.closeLine(true);
      // no answer yet: the line is opened again, changed, and left with a tap elsewhere
      hud.openLine();
      expect(field.value).toBe('Hello');
      field.value = 'Hello, shall we race?';
      field.blur();
      expect(hud.mode).toBe('play');
      hud.meet.notes.push({ kind: 'sent', n: 1 });
      hud.notes();
      hud.openLine();
      expect(field.value).toBe('Hello, shall we race?');
      // left as it was sent, it is gone once the answer comes
      hud.closeLine(true);
      hud.openLine();
      field.blur();
      hud.meet.notes.push({ kind: 'sent', n: 2 });
      hud.notes();
      hud.openLine();
      expect(field.value).toBe('');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
