// Play Ellie: tiny file server. No dependencies. Runs under plain Node or as a Node single-executable application.
// With no flag: serves ./game next to this program on 127.0.0.1:4173 only, no login (the home copy; WS_PORT may move it).
// With --players (or WS_PLAYERS=1): also a player list, passwords and one save per player (D67), for a reverse proxy
// in front. Settings: WS_PORT (4174), WS_HOST (127.0.0.1), WS_DATA (data/ beside the program), WS_TRUST_PROXY=1 (needed
// behind a proxy: without it every child has the proxy's address and shares one lock).
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const PLAYERS = process.argv.includes('--players') || process.env.WS_PLAYERS === '1';
const HOST = PLAYERS ? process.env.WS_HOST || '127.0.0.1' : '127.0.0.1';
const PORT = Number(process.env.WS_PORT || (PLAYERS ? 4174 : 4173));
const isSea = (() => {
  try {
    return require('node:sea').isSea();
  } catch {
    return false;
  }
})();
const here = isSea ? path.dirname(process.execPath) : __dirname;
const root = fs.realpathSync.native(path.join(here, 'game'));

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.txt': 'text/plain; charset=utf-8',
  '.ico': 'image/x-icon',
};

function send(res, code, body, type) {
  res.writeHead(code, {
    'Content-Type': type || 'text/plain; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(body);
}
const sendJson = (res, code, obj) => send(res, code, JSON.stringify(obj), 'application/json; charset=utf-8');

function serveStatic(req, res, rel) {
  if (rel.includes('\0') || rel.split(/[\\/]/).includes('..')) return send(res, 403, 'Forbidden');
  let file = path.join(root, rel);
  try {
    if (fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    file = fs.realpathSync.native(file);
  } catch {
    return send(res, 404, 'Not found');
  }
  if (file !== root && !file.startsWith(root + path.sep)) return send(res, 403, 'Forbidden');
  // players mode: the personal words (names, Dad's letters) go only to the hero's own entry. Checked on the file
  // found, so another spelling of the path (a double slash, other capitals) cannot get round it.
  if (
    PLAYERS &&
    path.dirname(file) === root &&
    path.basename(file).toLowerCase() === 'personal.json' &&
    who(req) !== 'hero'
  )
    return send(res, 401, 'Log in first');
  fs.readFile(file, (err, data) => {
    if (err) return send(res, 404, 'Not found');
    send(
      res,
      200,
      req.method === 'HEAD' ? '' : data,
      TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream',
    );
  });
}

// ---------------------------------------------------------------- players mode
const DEFAULT_IDS = ['hero', 'p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8', 'p9', 'p10'];
let IDS = DEFAULT_IDS;
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789'; // no 0 o 1 l i: easy for a child to read and type
const TOKEN_LIFE = 180 * 24 * 3600 * 1000;
const MAX_SAVE = 512 * 1024;
const MAX_SMALL = 4096;
const BODY_TIMEOUT = 10000;
let dataDir = '';
let players = {}; // id -> { salt, hash } (scrypt of the password)
let sessions = {}; // sha256(token) hex -> { id, exp, f }

/** Wait until a file's bytes are on the disk, so a power cut after the rename cannot leave an empty or half file. */
function flushFile(file) {
  const fd = fs.openSync(file, 'r+');
  try {
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
}
function writeAtomic(file, text) {
  const tmp = `${file}.${process.pid}.tmp`;
  try {
    fs.writeFileSync(tmp, text, { mode: 0o600 });
    flushFile(tmp);
    fs.renameSync(tmp, file);
  } catch (err) {
    // On a full disk a half-written file would take the space that is left.
    try {
      fs.rmSync(tmp, { force: true });
    } catch {
      // the first error is the one to report
    }
    throw err;
  }
}
const scrypt = (pw, salt) =>
  new Promise((ok, fail) => crypto.scrypt(pw, salt, 32, (err, key) => (err ? fail(err) : ok(key))));
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
// A session and a known device carry this mark of the password they were made with, so a new password ends both.
const passwordMark = (id) => sha256(String(players[id]?.hash)).slice(0, 16);
const label = (id) => (id === 'hero' ? heroName() : id === 'presenter' ? 'Presenter' : `Player ${id.slice(1)}`);

function heroName() {
  try {
    const p = JSON.parse(fs.readFileSync(path.join(root, 'personal.json'), 'utf8'));
    const n = p?.names?.ellie;
    if (typeof n === 'string' && n.trim()) return n.trim().slice(0, 40);
  } catch {
    // no file or a broken one: a plain word
  }
  return 'First player';
}

/** First start: the data folder, the players and the password list. Once made they are never changed. */
async function setupData() {
  dataDir = path.resolve(process.env.WS_DATA || path.join(here, 'data'));
  if (dataDir === root || dataDir.startsWith(root + path.sep)) throw new Error('WS_DATA must not be inside game/');
  fs.mkdirSync(path.join(dataDir, 'saves'), { recursive: true, mode: 0o700 });
  fs.chmodSync(dataDir, 0o700);
  const file = path.join(dataDir, 'players.json');
  if (!fs.existsSync(file)) {
    let seed;
    try {
      seed = JSON.parse(fs.readFileSync(path.join(here, 'players-seed.json'), 'utf8'));
    } catch {
      throw new Error('players-seed.json is missing beside the program');
    }
    if (typeof seed.heroPassword !== 'string' || !seed.heroPassword)
      throw new Error('players-seed.json has no heroPassword');
    const plain = { hero: seed.heroPassword };
    for (const id of IDS.slice(1)) {
      let pw = '';
      for (let i = 0; i < 4; i++) pw += ALPHABET[crypto.randomInt(ALPHABET.length)];
      plain[id] = pw;
    }
    const out = {};
    for (const id of IDS) {
      const salt = crypto.randomBytes(16).toString('hex');
      out[id] = { salt, hash: (await scrypt(plain[id], salt)).toString('hex') };
    }
    const list = IDS.map((id) => `${id === 'hero' ? 'Top of the list' : label(id)}: ${plain[id]}`);
    writeAtomic(path.join(dataDir, 'PASSWORDS.txt'), `${list.join('\n')}\n`);
    writeAtomic(file, `${JSON.stringify(out, null, 2)}\n`);
    console.log(`New players made. The passwords are in ${path.join(dataDir, 'PASSWORDS.txt')}`);
  }
  players = JSON.parse(fs.readFileSync(file, 'utf8'));
  // Presenter is an optional, manually provisioned guest. Never add it to the first-start roster or password list.
  const presenter = Object.hasOwn(players, 'presenter') ? players.presenter : null;
  IDS =
    presenter &&
    typeof presenter === 'object' &&
    !Array.isArray(presenter) &&
    typeof presenter.salt === 'string' &&
    /^[a-f0-9]{32}$/i.test(presenter.salt) &&
    typeof presenter.hash === 'string' &&
    /^[a-f0-9]{64}$/i.test(presenter.hash)
      ? [...DEFAULT_IDS, 'presenter']
      : DEFAULT_IDS;
  try {
    sessions = JSON.parse(fs.readFileSync(path.join(dataDir, 'sessions.json'), 'utf8'));
  } catch {
    sessions = {};
  }
  daily = readJson('tries.json', { day: '', counts: {} });
  if (!daily || typeof daily.day !== 'string' || !daily.counts || typeof daily.counts !== 'object')
    daily = { day: '', counts: {} };
  devices = readJson('devices.json', {}) || {};
  markOldLogins();
}

/**
 * Sessions and devices from before the marks existed are taken as good once and get the mark of today's password. This
 * is done for all of them at the start: one that waited for its next use would outlive a password changed before then.
 */
function markOldLogins() {
  sessions = sessions || {};
  const old = (r) => r && typeof r === 'object' && r.f === undefined;
  const oldSessions = Object.values(sessions).filter(old);
  for (const s of oldSessions) s.f = passwordMark(s.id);
  let oldDevices = 0;
  for (const [id, list] of Object.entries(devices))
    for (const d of Array.isArray(list) ? list.filter(old) : []) {
      d.f = passwordMark(id);
      oldDevices++;
    }
  try {
    if (oldSessions.length) writeAtomic(path.join(dataDir, 'sessions.json'), JSON.stringify(sessions));
    if (oldDevices) writeAtomic(path.join(dataDir, 'devices.json'), JSON.stringify(devices));
  } catch (err) {
    // the marks are in memory, so everyone can play on; the next start tries the files again
    console.error(`sign-in files: ${err.message}`);
  }
}

function saveSessions() {
  const now = Date.now();
  for (const k of Object.keys(sessions)) if (!(sessions[k].exp > now)) delete sessions[k];
  writeAtomic(path.join(dataDir, 'sessions.json'), JSON.stringify(sessions));
}

/** The player a request's bearer token belongs to, or null. */
function who(req) {
  const m = /^Bearer ([A-Za-z0-9_-]{20,100})$/.exec(req.headers.authorization || '');
  if (!m) return null;
  const s = sessions[sha256(m[1])];
  return s && s.exp > Date.now() && IDS.includes(s.id) && s.f === passwordMark(s.id) ? s.id : null;
}

// ---- guessing: four limits work together (package 62f)
// 1. One player's logins are judged one at a time, at most 3 waiting; after a wrong try the next waits 2 s.
// 2. One client address: 5 wrong tries in 15 minutes lock it for 60 s, doubling up to 15 minutes. Tries while locked
//    are not counted. The doubling starts again after an hour without a wrong try.
// 3. One player and day (UTC): after 10 wrong tries from anywhere, no new login until tomorrow (data/tries.json).
// 4. Known devices: a login with a device key from an earlier login of that player is not held by the daily cap, and
//    has its own count as in 2 in place of the address's, so children behind one address cannot lock each other out.
const GAP = 2000;
const QUEUE = 4; // the one being judged and 3 waiting
const DAY_CAP = 10;
const MAX_DEVICES = 8;
// A wrong try is forgotten after this time. It is not shorter than the longest lock, so spreading the tries out to stay
// under 5 never gives more guesses than running into the locks does.
const STRAY = 15 * 60000;
const CALM = 3600000;
const addrs = new Map(); // client address, or a known device -> { fails: [times], locks, until, last }
const queues = new Map(); // player id -> { size, chain, nextAt }
let daily = { day: '', counts: {} }; // the day (UTC, yyyy-mm-dd) and wrong tries per player that day
let devices = {}; // player id -> [{ h: sha256(key) hex, t: time made, f: the password's mark }]
let proxyWarned = false;

const today = () => new Date().toISOString().slice(0, 10);
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
function readJson(name, fallback) {
  try {
    return JSON.parse(fs.readFileSync(path.join(dataDir, name), 'utf8'));
  } catch {
    return fallback;
  }
}

function client(req) {
  const xff = String(req.headers['x-forwarded-for'] || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (process.env.WS_TRUST_PROXY === '1') {
    // the proxy adds the address it saw at the end; anything before it came from the client and may be made up
    if (xff.length) return xff[xff.length - 1];
  } else if (xff.length && !proxyWarned) {
    proxyWarned = true;
    console.log('These requests come through a proxy. Start with WS_TRUST_PROXY=1 or every child shares one lock.');
  }
  return req.socket.remoteAddress || '?';
}

function addrLockedFor(addr) {
  const t = addrs.get(addr);
  return t && t.until > Date.now() ? Math.ceil((t.until - Date.now()) / 1000) : 0;
}
function addrFail(addr) {
  const now = Date.now();
  const t = addrs.get(addr) || { fails: [], locks: 0, until: 0, last: 0 };
  if (t.until > now) return; // locked already: not counted, so the lock does not grow
  if (now - Math.max(t.until, t.last) > CALM) t.locks = 0; // a quiet hour: start small again
  t.last = now;
  t.fails = t.fails.filter((at) => now - at < STRAY).concat(now);
  if (t.fails.length >= 5) {
    t.until = now + Math.min(60000 * 2 ** t.locks, 15 * 60000);
    t.locks++;
    t.fails = [];
  }
  addrs.set(addr, t);
  if (addrs.size > 50000) for (const [k, v] of addrs) if (now - Math.max(v.until, v.last) > CALM) addrs.delete(k);
}

function dayCount(id) {
  if (daily.day !== today()) daily = { day: today(), counts: {} };
  return daily.counts[id] || 0;
}
function dayFail(id) {
  daily.counts[id] = dayCount(id) + 1;
  writeAtomic(path.join(dataDir, 'tries.json'), JSON.stringify(daily));
}
function secondsToTomorrow() {
  const d = new Date();
  return Math.ceil((Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1) - d.getTime()) / 1000);
}

function knownDevice(id, key) {
  if (typeof key !== 'string' || !/^[A-Za-z0-9_-]{20,100}$/.test(key)) return false;
  const h = sha256(key);
  return (devices[id] || []).some((d) => d.h === h && d.f === passwordMark(id));
}
/** A new device key for the player, kept as its hash (the newest 8). */
function newDevice(id) {
  const key = crypto.randomBytes(32).toString('base64url');
  const list = (devices[id] || []).concat({ h: sha256(key), t: Date.now(), f: passwordMark(id) });
  devices[id] = list.slice(-MAX_DEVICES);
  writeAtomic(path.join(dataDir, 'devices.json'), JSON.stringify(devices));
  return key;
}

/** Run `judge` in the player's queue: null when the queue is full (the try is not judged). */
async function inTurn(id, judge) {
  let q = queues.get(id);
  if (!q) {
    q = { size: 0, chain: Promise.resolve(), nextAt: 0 };
    queues.set(id, q);
  }
  if (q.size >= QUEUE) return null;
  q.size++;
  const run = q.chain.then(async () => {
    const wait = q.nextAt - Date.now();
    if (wait > 0) await sleep(wait);
    return judge(q);
  });
  q.chain = run.then(
    () => undefined,
    () => undefined,
  );
  try {
    return await run;
  } finally {
    q.size--;
  }
}

/** Read a request body up to `limit` bytes within a time limit; resolves to the text, or null (the answer is sent). */
function readBody(req, res, limit) {
  return new Promise((done) => {
    const parts = [];
    let size = 0;
    let over = false;
    const timer = setTimeout(() => finish(408, 'Too slow'), BODY_TIMEOUT);
    function finish(code, msg) {
      if (over) return;
      over = true;
      clearTimeout(timer);
      req.removeAllListeners('data');
      res.setHeader('Connection', 'close');
      send(res, code, msg);
      req.resume();
      done(null);
    }
    if (Number(req.headers['content-length'] || 0) > limit) return finish(413, 'Too large');
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) finish(413, 'Too large');
      else parts.push(c);
    });
    req.on('end', () => {
      if (over) return;
      over = true;
      clearTimeout(timer);
      done(Buffer.concat(parts).toString('utf8'));
    });
    req.on('error', () => finish(400, 'Bad request'));
  });
}
function parseObject(text) {
  try {
    const v = JSON.parse(text);
    return v && typeof v === 'object' && !Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
}

async function login(req, res) {
  const text = await readBody(req, res, MAX_SMALL);
  if (text === null) return;
  const b = parseObject(text);
  if (!b || typeof b.id !== 'string' || typeof b.password !== 'string' || !IDS.includes(b.id) || !players[b.id])
    return sendJson(res, 400, { error: 'bad' });
  const id = b.id;
  const known = knownDevice(id, b.device);
  // whose wrong tries these are: a known device has its own count, everything else shares its address's
  const addr = known ? `device ${id} ${sha256(b.device)}` : client(req);
  // refused before any password check, and not counted
  const held = () => {
    const a = addrLockedFor(addr);
    if (a) return { locked: a };
    if (!known && dayCount(id) >= DAY_CAP) return { locked: secondsToTomorrow(), day: true };
    return null;
  };
  const first = held();
  if (first) return sendJson(res, 429, first);
  const out = await inTurn(id, async (q) => {
    const before = held();
    if (before) return { code: 429, body: before };
    const p = players[id];
    const got = await scrypt(b.password.slice(0, 64), p.salt);
    const right = crypto.timingSafeEqual(got, Buffer.from(p.hash, 'hex'));
    // checked again: a wrong try judged at the same time (another player, same address) may have locked it
    const a = addrLockedFor(addr);
    if (!right) {
      q.nextAt = Date.now() + GAP;
      dayFail(id);
      if (a) return { code: 429, body: { locked: a } };
      addrFail(addr);
      const now = addrLockedFor(addr);
      return now ? { code: 429, body: { locked: now } } : { code: 401, body: { error: 'wrong' } };
    }
    if (a) return { code: 429, body: { locked: a } };
    const token = crypto.randomBytes(32).toString('base64url');
    sessions[sha256(token)] = { id, exp: Date.now() + TOKEN_LIFE, f: passwordMark(id) };
    saveSessions();
    const device = known ? b.device : newDevice(id);
    return { code: 200, body: { token, id, label: label(id), device } };
  });
  if (!out) return sendJson(res, 429, { locked: Math.ceil(GAP / 1000) });
  sendJson(res, out.code, out.body);
}

/** Of the copies in data/saves whose names match, only the newest 7 stay. */
function keepNewest(re) {
  const dir = path.join(dataDir, 'saves');
  const old = fs
    .readdirSync(dir)
    .filter((f) => re.test(f))
    .sort();
  for (const f of old.slice(0, -7)) fs.rmSync(path.join(dir, f), { force: true });
}
/** The first save of each day; the newest 7 of these copies are kept. */
function dailyCopy(id, text) {
  const dir = path.join(dataDir, 'saves');
  const file = path.join(dir, `${id}.${today()}.json`);
  if (fs.existsSync(file)) return;
  fs.writeFileSync(file, text, { mode: 0o600 });
  keepNewest(new RegExp(`^${id}\\.\\d{4}-\\d{2}-\\d{2}\\.json$`));
}
/**
 * The save about to be replaced is kept when it matters: a game that a new game replaces (the day or the steps played
 * go down) as pN.<time>.replaced.json, and the last save of a day as pN.<day>.last.json. One file is enough when
 * both are true. The newest 7 of each kind are kept.
 */
function keepOutgoing(id, file, oldText, old, body) {
  const dir = path.join(dataDir, 'saves');
  const lower = (k) =>
    typeof old.save?.[k] === 'number' && typeof body.save?.[k] === 'number' && body.save[k] < old.save[k];
  if (lower('day') || lower('ticks')) {
    const re = new RegExp(`^${id}\\.(\\d{8}T\\d{6}Z)\\.replaced\\.json$`);
    // after the newest name, also when the clock is behind it: the newest copy must not be the first to be removed
    const times = fs.readdirSync(dir).map((f) => stampTime(re.exec(f)?.[1] ?? ''));
    const t = Math.max(Date.now(), ...times.map((at) => at + 1000));
    writeAtomic(path.join(dir, `${id}.${stamp(t)}.replaced.json`), oldText);
    keepNewest(re);
    return;
  }
  // the file was written when its save came in, so its time says which day that was
  const day = fs.statSync(file).mtime.toISOString().slice(0, 10);
  if (day === today()) return;
  writeAtomic(path.join(dir, `${id}.${day}.last.json`), oldText);
  keepNewest(new RegExp(`^${id}\\.\\d{4}-\\d{2}-\\d{2}\\.last\\.json$`));
}

async function putSave(req, res, id) {
  const text = await readBody(req, res, MAX_SAVE);
  if (text === null) return;
  const body = parseObject(text);
  if (!body) return sendJson(res, 400, { error: 'not a save' });
  if (!Number.isSafeInteger(body.n) || body.n < 0) return sendJson(res, 400, { error: 'no counter' });
  const file = path.join(dataDir, 'saves', `${id}.json`);
  // A save replaces the server's only when it was made from it (base), or it is the same device's own newer save.
  // The same device may send the same n again: its first try arrived but the answer was lost on the way (re-check 62r).
  // Anything else is a game that missed play elsewhere: refused, so a stale copy never replaces the real one.
  let old = null;
  let oldText = null;
  try {
    oldText = fs.readFileSync(file, 'utf8');
  } catch (err) {
    // Only a missing file means no save yet. A save that cannot be read just now must not be written over.
    if (err.code !== 'ENOENT') throw err;
  }
  try {
    if (oldText !== null) old = JSON.parse(oldText);
  } catch {
    // a broken save: write over it
  }
  if (old && typeof old === 'object' && typeof old.n === 'number') {
    const fromIt = body.base === old.n;
    const sameWriter =
      typeof old.writer === 'string' && typeof body.writer === 'string' && body.writer === old.writer && body.n > old.n;
    const exactRetry = body.n === old.n && body.dev === old.dev && text === oldText;
    if (exactRetry) return sendJson(res, 200, { ok: true, n: body.n });
    if (!(body.n > old.n && (fromIt || sameWriter))) return sendJson(res, 409, { n: old.n });
  }
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, text, { mode: 0o600 });
  flushFile(tmp);
  if (old && typeof old === 'object') {
    keepOutgoing(id, file, oldText, old, body);
    fs.copyFileSync(file, path.join(dataDir, 'saves', `${id}.prev.json`));
  } else if (oldText !== null) {
    // a broken save is kept under a name of its own: pN.prev.json may be the last good one
    fs.copyFileSync(file, path.join(dataDir, 'saves', `${id}.${stamp(Date.now())}.damaged.json`));
    keepNewest(new RegExp(`^${id}\\.\\d{8}T\\d{6}Z\\.damaged\\.json$`));
  }
  fs.renameSync(tmp, file);
  dailyCopy(id, text);
  sendJson(res, 200, { ok: true, n: body.n });
}

const ROUTES = { players: ['GET'], login: ['POST'], logout: ['POST'], save: ['GET', 'PUT'] };
async function api(req, res, rel) {
  const route = rel.slice('/api/'.length);
  if (!Object.hasOwn(ROUTES, route)) return sendJson(res, 404, { error: 'not found' });
  if (!ROUTES[route].includes(req.method)) return sendJson(res, 405, { error: 'method' });
  if (route === 'players') return sendJson(res, 200, { players: IDS.map((id) => ({ id, label: label(id) })) });
  if (route === 'login') return login(req, res);
  const id = who(req);
  if (!id) return sendJson(res, 401, { error: 'login' });
  if (route === 'logout') {
    const m = /^Bearer (.+)$/.exec(req.headers.authorization);
    delete sessions[sha256(m[1])];
    saveSessions();
    return sendJson(res, 200, { ok: true });
  }
  const file = path.join(dataDir, 'saves', `${id}.json`);
  if (req.method === 'GET') {
    let text;
    try {
      text = fs.readFileSync(file, 'utf8');
    } catch (err) {
      // The game takes 204 as proof that there is no save, so any other failure must be an error it can retry.
      if (err.code !== 'ENOENT') throw err;
      return send(res, 204, '');
    }
    return send(res, 200, text, 'application/json; charset=utf-8');
  }
  return putSave(req, res, id);
}

// ---------------------------------------------------------------- the home copy's second copy (package 80, D87)
// The saves live in the browser's storage, and a browser can lose it (Chrome made G's again on 21 Nov 2026). So the
// game also sends each save here, and takes it back into an empty browser. Home copy only; players mode keeps its own.
// data/home/slotN.state.json is the current save; data/home/history/ keeps older ones. slotN.json is from an older
// version: it is read only until the first new write and never changed. A request never destroys anything.
const MAX_HOME = 1024 * 1024;
const HISTORY_GAP = 10 * 60 * 1000; // at most one history file per slot in this time
const HISTORY_KEEP = 40; // per slot
/** The folder's place; it is made (private) only when something is first kept. */
function homePath() {
  const base = path.resolve(process.env.WS_DATA || path.join(here, 'data'));
  if (base === root || base.startsWith(root + path.sep)) throw new Error('WS_DATA must not be inside game/');
  return path.join(base, 'home');
}
let homeMade = false;
function homeDir() {
  const dir = homePath();
  if (!homeMade) {
    fs.mkdirSync(path.join(dir, 'history'), { recursive: true, mode: 0o700 });
    for (const d of [path.dirname(dir), dir, path.join(dir, 'history')]) fs.chmodSync(d, 0o700);
    homeMade = true;
  }
  return dir;
}
/** yyyymmddThhmmssZ (UTC): sorts the same as time */
const stamp = (t) => new Date(t).toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
function stampTime(s) {
  const m = /^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z$/.exec(s);
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]) : 0;
}
/** The history files of a slot, oldest first: [{ name, t }]. Moved-aside (deleted) ones are not listed here. */
function historyOf(n) {
  const re = new RegExp(`^slot${n}-(\\d{8}T\\d{6}Z)\\.json$`);
  const out = [];
  for (const name of fs.readdirSync(path.join(homeDir(), 'history'))) {
    const m = re.exec(name);
    if (m) out.push({ name, t: stampTime(m[1]) });
  }
  return out.sort((a, b) => (a.name < b.name ? -1 : 1));
}
// Each committed state joins the revision and the exact save text in a single atomic replacement. A null text is a
// tombstone. Before the first replacement, a legacy slot file is read without modifying it.
// A state file that does not parse is moved aside, and the newest good history file takes its place.
function homeState(n) {
  const dir = homePath();
  let stateText;
  try {
    stateText = fs.readFileSync(path.join(dir, `slot${n}.state.json`), 'utf8');
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
    // The current save was damaged and moved aside, so the older slotN.json is not the current game.
    if (homeDamaged(n)) return homeRecover(n);
    let text;
    try {
      text = fs.readFileSync(path.join(dir, `slot${n}.json`), 'utf8');
    } catch (legacyError) {
      if (legacyError.code !== 'ENOENT') throw legacyError;
      return { revision: 'empty', text: null };
    }
    return { revision: `legacy-${sha256(text)}`, text };
  }
  let state = null;
  try {
    state = JSON.parse(stateText);
  } catch {
    // damaged: moved aside below
  }
  if (
    !state ||
    typeof state.revision !== 'string' ||
    !/^[a-f0-9]{32}$/.test(state.revision) ||
    (state.text !== null && (typeof state.text !== 'string' || !looksLikeSave(state.text)))
  ) {
    homeSetAside(n);
    return homeRecover(n);
  }
  return state;
}
function homeDamaged(n) {
  try {
    return fs.readdirSync(homePath()).some((f) => f.startsWith(`slot${n}.state.damaged-`));
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
    return false;
  }
}
/** Keep a damaged state file under a name of its own. */
function homeSetAside(n) {
  const dir = homePath();
  const base = `slot${n}.state.damaged-${stamp(Date.now())}`;
  let name = `${base}.json`;
  for (let i = 2; fs.existsSync(path.join(dir, name)); i++) name = `${base}-${i}.json`;
  fs.renameSync(path.join(dir, `slot${n}.state.json`), path.join(dir, name));
  console.log(`The saved game in slot ${n} was damaged. The file is kept as ${name}.`);
}
/** The newest good history file becomes the current save. Without one the slot is empty, so the browser's copy fits. */
function homeRecover(n) {
  const text = homeNewestHistory(n);
  return text === null ? { revision: 'empty', text: null } : homeCommit(n, text);
}
/** The newest history file that holds a save; null when there is none or the slot was deleted after it. */
function homeNewestHistory(n) {
  const dir = path.join(homeDir(), 'history');
  const re = new RegExp(`^slot${n}-(\\d{8}T\\d{6}Z)-deleted(-\\d+)?\\.json$`);
  let deleted = 0;
  for (const name of fs.readdirSync(dir)) {
    const m = re.exec(name);
    if (m) deleted = Math.max(deleted, stampTime(m[1]));
  }
  for (const { name, t } of historyOf(n).reverse()) {
    if (t <= deleted) return null; // a deleted game must not come back by itself
    try {
      const text = fs.readFileSync(path.join(dir, name), 'utf8');
      if (looksLikeSave(text)) return text;
    } catch (err) {
      // A file that is only in use just now must not make an older game the current one: the game asks again.
      if (!['EIO', 'EISDIR', 'ENOENT'].includes(err.code)) throw err;
    }
  }
  return null;
}
function homeEtag(state) {
  return `"${state.revision}"`;
}
function homeCommit(n, text) {
  const state = { revision: crypto.randomBytes(16).toString('hex'), text };
  writeAtomic(path.join(homeDir(), `slot${n}.state.json`), JSON.stringify(state));
  return state;
}
/**
 * The time for the slot's next history name: now, or just after its newest name when the clock is behind that one.
 * Names of deleted games count too, so the names always tell which came first.
 */
function homeNextTime(n) {
  const re = new RegExp(`^slot${n}-(\\d{8}T\\d{6}Z)(-deleted(-\\d+)?)?\\.json$`);
  let newest = 0;
  for (const name of fs.readdirSync(path.join(homeDir(), 'history'))) {
    const m = re.exec(name);
    if (m) newest = Math.max(newest, stampTime(m[1]));
  }
  return Math.max(Date.now(), newest + 1000);
}
// History is prepared before committing the current state, so a history error cannot follow a successful commit.
function homeKeepHistory(n, text) {
  const dir = homeDir();
  const list = historyOf(n);
  const now = Date.now();
  const newest = list[list.length - 1];
  let since = newest ? now - newest.t : HISTORY_GAP;
  // The clock was set back: the file's own time keeps the gap between copies.
  if (since < 0) since = now - Math.floor(fs.statSync(path.join(dir, 'history', newest.name)).mtimeMs);
  if (since >= 0 && since < HISTORY_GAP) return;
  writeAtomic(path.join(dir, 'history', `slot${n}-${stamp(homeNextTime(n))}.json`), text);
  for (const old of historyOf(n).slice(0, -HISTORY_KEEP))
    fs.rmSync(path.join(dir, 'history', old.name), { force: true });
}
function homeSaveDeleted(n, text) {
  const dir = homeDir();
  writeAtomic(path.join(dir, 'history', `slot${n}-${stamp(homeNextTime(n))}-deleted.json`), text);
}
/** At a start: half-written files that a crash or a full disk left behind are removed. */
function homeTidy() {
  for (const sub of ['.', 'history']) {
    try {
      const dir = path.join(homePath(), sub);
      for (const f of fs.readdirSync(dir))
        if (/^slot[123][.-].*\.tmp$/.test(f)) fs.rmSync(path.join(dir, f), { force: true });
    } catch {
      // no folder yet, or a file that is in use: the game starts all the same
    }
  }
}
/** What a saved game must be: a JSON object with a number `v`. */
function looksLikeSave(text) {
  const o = parseObject(text);
  return !!o && typeof o.v === 'number';
}

async function homeApi(req, res, rel) {
  const m = /^\/api\/home\/save\/([123])$/.exec(rel);
  if (!m) return false;
  const n = Number(m[1]);
  if (req.method === 'GET') {
    const state = homeState(n);
    res.setHeader('ETag', homeEtag(state));
    if (state.text === null) sendJson(res, 404, { error: 'none' });
    else send(res, 200, state.text, 'application/json; charset=utf-8');
  } else if (req.method === 'PUT' || req.method === 'DELETE') {
    if (!req.headers['if-match']) {
      sendJson(res, 428, { error: 'revision required' });
      return true;
    }
    let text = null;
    if (req.method === 'PUT') {
      text = await readBody(req, res, MAX_HOME);
      if (text === null) return true;
      if (!looksLikeSave(text)) {
        sendJson(res, 400, { error: 'not a save' });
        return true;
      }
    }
    // The body has been read before comparing; there is no asynchronous work between comparison and commit.
    const state = homeState(n);
    if (req.headers['if-match'] !== homeEtag(state)) {
      sendJson(res, 412, { error: 'revision conflict' });
      return true;
    }
    if (req.method === 'DELETE' && state.text === null) {
      res.setHeader('ETag', homeEtag(state));
      sendJson(res, 404, { error: 'none' });
      return true;
    }
    if (text === null) homeSaveDeleted(n, state.text);
    else homeKeepHistory(n, text);
    const next = homeCommit(n, text);
    res.setHeader('ETag', homeEtag(next));
    sendJson(res, 200, { ok: true });
  } else sendJson(res, 405, { error: 'method' });
  return true;
}

// ---------------------------------------------------------------- the server
const server = http.createServer((req, res) => {
  let rel;
  try {
    rel = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  } catch {
    return send(res, 400, 'Bad request');
  }
  // the home copy keeps one address, so one browser storage: localhost is sent on to 127.0.0.1 (the browser keeps the
  // two apart, and each looked like it had lost the other's game)
  if (!PLAYERS) {
    const m = /^localhost(?::(\d+))?$/i.exec(req.headers.host || '');
    if (m) {
      res.writeHead(302, { Location: `http://127.0.0.1:${m[1] || PORT}${req.url}`, 'Cache-Control': 'no-store' });
      return res.end();
    }
    // Any other name is a web page whose own name was pointed at this computer: it must not read or change the saves.
    // (On port 80 a browser leaves the port out.)
    const host = req.headers.host;
    if (host !== `127.0.0.1:${PORT}` && !(PORT === 80 && host === '127.0.0.1')) return send(res, 403, 'Forbidden');
    if (rel.startsWith('/api/home/')) {
      homeApi(req, res, rel)
        .then((done) => done || send(res, 404, 'Not found'))
        .catch((err) => {
          console.error(err.message);
          if (!res.headersSent) send(res, 500, 'Server error');
        });
      return;
    }
  }
  // the home copy: the game asks once whether this is players mode; an empty list says no (and no 404 in the console)
  if (!PLAYERS && rel === '/api/players') return sendJson(res, 200, { players: [] });
  if (PLAYERS && rel.startsWith('/api/')) {
    api(req, res, rel).catch((err) => {
      console.error(err.message);
      if (!res.headersSent) send(res, 500, 'Server error');
    });
    return;
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Method not allowed');
  serveStatic(req, res, rel);
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.log('Close the other Play Ellie window and try again');
    process.exit(1);
  }
  console.error(err.message);
  process.exit(1);
});

for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, () => process.exit(0));

// ---------------------------------------------------------------- the shared place (package 66)
// A WebSocket at api/room, players mode only: the room (tools/release/room.js) uses who() for the token, as api/save
// does. Without --players there is no upgrade handler, so api/room is only a missing file.
function startRoom() {
  const room = require('./room.js');
  room.init({ who, label, dataDir });
  server.on('upgrade', (req, socket, head) => {
    // Node takes its own listener off before this event. Without one, a connection reset here would stop the server.
    socket.on('error', () => socket.destroy());
    let rel = '';
    try {
      rel = new URL(req.url, 'http://x').pathname;
    } catch {
      // a broken address: refused below
    }
    if (rel !== '/api/room') {
      socket.end('HTTP/1.1 404 Not Found\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
      return;
    }
    room.upgrade(req, socket, head, client(req));
  });
}

(PLAYERS ? setupData().then(startRoom) : Promise.resolve())
  .then(() => {
    server.listen(PORT, HOST, () => {
      if (!PLAYERS) homeTidy();
      console.log(`Play Ellie is running at http://${HOST}:${PORT}/${PLAYERS ? ' (players mode)' : ''}`);
    });
  })
  .catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
