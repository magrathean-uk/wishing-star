import { afterEach, describe, expect, it, vi } from 'vitest';
import { newGame } from '../src/core/state.ts';
import { content } from '../src/data/content.ts';

type Boundary = { method: 'set' | 'remove'; key: string; timing: 'before' | 'after' };

class SyntheticStorage {
  private readonly values = new Map<string, string>();
  private boundary: Boundary | null = null;
  tripped = false;

  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.interrupt('before', 'set', key);
    this.values.set(key, String(value));
    this.interrupt('after', 'set', key);
  }

  removeItem(key: string): void {
    this.interrupt('before', 'remove', key);
    this.values.delete(key);
    this.interrupt('after', 'remove', key);
  }

  arm(boundary: Boundary): void {
    this.boundary = boundary;
    this.tripped = false;
  }

  private interrupt(timing: Boundary['timing'], method: Boundary['method'], key: string): void {
    const boundary = this.boundary;
    if (!boundary || boundary.timing !== timing || boundary.method !== method || boundary.key !== key) return;
    this.boundary = null;
    this.tripped = true;
    throw new Error(`synthetic interruption ${timing} ${method} ${key}`);
  }
}

function browser(storage: SyntheticStorage, fetcher?: typeof fetch) {
  const channels: { onmessage: ((event: { data: unknown }) => void) | null }[] = [];
  const queue: { from: object; data: unknown }[] = [];
  class DelayedBroadcastChannel {
    onmessage: ((event: { data: unknown }) => void) | null = null;
    constructor(_name: string) {
      channels.push(this);
    }
    postMessage(data: unknown): void {
      queue.push({ from: this, data });
    }
  }
  vi.stubGlobal('localStorage', storage);
  vi.stubGlobal('sessionStorage', new SyntheticStorage());
  vi.stubGlobal('BroadcastChannel', DelayedBroadcastChannel);
  vi.stubGlobal('fetch', fetcher);
  freshTabSurface();
  return {
    flush: () => {
      while (queue.length) {
        const message = queue.shift()!;
        for (const channel of channels) {
          if (channel !== message.from) channel.onmessage?.({ data: message.data });
        }
      }
    },
    queued: () => queue.length,
  };
}

function freshTabSurface(): void {
  vi.stubGlobal('document', Object.assign(new EventTarget(), { title: 'TEST Save fuzz', visibilityState: 'hidden' }));
  vi.stubGlobal('window', new EventTarget());
  // Synthetic schedules exercise the revision-check fallback with delayed BroadcastChannel delivery.
  vi.stubGlobal('navigator', { webdriver: true });
}

function hostedServer() {
  let online = true;
  let stored: string | null = null;
  const calls: { method: string; body: string | null }[] = [];
  const fetch: typeof globalThis.fetch = async (_input, init = {}) => {
    const method = init.method ?? 'GET';
    const body = typeof init.body === 'string' ? init.body : null;
    calls.push({ method, body });
    if (!online) throw new TypeError('synthetic offline');
    if (method === 'GET') return stored ? new Response(stored) : new Response(null, { status: 204 });
    if (method === 'PUT') {
      const envelope = JSON.parse(body!) as { n: number };
      const current = stored ? (JSON.parse(stored) as { n: number }).n : 0;
      if (envelope.n <= current) return Response.json({ n: current }, { status: 409 });
      stored = body;
      return Response.json({ ok: true, n: envelope.n });
    }
    return new Response(null, { status: 404 });
  };
  return {
    fetch,
    calls,
    get stored() {
      return stored;
    },
    set online(value: boolean) {
      online = value;
    },
  };
}

function replay(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return state >>> 0;
  };
}

function shuffle<T>(items: T[], rand: () => number): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = rand() % (i + 1);
    [result[i], result[j]] = [result[j]!, result[i]!];
  }
  return result;
}

function game(day: number) {
  const g = newGame(content, { hero: 'bluey', seed: 43 });
  g.rt.mode = 'play';
  g.rt.cut = null;
  g.s.day = day;
  return g;
}

async function freshSaveModule() {
  vi.resetModules();
  // A reopened synthetic tab has its own page event targets while sharing storage and the relay bus.
  freshTabSurface();
  return await import('../src/game/save.ts');
}

async function playerTab(storage: SyntheticStorage, server: ReturnType<typeof hostedServer>) {
  browser(storage, server.fetch);
  const save = await freshSaveModule();
  const net = await import('../src/game/net.ts');
  net.net.on = true;
  net.restoreSession('p1', 'synthetic-session');
  save.usePlayer('p1');
  return { save, net };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe('save state schedules', () => {
  it('matches a persisted-state oracle through seeded save, stale-tab, relay and reopen orders', async () => {
    const seeds = [0x51a7, 0x91c3, 0x2f09, 0x6b25, 0xade1, 0x730d, 0xc451, 0x1e87];
    const schedules: string[] = [];
    for (const seed of seeds) {
      const rand = replay(seed);
      const store = new SyntheticStorage();
      const relay = browser(store);
      const seedWriter = await freshSaveModule();
      seedWriter.usePlayer('');
      const start = 2 + (rand() % 3);
      expect(seedWriter.saveNow(game(start), true), `seed=${seed.toString(16)} baseline save`).toBe(true);
      relay.flush();

      const first = await freshSaveModule();
      const second = await freshSaveModule();
      first.usePlayer('');
      second.usePlayer('');
      const leadGame = first.loadSlot(content, 1, {}, false)!;
      const staleGame = second.loadSlot(content, 1, {}, false)!;
      expect(leadGame?.s.day).toBe(start);
      expect(staleGame?.s.day).toBe(start);
      const ahead = start + 6 + (rand() % 5);
      let recoverable = start;
      const actions = shuffle(['lead', 'stale', 'reopen', 'hold', 'relay', 'lead', 'reopen', 'stale'], rand);
      const trace = ['seed-save', 'load-two-tabs', 'save-lead', 'save-stale', ...actions].join('>');
      schedules.push(`${seed.toString(16)}:${trace}`);
      const context = (step: string) => `seed=${seed.toString(16)} step=${step} trace=${trace}`;

      leadGame.s.day = ahead;
      expect(first.saveNow(leadGame, true), context('initial lead save')).toBe(true);
      recoverable = leadGame.s.day;
      expect(second.saveNow(staleGame, true), context('delayed stale save')).toBe(false);
      const afterStale = await freshSaveModule();
      afterStale.usePlayer('');
      expect(afterStale.loadSlot(content, 1, {}, false)?.s.day, context('stale save readback')).toBe(recoverable);

      for (let i = 0; i < actions.length; i++) {
        const action = actions[i]!;
        const step = `${i}:${action}`;
        if (action === 'lead') {
          leadGame.s.day += 1 + (rand() % 3);
          if (first.saveNow(leadGame, true)) recoverable = leadGame.s.day;
        } else if (action === 'stale') {
          expect(second.saveNow(staleGame, true), context(step)).toBe(false);
        } else if (action === 'relay') {
          relay.flush();
        } else if (action === 'reopen') {
          const reopened = await freshSaveModule();
          reopened.usePlayer('');
          expect(reopened.loadSlot(content, 1, {}, false)?.s.day, context(step)).toBe(recoverable);
        }

        const observer = await freshSaveModule();
        observer.usePlayer('');
        const observed = observer.loadSlot(content, 1, {}, false)?.s.day;
        expect(observed, context(`${step}:oracle-check`)).toBe(recoverable);
      }
      relay.flush();
      const end = await freshSaveModule();
      end.usePlayer('');
      expect(end.loadSlot(content, 1, {}, false)?.s.day, context('final reopen')).toBe(recoverable);
    }
    expect(
      new Set(schedules.map((entry) => entry.split(':')[1])).size,
      'seeds produce different operation orders',
    ).toBeGreaterThan(1);
  });

  it('reopens on an acknowledged base and retries the same pending revision and body', async () => {
    const store = new SyntheticStorage();
    const server = hostedServer();
    store.setItem('ws_device', '0123456789abcdef0123456789abcdef');
    const { save: tab, net } = await playerTab(store, server);

    expect(tab.saveNow(game(8), true), 'first local and hosted save').toBe(true);
    await vi.waitFor(() => expect(server.stored && (JSON.parse(server.stored) as { n: number }).n).toBe(1));
    await vi.waitFor(() => expect(store.getItem('ws_pl_p1_base')).toBe('1'));

    server.online = false;
    expect(tab.saveNow(game(15), true), 'the browser copy is kept while the network is down').toBe(true);
    await vi.waitFor(() =>
      expect(
        server.calls.some(
          ({ method, body }) =>
            method === 'PUT' && !!body && (JSON.parse(body) as { save: { day: number } }).save.day === 15,
        ),
      ).toBe(true),
    );
    const failedBody = server.calls.find(
      ({ method, body }) =>
        method === 'PUT' && !!body && (JSON.parse(body) as { save: { day: number } }).save.day === 15,
    )?.body;
    expect(server.stored && (JSON.parse(server.stored) as { save: { day: number } }).save.day).toBe(8);
    net.discardUploads();

    server.online = true;
    const { save: reopened } = await playerTab(store, server);
    expect(await reopened.syncPlayer()).toBe('ok');
    await vi.waitFor(() =>
      expect(server.stored && (JSON.parse(server.stored) as { save: { day: number } }).save.day).toBe(15),
    );
    const retryBody = server.calls.findLast(
      ({ method, body }) =>
        method === 'PUT' && !!body && (JSON.parse(body) as { save: { day: number } }).save.day === 15,
    )?.body;
    expect(retryBody, 'retry preserves the pending hosted payload').toBe(failedBody);
    expect(reopened.loadSlot(content, 1, {}, false)?.s.day).toBe(15);
  });

  it.each([
    ['quota before temporary write', { method: 'set', key: 'ws_pl_p1_tmp', timing: 'before' } as const, 8, false],
    ['temporary candidate', { method: 'set', key: 'ws_pl_p1_tmp', timing: 'after' } as const, 21, false],
    ['previous-copy stage', { method: 'set', key: 'ws_pl_p1_prev', timing: 'after' } as const, 21, false],
    ['primary-copy stage', { method: 'set', key: 'ws_pl_p1', timing: 'after' } as const, 21, false],
    ['temporary cleanup stage', { method: 'remove', key: 'ws_pl_p1_tmp', timing: 'after' } as const, 21, true],
  ])('recovers progress around the %s interruption', async (_name, boundary, localDay, saveResult) => {
    const store = new SyntheticStorage();
    const server = hostedServer();
    store.setItem('ws_device', '0123456789abcdef0123456789abcdef');
    const { save: initial } = await playerTab(store, server);

    expect(initial.saveNow(game(8), true), 'baseline save').toBe(true);
    await vi.waitFor(() =>
      expect(server.stored && (JSON.parse(server.stored) as { save: { day: number } }).save.day).toBe(8),
    );
    await vi.waitFor(() => expect(store.getItem('ws_pl_p1_base')).toBe('1'));
    const oldRaw = JSON.stringify((JSON.parse(server.stored!) as { save: unknown }).save);

    store.arm(boundary);
    expect(initial.saveNow(game(21), true), 'save result reflects whether the main copy committed').toBe(saveResult);
    expect(store.tripped, `${boundary.timing} ${boundary.method} ${boundary.key} fired`).toBe(true);
    await vi.waitFor(() =>
      expect(server.stored && (JSON.parse(server.stored) as { save: { day: number } }).save.day).toBe(21),
    );
    const interruptedBodies = server.calls
      .filter(
        ({ method, body }) =>
          method === 'PUT' && !!body && (JSON.parse(body) as { save: { day: number } }).save.day === 21,
      )
      .map(({ body }) => body!);
    expect(interruptedBodies.length, 'a hosted PUT carried the interrupted progress').toBeGreaterThan(0);
    expect(new Set(interruptedBodies).size, 'retries keep one exact hosted payload').toBe(1);
    expect(
      (JSON.parse(interruptedBodies[0]!) as { n: number }).n,
      'the next revision follows the acknowledged base',
    ).toBe(2);
    expect(server.stored, 'the server accepted that exact hosted payload').toBe(interruptedBodies[0]);

    server.online = false;
    const { save: offline } = await playerTab(store, server);
    expect(await offline.syncPlayer()).toBe('offline');
    expect(
      offline.loadSlot(content, 1, {}, false)?.s.day,
      'offline recovery uses the newest durable local candidate',
    ).toBe(localDay);

    server.online = true;
    const dirty = new SyntheticStorage();
    dirty.setItem('ws_device', 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa');
    dirty.setItem('ws_pl_p1', '{broken-current');
    dirty.setItem('ws_pl_p1_tmp', '{broken-temp');
    dirty.setItem('ws_pl_p1_prev', oldRaw);
    dirty.setItem('ws_pl_p1_n', '1');
    dirty.setItem('ws_pl_p1_base', '0');
    const { save: recovered } = await playerTab(dirty, server);
    expect(await recovered.syncPlayer()).toBe('ok');
    expect(recovered.loadSlot(content, 1, {}, false)?.s.day, 'dirty local storage takes the hosted copy').toBe(21);
    expect(dirty.getItem('ws_pl_p1')).not.toContain('broken');

    const empty = new SyntheticStorage();
    empty.setItem('ws_device', 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb');
    const { save: freshDevice } = await playerTab(empty, server);
    expect(await freshDevice.syncPlayer()).toBe('ok');
    expect(freshDevice.loadSlot(content, 1, {}, false)?.s.day, 'empty device takes the hosted copy').toBe(21);
  });

  it('reopens the newest of two consecutive temporary-only saves', async () => {
    const store = new SyntheticStorage();
    browser(store);
    const tab = await freshSaveModule();
    tab.usePlayer('');

    expect(tab.saveNow(game(2), true), 'baseline save').toBe(true);
    const main = store.getItem('ws_save_1');
    const anchor = (JSON.parse(main!) as { __wsSave: { id: string } }).__wsSave.id;

    store.arm({ method: 'set', key: 'ws_save_1_tmp', timing: 'after' });
    expect(tab.saveNow(game(3), true), 'first temporary-only save reports the primary write failure').toBe(false);
    expect(store.tripped).toBe(true);
    expect(store.getItem('ws_save_1')).toBe(main);
    expect(JSON.parse(store.getItem('ws_save_1_tmp')!).day).toBe(3);

    store.arm({ method: 'set', key: 'ws_save_1_tmp', timing: 'after' });
    expect(tab.saveNow(game(4), true), 'second temporary-only save reports the primary write failure').toBe(false);
    expect(store.tripped).toBe(true);
    expect(store.getItem('ws_save_1')).toBe(main);
    const newestTemp = JSON.parse(store.getItem('ws_save_1_tmp')!) as {
      day: number;
      __wsSave: { anchor: string; id: string };
    };
    expect(newestTemp.day).toBe(4);
    expect(newestTemp.__wsSave.anchor).toBe(anchor);

    const reopened = await freshSaveModule();
    reopened.usePlayer('');
    expect(
      reopened.loadSlot(content, 1, {}, false)?.s.day,
      'restart selects the latest durable temporary candidate',
    ).toBe(4);
  });

  it('keeps revision metadata bounded over one thousand normal saves', async () => {
    const store = new SyntheticStorage();
    browser(store);
    const tab = await freshSaveModule();
    tab.usePlayer('');
    expect(tab.saveNow(game(1), true), 'initial save').toBe(true);

    const initial = JSON.parse(store.getItem('ws_save_1')!) as { __wsSave: { id: string } };
    let previousId = initial.__wsSave.id;
    let sampleSize = 0;
    for (let day = 2; day <= 1000; day++) {
      expect(tab.saveNow(game(day), true), `save day ${day}`).toBe(true);
      const saved = JSON.parse(store.getItem('ws_save_1')!) as {
        __wsSave: { anchor: string; id: string; parent: string };
      };
      expect(saved.__wsSave.parent, `parent link at day ${day}`).toBe(previousId);
      previousId = saved.__wsSave.id;
      if (day === 2) sampleSize = JSON.stringify(saved.__wsSave).length;
      if (day === 1000) {
        expect(JSON.stringify(saved.__wsSave).length, 'sequence digits add only bounded metadata').toBeLessThanOrEqual(
          sampleSize + 8,
        );
        expect(JSON.stringify(saved.__wsSave).length).toBeLessThan(256);
      }
    }

    const reopened = await freshSaveModule();
    reopened.usePlayer('');
    expect(reopened.loadSlot(content, 1, {}, false)?.s.day).toBe(1000);
  }, 30_000);
});
