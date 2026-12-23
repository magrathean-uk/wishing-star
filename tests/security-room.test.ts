// What a child may type to the others, and what the chat log keeps of it (tools/release/room.js). The shipped file is
// loaded as it is, with a temporary data folder and a clock that the test moves.
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

interface Player {
  id: string;
  chat: { last: number; times: number[] };
  conn: { send(message: { t: string }): void };
}
interface Room {
  init(options: { who(): null; label(id: string): string; dataDir: string }): void;
  _: {
    clean(raw: string): string;
    refusal(raw: string, cleaned: string): string;
    say(p: Player, raw: string): void;
    move(p: object, m: object): void;
  };
}

const HOUR = 3600000;
const dir = mkdtempSync(join(tmpdir(), 'ws-chat-'));
const data = join(dir, 'data');
// outside the repository there is no package.json, so the file is read as the CommonJS it is
copyFileSync(resolve(import.meta.dirname, '../tools/release/room.js'), join(dir, 'room.js'));
const room = createRequire(join(dir, 'x.js'))('./room.js') as Room;

const OLD_LOGS = ['chat-2026-11-09.log', 'chat-2025-12-25.log'];
const LAST_KEPT = 'chat-2026-11-10.log';
const OTHER_FILES = ['chat-2026-11-09.log.bak', 'my-chat-2026-11-09.log', 'chat-2026-1-1.log', 'players.json'];

beforeAll(() => {
  vi.useFakeTimers({ now: new Date('2026-12-10T12:00:00Z') });
  mkdirSync(data);
  for (const name of [...OLD_LOGS, LAST_KEPT, ...OTHER_FILES]) writeFileSync(join(data, name), 'x');
  room.init({ who: () => null, label: (id) => id, dataDir: data });
});
afterAll(() => {
  vi.useRealTimers();
  rmSync(dir, { recursive: true, force: true });
});

/** Why a typed line is refused, as the server decides it; '' when it goes to the others. */
const why = (raw: string) => room._.refusal(raw, room._.clean(raw));
// a failing line is named by its place, so no listed word is printed as a title
const each = (lines: string[], reason: string) => {
  for (const [i, line] of lines.entries()) expect(why(line), `line ${i + 1}`).toBe(reason);
};

describe('chat: what is refused', () => {
  it('a long number whose digits are joined when a symbol is cleaned away', () => {
    each(['077:009:123', '077#009#123', '077🙂009🙂123', '1❤2❤3❤4'], 'number');
    each(['07:12 03:45', '25:99', '1230'], 'number');
    each(['077! 009! 123', '0770! 1', '1! 2! 3! 4! 5! 6'], 'number');
  });

  it('4 digits beside the same clock time, and sums that are wrong, long or not alone', () => {
    each(['at 12:30 pin 1#2#3#0', '1#2#3#0 or 12:30', `1#2#3#0 ${'word '.repeat(12)}12:30`], 'number');
    each(['7 * 8 = 5678', '077 + 009 = 86', '770 + 900 = 1670', '7 * 8 = 56 and 077', '7*7=49 9*9=81'], 'number');
  });

  it('an address next to words that only look like one', () => {
    each(
      ['awww.example.fr', 'awwwexample', 'awww#example.fr', 'awww-example.fr', 'awww dot example', 'awww. com'],
      'web',
    );
    each(['hello.me too', 'go to example. me', 'go to example. me too', 'jo.hello. me too', 'hello. me'], 'web');
  });

  it('a web address that a cleaned away symbol had split', () => {
    each(['go to example.#com', 'see w#w#w example', 'example#.com'], 'web');
  });

  it('listed words with a common ending, marks between the letters, or a letter from another alphabet', () => {
    each(['that was crappy', 'he farted', 'two dummies', 'they killed it', 'I hated it', 'you losers'], 'word');
    each(['f.a.r.t', 'c-r-a-p', 'b u m s', 'c, r, a, p', 'f a r t'], 'word');
    // what stands behind a digit or a comma is not part of the spaced out word
    each(['f a r t 2 u', 'c r a p, i am sad', 'p o o 4 u', 'f a r t! I fell'], 'word');
    each(['a d\u0131ck', 'd1cky', '\u00feoo'], 'word');
    each(['a f.a.r.t', 'I c-r-a-p', 'c.r.4.p'], 'word');
  });
});

describe('chat: what still passes', () => {
  it('awww, a me that starts a sentence, and a sum that is right', () => {
    each(['awww', 'Awwwww so cute!', 'awww😊', 'Ewww, mud', 'wowww'], '');
    each(['Hello. Me too', 'Yes. Me first!'], '');
    each(['7 * 8 = 56', '7 + 8 = 15', 'I know 12 x 12 = 144!', '56 / 7 = 8'], '');
    each(['12:30 or 12:30?'], '');
  });

  it('ordinary sentences with words that hold or look like listed ones', () => {
    each(
      [
        'as fast as my class',
        'I peer into the dark cave',
        'The killer whale swims fast',
        'We assess the glass',
        'The cocker spaniel is asleep',
        'I had beef jerky and butter',
        'Grandad grows peas and peaches',
        'My hat and his hats are red',
        'He hid in the shed with Kitty',
        "She'll be here and he'll help",
        'A scraper and a bumper car',
        'Dickens wrote a Christmas story',
        'The cockerel and the peacock sing',
        'We played in Essex and Sussex',
        'Pass the bass, it is in the grass',
        'He is skilled at chess',
        'The plumber hurt his thumb',
        'Yesss, we did it!!!',
        'Helllo there',
        'We have P.E. 3 times a week',
        "What's 3 x 5?",
        "It's 3 x 5",
        'It was a booby trap',
        'The cart jerked forward',
        "Don't be so cocky",
      ],
      '',
    );
  });

  it('ages, scores and times', () => {
    each(
      [
        'I am 7 and my sister is 10',
        'We won 12 to 9',
        'I got 717 points',
        'I have a 5.5 shoe',
        'Tea is at 4:55',
        'Come at 12:30 and stay till 13:45',
        'Score: 10 to 8, my best!',
        'I got 100! 5 more to go',
        'Is it 3:45? 5 more minutes',
      ],
      '',
    );
  });
});

describe('the chat log', () => {
  const log = () => {
    const file = join(data, `chat-${new Date().toISOString().slice(0, 10)}.log`);
    return existsSync(file) ? readFileSync(file, 'utf8').trim().split('\n') : [];
  };
  const linesOf = (id: string, kind: string) => log().filter((l) => l.includes(`\t${id}\t${kind}\t`));
  const player = (id: string) => {
    const answers: string[] = [];
    const p: Player = { id, chat: { last: 0, times: [] }, conn: { send: (m) => answers.push(m.t) } };
    return { p, answers };
  };

  it('masks the number or the address that a line was refused for', () => {
    const { p, answers } = player('p1');
    for (const line of ['call 077:009:123', 'write to jo@example.com please', 'go to example.#com now']) {
      room._.say(p, line);
      vi.advanceTimersByTime(2100);
    }
    expect(answers).toEqual(['no', 'no', 'no']);
    expect(linesOf('p1', 'refused:number')[0]).toContain('"call ###:###:###"');
    expect(linesOf('p1', 'refused:at')[0]).toContain('"write to [address] please"');
    expect(linesOf('p1', 'refused:web')[0]).toContain('"go to [address] now"');
  });

  it('masks an address that ends where the line is cut, and one that only cleaning shows', () => {
    writeFileSync(join(data, 'room.json'), JSON.stringify({ muted: ['p7', 'p8'] }));
    vi.advanceTimersByTime(4100);
    // 60 characters end right after "com"
    const cut = `${'so many words '.repeat(3).padEnd(48, 'o')} example.comfort`;
    expect(room._.clean(cut).endsWith(' example.com')).toBe(true);
    room._.say(player('p7').p, cut);
    expect(linesOf('p7', 'muted')[0]).toContain('[address]');
    expect(linesOf('p7', 'muted')[0]).not.toContain('example');
    room._.say(player('p8').p, 'Hi. Look at w#w#w example');
    expect(linesOf('p8', 'muted')[0]).toContain('"[address] at [address]"');
  });

  it('holds a player to 10 lines a minute', () => {
    const { p, answers } = player('p6');
    for (let i = 0; i < 11; i++) {
      room._.say(p, 'hello');
      vi.advanceTimersByTime(2100);
    }
    expect(answers).toEqual([...Array<string>(10).fill('say'), 'slow']);
    // a minute after the first lines there is room again
    vi.advanceTimersByTime(40000);
    room._.say(p, 'hello');
    expect(answers.at(-1)).toBe('say');
  });

  it('keeps the first line of a kind in a minute and then only a count', () => {
    const { p, answers } = player('p2');
    room._.say(p, 'hello');
    for (let i = 0; i < 50; i++) room._.say(p, 'again');
    expect(answers.filter((t) => t === 'slow')).toHaveLength(50);
    expect(linesOf('p2', 'sent')).toHaveLength(1);
    expect(linesOf('p2', 'slow')).toHaveLength(1);
    vi.advanceTimersByTime(60000);
    expect(linesOf('p2', 'slow')).toHaveLength(2);
    expect(linesOf('p2', 'slow')[1]).toContain('and 49 more');
  });

  it('does the same for a muted player, and masks a number there too', () => {
    writeFileSync(join(data, 'room.json'), JSON.stringify({ muted: ['p3'] }));
    vi.advanceTimersByTime(2100);
    const { p, answers } = player('p3');
    for (let i = 0; i < 30; i++) room._.say(p, 'call 077 009 123');
    expect(answers.every((t) => t === 'muted')).toBe(true);
    expect(linesOf('p3', 'muted')).toHaveLength(1);
    expect(linesOf('p3', 'muted')[0]).toContain('"call ### ### ###"');
  });

  it('masks a number that stands after what the others would have seen', () => {
    writeFileSync(join(data, 'room.json'), JSON.stringify({ muted: ['p4'] }));
    vi.advanceTimersByTime(4100);
    const { p } = player('p4');
    room._.say(p, `${'so many words '.repeat(5)}077:009:123`);
    expect(linesOf('p4', 'muted')[0]).toContain('###:###:###');
  });

  it('keeps a player muted while an editor saves room.json, until the file is really gone', () => {
    const file = join(data, 'room.json');
    writeFileSync(file, JSON.stringify({ muted: ['p5'] }));
    vi.advanceTimersByTime(4100);
    const { p, answers } = player('p5');
    const say = () => {
      room._.say(p, 'hello');
      return answers.at(-1);
    };
    expect(say()).toBe('muted');
    rmSync(file);
    vi.advanceTimersByTime(2000);
    expect(say()).toBe('muted');
    vi.advanceTimersByTime(4100);
    expect(say()).toBe('say');
  });

  it('goes after 30 days, at the start and when the day changes, and no other file goes with it', () => {
    for (const name of OLD_LOGS) expect(existsSync(join(data, name)), name).toBe(false);
    for (const name of [LAST_KEPT, ...OTHER_FILES]) expect(existsSync(join(data, name)), name).toBe(true);
    vi.setSystemTime(new Date('2026-12-11T12:00:00Z'));
    vi.advanceTimersByTime(HOUR);
    expect(existsSync(join(data, LAST_KEPT))).toBe(false);
    for (const name of OTHER_FILES) expect(existsSync(join(data, name)), name).toBe(true);
    expect(existsSync(join(data, 'chat-2026-12-10.log'))).toBe(true);
  });
});

it('keeps the place of a player who stands still while the clock is set back', () => {
  const send = vi.fn();
  const p = { x: 10, y: 10, d: 'down', c: 'idle', budget: 1, at: Date.now() + 2000, conn: { send } };
  room._.move(p, { x: 10, y: 10, d: 'down', c: 'idle' });
  expect([p.x, p.y]).toEqual([10, 10]);
  expect(send).not.toHaveBeenCalled();
});
