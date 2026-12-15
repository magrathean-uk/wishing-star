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
  let drop = false;
  let stored: string | null = null;
  const calls: { method: string; body: string | null }[] = [];
  const fetch: typeof globalThis.fetch = async (_input, init = {}) => {
    const method = init.method ?? 'GET';
    const body = typeof init.body === 'string' ? init.body : null;
    calls.push({ method, body });
    if (!online) throw new TypeError('synthetic offline');
    if (method === 'GET') return stored ? new Response(stored) : new Response(null, { status: 204 });
    if (method === 'PUT') {
      const envelope = JSON.parse(body!);
      const old = stored && JSON.parse(stored);
      if (
        old &&
        stored !== body &&
        (envelope.n <= old.n || (envelope.base !== old.n && envelope.writer !== old.writer))
      )
        return Response.json({ n: old.n }, { status: 409 });
      stored = body;
      if (drop) throw new TypeError('response lost');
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
    set drop(value: boolean) {
      drop = value;
    },
    set online(value: boolean) {
      online = value;
    },
  };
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

describe('hosted recovery regressions', () => {
  it('keeps a server-only copy through a second sync when local storage refused it', async () => {
    const server = hostedServer();
    const first = await playerTab(new SyntheticStorage(), server);
    expect(first.save.saveNow(game(12), true)).toBe(true);
    await vi.waitFor(() => expect(server.stored).not.toBeNull());
    const store = new SyntheticStorage();
    const second = await playerTab(store, server);
    store.arm({ method: 'set', key: 'ws_pl_p1_tmp', timing: 'before' });
    expect(await second.save.syncPlayer()).toBe('ok');
    expect(second.save.localSaveRetained()).toBe(false);
    expect(await second.save.syncPlayer()).toBe('ok');
    expect(second.save.localSaveRetained()).toBe(false);
    expect(second.save.loadSlot(content, 1, {}, false)?.s.day).toBe(12);
  });
  it('keeps a long uninterrupted run after two lost replies and an offline interval', async () => {
    const store = new SyntheticStorage();
    const server = hostedServer();
    const { save } = await playerTab(store, server);
    save.saveNow(game(1), true);
    await vi.waitFor(() => expect(store.getItem('ws_pl_p1_base')).toBe('1'));
    server.drop = true;
    for (const day of [2, 3]) {
      save.saveNow(game(day), true);
      await vi.waitFor(() => expect(JSON.parse(server.stored!).save.day).toBe(day));
    }
    server.online = false;
    for (let day = 4; day <= 22; day++) expect(save.saveNow(game(day), true)).toBe(true);
    const { save: back } = await playerTab(store, server);
    server.online = true;
    server.drop = false;
    expect(await back.syncPlayer()).toBe('ok');
    expect(back.loadSlot(content, 1, {}, false)?.s.day).toBe(22);
    await vi.waitFor(() => expect(JSON.parse(server.stored!).save.day).toBe(22));
  });
  it('does not grant a stale reload the writer of a lost hosted acknowledgement', async () => {
    const store = new SyntheticStorage();
    const server = hostedServer();
    const { save } = await playerTab(store, server);
    const tab = sessionStorage;
    save.saveNow(game(1), true);
    await vi.waitFor(() => expect(store.getItem('ws_pl_p1_base')).toBe('1'));
    server.drop = true;
    store.arm({ method: 'set', key: 'ws_pl_p1_tmp', timing: 'before' });
    expect(save.saveNow(game(2), true)).toBe(false);
    await vi.waitFor(() => expect(JSON.parse(server.stored!).save.day).toBe(2));
    server.online = false;
    const { save: back } = await playerTab(store, server);
    vi.stubGlobal('sessionStorage', tab);
    expect(await back.syncPlayer()).toBe('offline');
    expect(back.loadSlot(content, 1, {}, false)?.s.day).toBe(1);
    back.beginSaveWriter();
    server.online = true;
    server.drop = false;
    back.saveNow(game(3), true);
    await vi.waitFor(() => expect(server.calls.some((c) => c.body && JSON.parse(c.body).save.day === 3)).toBe(true));
    expect(JSON.parse(server.stored!).save.day).toBe(2);
  });
  it('never uploads a stale local game after acknowledged progress could not be stored', async () => {
    const store = new SyntheticStorage();
    const server = hostedServer();
    store.setItem('ws_device', '0123456789abcdef0123456789abcdef');
    const { save: first } = await playerTab(store, server);
    expect(first.saveNow(game(8), true)).toBe(true);
    await vi.waitFor(() => expect(store.getItem('ws_pl_p1_base')).toBe('1'));
    store.arm({ method: 'set', key: 'ws_pl_p1_tmp', timing: 'before' });
    expect(first.saveNow(game(21), true)).toBe(false);
    await vi.waitFor(() => expect(store.getItem('ws_pl_p1_base')).toBe('2'));
    server.online = false;
    store.arm({ method: 'set', key: 'ws_pl_p1_tmp', timing: 'before' });
    expect(first.saveNow(game(22), true)).toBe(false);
    const { save: offline } = await playerTab(store, server);
    expect(await offline.syncPlayer()).toBe('offline');
    expect(offline.loadSlot(content, 1, {}, false)?.s.day).toBe(8);
    expect(offline.saveNow(game(23), true)).toBe(true);
    server.online = true;
    const { save: reopened } = await playerTab(store, server);
    expect(await reopened.syncPlayer()).toBe('ok');
    expect(reopened.loadSlot(content, 1, {}, false)?.s.day).toBe(21);
    expect(
      server.calls.filter((c) => c.method === 'PUT' && c.body && [8, 23].includes(JSON.parse(c.body).save.day)).length,
    ).toBe(1);
    expect(reopened.saveNow(game(24), true)).toBe(true);
    await vi.waitFor(() => expect(JSON.parse(server.stored!).save.day).toBe(24));
  });

  it.each([1, 2, 3])('offers and transfers home slot %i after login', async (n) => {
    const store = new SyntheticStorage();
    const server = hostedServer();
    const { save, net } = await playerTab(store, server);
    net.restoreSession('hero', 'synthetic-session');
    save.usePlayer('');
    save.useSlot(n);
    expect(save.saveNow(game(12), true)).toBe(true);
    const original = store.getItem(`ws_save_${n}`);
    save.usePlayer('hero');
    expect(save.homeSaveToOffer(content)).toBe(n);
    expect(await save.carryOver(n, true)).toBe(true);
    expect(store.getItem(`ws_save_${n}`)).toBe(original);
    expect(save.loadSlot(content, 1, {}, false)?.s.day).toBe(12);
    await vi.waitFor(() => expect(JSON.parse(server.stored!).save.day).toBe(12));
  });
  it('retains the offer when the source vanishes or a hosted game appears', async () => {
    const store = new SyntheticStorage();
    const server = hostedServer();
    const { save, net } = await playerTab(store, server);
    net.restoreSession('hero', 'synthetic-session');
    save.usePlayer('');
    save.useSlot(2);
    expect(save.saveNow(game(12), true)).toBe(true);
    save.usePlayer('hero');
    expect(save.homeSaveToOffer(content)).toBe(2);
    const source = store.getItem('ws_save_2')!;
    store.setItem('ws_save_2', JSON.stringify({ ...JSON.parse(source), day: 19 }));
    expect(await save.carryOver(2, true)).toBe(false);
    store.removeItem('ws_save_2');
    expect(await save.carryOver(2, true)).toBe(false);
    store.setItem('ws_save_2', source);
    expect(save.homeSaveToOffer(content)).toBe(2);
    await server.fetch('/save', { method: 'PUT', body: JSON.stringify({ n: 1, save: JSON.parse(source) }) });
    expect(await save.carryOver(2, true)).toBe(false);
    expect(store.getItem('ws_pl_hero_offered')).toBeNull();
    expect(store.getItem('ws_pl_hero')).toBeNull();
    expect(JSON.parse(server.stored!).save.day).toBe(12);
  });

  it('records an explicit refusal and retains the original game', async () => {
    const store = new SyntheticStorage();
    const server = hostedServer();
    const { save, net } = await playerTab(store, server);
    net.restoreSession('hero', 'synthetic-session');
    save.usePlayer('');
    expect(save.saveNow(game(7), true)).toBe(true);
    const original = store.getItem('ws_save_1');
    save.usePlayer('hero');
    expect(await save.carryOver(1, false)).toBe(true);
    expect(save.homeSaveToOffer(content)).toBe(0);
    expect(store.getItem('ws_save_1')).toBe(original);
  });
});
