// Play Ellie: tiny file server. No dependencies. Runs under plain Node or as a Node single-executable application.
// With no flag: serves ./game next to this program on 127.0.0.1:4173 only, no login (the home copy; WS_PORT may move it).
// With --players (or WS_PLAYERS=1): also a player list, passwords and one save per player (D67), for a reverse proxy
// in front. Settings: WS_PORT (4174), WS_HOST (127.0.0.1), WS_DATA (data/ beside the program), WS_TRUST_PROXY=1 (needed
// behind a proxy: without it every child has the proxy's address and shares one lock).
// With --restore, --clear-tries or --new-password: one job for the owner of a players server, then it ends (see the end
// of this file, and README_FOR_DAD.md). Needs Node 20 or later.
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

function send(res, code, body, type, headers = {}) {
  res.writeHead(code, {
    'Content-Type': type || 'text/plain; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...headers,
  });
  res.end(body);
}
const sendJson = (res, code, obj) => send(res, code, JSON.stringify(obj), 'application/json; charset=utf-8');

// The names that carry a hash of the content: the build's scripts, styles and fonts, and pictures named by their
// SHA-256. Other pictures can have an ordinary word of eight letters at the end, so they are not in this pattern.
const HASHED = /^(?:play[\\/])?assets[\\/](?:[\w.-]+-[\w-]{8}\.(?:js|css|woff2)|immutable[\\/][a-f0-9]{64}\.\w+)$/;
/**
 * A browser may keep a game file and asks here whether it is still the same. The page itself and the personal words
 * are never kept: they are small, the words can be edited, and they are for one player only.
 */
function keeping(file, stat) {
  const name = path.basename(file).toLowerCase();
  if (name === 'personal.json' || name.endsWith('.html')) return {};
  return {
    ETag: `W/"${stat.size.toString(16)}-${Math.floor(stat.mtimeMs).toString(16)}"`,
    'Cache-Control': HASHED.test(path.relative(root, file)) ? 'public, max-age=31536000, immutable' : 'no-cache',
  };
}

function serveStatic(req, res, rel) {
  if (rel.includes('\0') || rel.split(/[\\/]/).includes('..')) return send(res, 403, 'Forbidden');
  let file = path.join(root, rel);
  let stat;
  try {
    if (fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    file = fs.realpathSync.native(file);
    stat = fs.statSync(file);
  } catch {
    return send(res, 404, 'Not found');
  }
  if (file !== root && !file.startsWith(root + path.sep)) return send(res, 403, 'Forbidden');
  // players mode: the personal words (names, Dad's letters) go to the hero's own entry and to the open guest, who is
  // the public; the class players have neutral notes. Checked on the file found, so another spelling of the path (a
  // double slash, other capitals) cannot get round it.
  if (
    PLAYERS &&
    path.dirname(file) === root &&
    path.basename(file).toLowerCase() === 'personal.json' &&
    !['hero', GUEST].includes(who(req))
  )
    return send(res, 401, 'Log in first');
  const headers = keeping(file, stat);
  const known = String(req.headers['if-none-match'] || '').split(',');
  if (headers.ETag && known.some((tag) => tag.trim() === headers.ETag)) {
    res.writeHead(304, headers);
    return res.end();
  }
  fs.readFile(file, (err, data) => {
    if (err) return send(res, 404, 'Not found');
    send(
      res,
      200,
      req.method === 'HEAD' ? '' : data,
      TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream',
      headers,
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

// The open guest: one player without a password, there only when players.json has { "guest": { "open": true } }. Anyone
// who finds the page can be this player, so the login ends and every guest save goes once a day, and the room lets this
// player use the ready phrases only (room.js). No other player's files are ever touched by the daily clearing.
const GUEST = 'guest';
const isOpen = (id) => id === GUEST;
const DAY = 24 * 3600 * 1000;
const CLEAR_AT = 4 * 3600 * 1000; // 04:00 UTC: nobody plays then
const OPEN_PER_HOUR = 30; // logins as the guest from one address: a class behind one address still fits
const MAX_OPEN_SESSIONS = 200;
const guestDay = (t) => Math.floor((t - CLEAR_AT) / DAY);
const nextClearing = () => (guestDay(Date.now()) + 1) * DAY + CLEAR_AT;
/** Remove the guest's saves and copies, except those written since today's clearing (a date in the future is wrong). */
function clearGuest() {
  const dir = path.join(dataDir, 'saves');
  try {
    for (const f of fs.readdirSync(dir)) {
      if (!f.startsWith(`${GUEST}.`)) continue;
      const file = path.join(dir, f);
      const st = fs.lstatSync(file);
      if (st.isFile() && guestDay(st.mtimeMs) !== guestDay(Date.now())) fs.rmSync(file, { force: true });
    }
  } catch (err) {
    console.error(`guest saves: ${err.message}`);
  }
}
// What everyone can read, before any sign-in and in the meadow. The owner can give the main player another name for this
// ("label" beside the salt and hash in players.json); without it, it is the name in personal.json.
const label = (id) =>
  id === 'hero'
    ? publicLabel() || heroName() || 'First player'
    : id === 'presenter'
      ? 'Presenter'
      : isOpen(id)
        ? 'Guest'
        : `Player ${id.slice(1)}`;
function publicLabel() {
  const n = players.hero?.label;
  return typeof n === 'string' ? n.trim().slice(0, 40) : '';
}

/** The main player's name from personal.json, or '' when there is none. */
function heroName() {
  try {
    const p = JSON.parse(fs.readFileSync(path.join(root, 'personal.json'), 'utf8'));
    const n = p?.names?.ellie;
    if (typeof n === 'string' && n.trim()) return n.trim().slice(0, 40);
  } catch {
    // no file or a broken one: a plain word
  }
  return '';
}

/** A password that a child can read and type. */
function newPassword() {
  let pw = '';
  for (let i = 0; i < 4; i++) pw += ALPHABET[crypto.randomInt(ALPHABET.length)];
  return pw;
}
/** What players.json keeps of a password. */
async function saltAndHash(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  return { salt, hash: (await scrypt(password, salt)).toString('hex') };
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
    for (const id of IDS.slice(1)) plain[id] = newPassword();
    const out = {};
    for (const id of IDS) out[id] = await saltAndHash(plain[id]);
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
  if (Object.hasOwn(players, GUEST) && players[GUEST]?.open === true) IDS = [...IDS, GUEST];
  // also when the guest is closed: its last saves go too
  clearGuest();
  setInterval(clearGuest, 600000).unref();
  try {
    sessions = JSON.parse(fs.readFileSync(path.join(dataDir, 'sessions.json'), 'utf8'));
  } catch {
    sessions = {};
  }
  readTries();
  devices = readJson('devices.json', {}) || {};
  markOldLogins();
  if (heroName() && !publicLabel())
    console.log(
      "Everyone who opens the player list can read the main player's name from game/personal.json. To show another " +
        'name there, add "label" to "hero" in data/players.json and start again (see README_FOR_DAD.md).',
    );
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
  const changed = {};
  if (oldSessions.length) changed['sessions.json'] = () => sessions;
  if (oldDevices) changed['devices.json'] = () => devices;
  if (oldSessions.length || oldDevices) writeMarks(changed);
}
/**
 * The marks are in memory, so everyone can play on without the files. But a password changed while the files have no
 * marks would not end the old logins, so this tries again until they are written.
 */
function writeMarks(changed, again = false) {
  try {
    for (const [name, now] of Object.entries(changed)) writeAtomic(path.join(dataDir, name), JSON.stringify(now()));
    if (again) console.log('sign-in files: written now. A password can be changed again.');
  } catch (err) {
    if (!again)
      console.error(`sign-in files: ${err.message}. Change no password until this window says they are written.`);
    setTimeout(() => writeMarks(changed, true), 60000).unref();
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
// 3. One player and day (UTC): after 10 wrong tries from one address, that address waits until tomorrow, so one home
//    cannot shut a player out everywhere else. After 100 from anywhere, every new login of that player waits until
//    tomorrow: 100 a day is little against the 920,000 passwords. The main player's password is chosen by the owner and
//    can be easier to guess, so there it is 30. Counted in data/tries.json; --clear-tries clears it.
// 4. Known devices: a login with a device key from an earlier login of that player is not held by the daily cap, and
//    has its own count as in 2 in place of the address's, so children behind one address cannot lock each other out.
const GAP = 2000;
const QUEUE = 4; // the one being judged and 3 waiting
const DAY_CAP = 10; // per player and address
const dayTotal = (id) => (id === 'hero' ? 30 : 100); // per player
const MAX_DEVICES = 8;
// A wrong try is forgotten after this time. It is not shorter than the longest lock, so spreading the tries out to stay
// under 5 never gives more guesses than running into the locks does.
const STRAY = 15 * 60000;
const CALM = 3600000;
const addrs = new Map(); // client address, or a known device -> { fails: [times], locks, until, last }
const queues = new Map(); // player id -> { size, chain, nextAt }
// the day (UTC, yyyy-mm-dd), the wrong tries per player that day, and the same per player and address
let daily = { day: '', counts: {}, from: {} };
let triesSeen = ''; // which tries.json `daily` agrees with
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

/** Read tries.json when it is not the one written here: the owner may have cleared a count or removed the file. */
function readTries() {
  const file = path.join(dataDir, 'tries.json');
  let mark = '';
  let kept = null;
  try {
    const s = fs.statSync(file);
    mark = `${s.ino} ${s.size} ${s.mtimeMs}`;
    if (mark === triesSeen) return;
    kept = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (err) {
    // A file that cannot be read just now, or is half edited while the server runs, does not clear the counts.
    if (err.code !== 'ENOENT' && (err.code || triesSeen)) return;
    if (mark === triesSeen) return;
  }
  triesSeen = mark;
  const table = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : null);
  // The version before counted per player only, so its file has no `from`.
  daily =
    table(kept) && typeof kept.day === 'string' && table(kept.counts)
      ? { day: kept.day, counts: kept.counts, from: table(kept.from) || {} }
      : { day: '', counts: {}, from: {} };
}
/** The address as tries.json keeps it: only a hash of the day and the address, because it is a child's address. */
function triesFrom(id, addr) {
  return `${id} ${sha256(`${daily.day} ${network(addr)}`).slice(0, 16)}`;
}
/** One home can have 256 IPv6 networks (all that begins with the same 56 bits) and use any address in them: one count. */
function network(addr) {
  if (!addr.includes(':') || addr.includes('.')) return addr;
  const [left, right] = addr.split('::').map((part) => part.split(':').filter(Boolean));
  const gap = right ? Array(Math.max(0, 8 - left.length - right.length)).fill('0') : [];
  const [a, b, c, d = '0'] = [...left, ...gap, ...(right || [])];
  return [a, b, c, d.padStart(4, '0').slice(0, 2)].join(':');
}
function dayCount(id, addr) {
  readTries();
  if (daily.day !== today()) daily = { day: today(), counts: {}, from: {} };
  return (addr === undefined ? daily.counts[id] : daily.from[triesFrom(id, addr)]) || 0;
}
function dayFail(id, addr) {
  // counted first: this can begin a new day, with new tables
  const total = dayCount(id) + 1;
  const fromHere = dayCount(id, addr) + 1;
  daily.counts[id] = total;
  daily.from[triesFrom(id, addr)] = fromHere;
  writeTries();
}
function writeTries() {
  const file = path.join(dataDir, 'tries.json');
  writeAtomic(file, JSON.stringify(daily));
  const s = fs.statSync(file);
  triesSeen = `${s.ino} ${s.size} ${s.mtimeMs}`;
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

let guestSaved = 0; // when the guest's last save was taken
const openLogins = new Map(); // address -> times of its logins as the guest in the last hour
/** The guest's login: no password. It ends at the next daily clearing, so no login is left with a save that is gone. */
function openLogin(req, res, id) {
  const now = Date.now();
  if (openLogins.size > 5000)
    for (const [a, times] of openLogins) if (!times.some((t) => now - t < 3600000)) openLogins.delete(a);
  const from = network(client(req)); // one home can have any number of IPv6 addresses
  const times = (openLogins.get(from) || []).filter((t) => now - t < 3600000);
  if (times.length >= OPEN_PER_HOUR)
    return sendJson(res, 429, { locked: Math.ceil((times[0] + 3600000 - now) / 1000) });
  openLogins.set(from, [...times, now]);
  clearGuest();
  const mine = Object.keys(sessions).filter((k) => sessions[k].id === id);
  for (const k of mine.slice(0, Math.max(0, mine.length + 1 - MAX_OPEN_SESSIONS))) delete sessions[k];
  const token = crypto.randomBytes(32).toString('base64url');
  sessions[sha256(token)] = { id, exp: nextClearing(), f: passwordMark(id) };
  saveSessions();
  sendJson(res, 200, { token, id, label: label(id) });
}

async function login(req, res) {
  const text = await readBody(req, res, MAX_SMALL);
  if (text === null) return;
  const b = parseObject(text);
  if (!b || typeof b.id !== 'string' || typeof b.password !== 'string' || !IDS.includes(b.id) || !players[b.id])
    return sendJson(res, 400, { error: 'bad' });
  const id = b.id;
  if (isOpen(id)) return openLogin(req, res, id);
  const known = knownDevice(id, b.device);
  // whose wrong tries these are: a known device has its own count, everything else shares its address's
  const addr = known ? `device ${id} ${sha256(b.device)}` : client(req);
  // refused before any password check, and not counted
  const held = () => {
    const a = addrLockedFor(addr);
    if (a) return { locked: a };
    if (!known && (dayCount(id) >= dayTotal(id) || dayCount(id, client(req)) >= DAY_CAP))
      return { locked: secondsToTomorrow(), day: true };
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
      dayFail(id, client(req));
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
    // signed in: the main player's own name, whatever the list shows
    return { code: 200, body: { token, id, label: (id === 'hero' && heroName()) || label(id), device } };
  });
  if (!out) return sendJson(res, 429, { locked: Math.ceil(GAP / 1000) });
  sendJson(res, out.code, out.body);
}

/**
 * Of the copies in data/saves whose names match, only the newest 7 stay. The ones for which `first` is true go before
 * the others, however new their names look.
 */
function keepNewest(re, first = () => false) {
  const dir = path.join(dataDir, 'saves');
  const all = fs
    .readdirSync(dir)
    .filter((f) => re.test(f))
    .sort();
  const old = [...all.filter((f) => first(f)), ...all.filter((f) => !first(f))];
  for (const f of old.slice(0, -7)) fs.rmSync(path.join(dir, f), { force: true });
}
/** A daily copy (pN.<day>...) from a time when the clock was ahead: 7 of them would push out each correct one. */
const fromAhead = (f) => f.split('.')[1] > today();
/** The first save of each day; the newest 7 of these copies are kept. */
function dailyCopy(id, text) {
  const dir = path.join(dataDir, 'saves');
  const file = path.join(dir, `${id}.${today()}.json`);
  if (fs.existsSync(file)) return;
  fs.writeFileSync(file, text, { mode: 0o600 });
  keepNewest(new RegExp(`^${id}\\.\\d{4}-\\d{2}-\\d{2}\\.json$`), fromAhead);
}
/** A game whose day or steps played go down is another game, not the next save of the same one. */
const goesBack = (old, next) =>
  ['day', 'ticks'].some((k) => typeof old?.[k] === 'number' && typeof next?.[k] === 'number' && next[k] < old[k]);
const replacedCopies = (id) => new RegExp(`^${id}\\.(\\d{8}T\\d{6}Z)\\.replaced\\.json$`);
/** Keep a game that another one replaces. */
function keepReplaced(id, text) {
  const dir = path.join(dataDir, 'saves');
  const re = replacedCopies(id);
  // after the newest name, also when the clock is behind it: the newest copy must not be the first to be removed
  const times = fs.readdirSync(dir).map((f) => stampTime(re.exec(f)?.[1] ?? ''));
  const name = `${id}.${stamp(Math.max(Date.now(), ...times.map((at) => at + 1000)))}.replaced.json`;
  writeAtomic(path.join(dir, name), text);
  return name;
}
/**
 * The save about to be replaced is kept when it matters: a game that a new game replaces (the day or the steps played
 * go down) as pN.<time>.replaced.json, and the last save of a day as pN.<day>.last.json. One file is enough when
 * both are true. The newest 7 of each kind are kept.
 */
function keepOutgoing(id, file, oldText, old, body) {
  const dir = path.join(dataDir, 'saves');
  if (goesBack(old.save, body.save)) {
    keepReplaced(id, oldText);
    keepNewest(replacedCopies(id));
    return;
  }
  // the file was written when its save came in, so its time says which day that was
  const day = fs.statSync(file).mtime.toISOString().slice(0, 10);
  if (day === today()) return;
  writeAtomic(path.join(dir, `${id}.${day}.last.json`), oldText);
  keepNewest(new RegExp(`^${id}\\.\\d{4}-\\d{2}-\\d{2}\\.last\\.json$`), fromAhead);
}
/**
 * True while --restore puts another game in this player's place. The mark of one that was stopped half way counts for a
 * minute only.
 */
function restoring(id) {
  try {
    return Math.abs(Date.now() - fs.statSync(restoreMark(id)).mtimeMs) < 60000;
  } catch {
    return false;
  }
}
const restoreMark = (id) => path.join(dataDir, 'saves', `${id}.restoring`);

async function putSave(req, res, id) {
  const text = await readBody(req, res, MAX_SAVE);
  if (text === null) return;
  const body = parseObject(text);
  if (!body) return sendJson(res, 400, { error: 'not a save' });
  if (!Number.isSafeInteger(body.n) || body.n < 0) return sendJson(res, 400, { error: 'no counter' });
  if (isOpen(id)) {
    // The login may have ended while the body was on its way, and then the save is from before the clearing.
    if (who(req) !== id) return sendJson(res, 401, { error: 'login' });
    if (!body.save || typeof body.save !== 'object' || !Number.isInteger(body.save.v) || body.n > 1e9)
      return sendJson(res, 400, { error: 'not a save' });
    // Writing is slow for everyone, and the game itself waits five seconds between two saves.
    if (Date.now() - guestSaved < 1000) return sendJson(res, 429, { locked: 1 });
    guestSaved = Date.now();
  }
  if (restoring(id)) throw new Error(`${id}: an earlier game is being put back, the browser sends its save again`);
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
  try {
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
    // looked at again at the last moment: --restore waits longer than the lines above take
    if (restoring(id)) throw new Error(`${id}: an earlier game is being put back, the browser sends its save again`);
    fs.renameSync(tmp, file);
  } catch (err) {
    try {
      fs.rmSync(tmp, { force: true });
    } catch {
      // the first error is the one to report
    }
    throw err;
  }
  dailyCopy(id, text);
  sendJson(res, 200, { ok: true, n: body.n });
}

const ROUTES = { players: ['GET'], login: ['POST'], logout: ['POST'], save: ['GET', 'PUT', 'DELETE'] };
async function api(req, res, rel) {
  const route = rel.slice('/api/'.length);
  if (!Object.hasOwn(ROUTES, route)) return sendJson(res, 404, { error: 'not found' });
  if (!ROUTES[route].includes(req.method)) return sendJson(res, 405, { error: 'method' });
  if (route === 'players')
    return sendJson(res, 200, {
      players: IDS.map((id) => (isOpen(id) ? { id, label: label(id), open: true } : { id, label: label(id) })),
    });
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
  if (req.method === 'DELETE') {
    // Anyone can have sent the guest's save. A browser that cannot open it clears the way for a new game.
    if (!isOpen(id)) return sendJson(res, 405, { error: 'method' });
    fs.rmSync(file, { force: true });
    return send(res, 204, '');
  }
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
const HISTORY_DAYS = 14; // and beyond those the last one of each day, for this many days
const REPLACED_KEEP = 7; // per slot: the last state of games that another game replaced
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
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    for (const d of [path.dirname(dir), dir]) fs.chmodSync(d, 0o700);
    homeMade = true;
  }
  return dir;
}
/** Made on its own, so that a history folder that cannot be made does not stop a save. */
function historyDir() {
  const dir = path.join(homeDir(), 'history');
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  fs.chmodSync(dir, 0o700);
  return dir;
}
/** yyyymmddThhmmssZ (UTC): sorts the same as time */
const stamp = (t) => new Date(t).toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
function stampTime(s) {
  const m = /^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z$/.exec(s);
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]) : 0;
}
/** The history files of a slot, oldest first: [{ name, t }]. Those of deleted and replaced games are not listed here. */
function historyOf(n) {
  const re = new RegExp(`^slot${n}-(\\d{8}T\\d{6}Z)\\.json$`);
  const out = [];
  for (const name of fs.readdirSync(historyDir())) {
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
  const dir = historyDir();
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
      console.error(
        `${name} cannot be read (${err.code}). It stays in the history folder, and an older copy is tried.`,
      );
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
 * Names of deleted and replaced games count too, so the names always tell which came first.
 */
function homeNextTime(n) {
  const re = new RegExp(`^slot${n}-(\\d{8}T\\d{6}Z)(-(deleted|replaced)(-\\d+)?)?\\.json$`);
  let newest = 0;
  for (const name of fs.readdirSync(historyDir())) {
    const m = re.exec(name);
    if (m) newest = Math.max(newest, stampTime(m[1]));
  }
  return Math.max(Date.now(), newest + 1000);
}
/** Is it ten minutes since the slot's newest history file? */
function historyDue(n) {
  const newest = historyOf(n).pop();
  if (!newest) return true;
  const now = Date.now();
  let since = now - newest.t;
  // The clock was set back: the file's own time keeps the gap between copies.
  if (since < 0) since = now - Math.floor(fs.statSync(path.join(historyDir(), newest.name)).mtimeMs);
  return since < 0 || since >= HISTORY_GAP;
}
/**
 * After a save is in place: the dated copies of it, and of the game before it when that was another game. The save comes
 * first, because a copy that fails must never stop it, and none is made on a nearly full disk, where it would take the
 * room of the next save.
 */
function homeKeepHistory(n, before, text) {
  const dir = historyDir();
  const disk = fs.statfsSync(dir);
  if (disk.bavail * disk.bsize < 3 * Buffer.byteLength(text)) throw new Error('the disk is nearly full');
  const keep = (copy, kind = '') => writeAtomic(path.join(dir, `slot${n}-${stamp(homeNextTime(n))}${kind}.json`), copy);
  const replaced = before !== null && goesBack(parseObject(before), parseObject(text));
  if (replaced) {
    // under a name of its own: among the dated copies the new game's would push it out in one long day
    keep(before, '-replaced');
    const re = new RegExp(`^slot${n}-\\d{8}T\\d{6}Z-replaced\\.json$`);
    const ends = fs.readdirSync(dir).filter((f) => re.test(f));
    for (const old of ends.sort().slice(0, -REPLACED_KEEP)) fs.rmSync(path.join(dir, old), { force: true });
  }
  // The first save of a new game is kept at once, or the newest history file would still be the old game.
  if (!replaced && before !== null && !historyDue(n)) return;
  keep(text);
  const days = new Set();
  for (const [i, old] of historyOf(n).reverse().entries()) {
    let day = old.name.slice(6, 14);
    // named while the clock was ahead (or after such a name): the file's own time says which day it was
    if (day > stamp(Date.now()).slice(0, 8)) day = stamp(fs.statSync(path.join(dir, old.name)).mtimeMs).slice(0, 8);
    const lastOfDay = !days.has(day);
    days.add(day);
    if (i < HISTORY_KEEP || (lastOfDay && days.size <= HISTORY_DAYS)) continue;
    fs.rmSync(path.join(dir, old.name), { force: true });
  }
}
/** Before a deletion: without this copy nothing is deleted. */
function homeSaveDeleted(n, text) {
  writeAtomic(path.join(historyDir(), `slot${n}-${stamp(homeNextTime(n))}-deleted.json`), text);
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
    const next = homeCommit(n, text);
    if (text !== null) {
      try {
        homeKeepHistory(n, state.text, text);
      } catch (err) {
        console.error(`The game in slot ${n} is saved, but its dated copy is not: ${err.message}`);
      }
    }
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
  room.init({ who, label, dataDir, isOpen });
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
      // the other end may never close its half
      setTimeout(() => socket.destroy(), 1000).unref();
      return;
    }
    room.upgrade(req, socket, head, client(req));
  });
}

// ---------------------------------------------------------------- the owner's commands
// Each does one thing in the data folder of the players server and ends. The server may be running meanwhile.
const COMMANDS = { '--restore': restoreSave, '--clear-tries': clearTries, '--new-password': printPassword };
const command = process.argv.findIndex((arg) => Object.hasOwn(COMMANDS, arg));

async function runCommand() {
  dataDir = path.resolve(process.env.WS_DATA || path.join(here, 'data'));
  const [id, name] = process.argv.slice(command + 1);
  if (process.argv[command] !== '--new-password') {
    const ids = [...DEFAULT_IDS, 'presenter'];
    if (!ids.includes(id)) throw new Error(`Say which player after ${process.argv[command]}: ${ids.join(', ')}`);
    if (!fs.existsSync(path.join(dataDir, 'saves')))
      throw new Error(`There are no players in ${dataDir}. Set WS_DATA to the folder that the server uses.`);
    // Run as root, a command goes on as the server's own user. The server can then read what it leaves, and nothing in
    // the data folder (a link, say) can lead root's hand to a file elsewhere.
    const { uid, gid } = fs.statSync(dataDir);
    if (process.getuid?.() === 0 && uid !== 0) {
      process.setgroups([gid]);
      process.setgid(gid);
      process.setuid(uid);
    }
  }
  await COMMANDS[process.argv[command]](id, name);
}

/** --new-password: a password with the salt and hash that players.json needs. It changes no file. */
async function printPassword() {
  const password = newPassword();
  const { salt, hash } = await saltAndHash(password);
  console.log(`Password: ${password}\n"salt": "${salt}",\n"hash": "${hash}"`);
}

/** --clear-tries p3: that player's wrong passwords of today are forgotten. The server sees the changed file. */
function clearTries(id) {
  const count = dayCount(id);
  delete daily.counts[id];
  for (const k of Object.keys(daily.from)) if (k.startsWith(`${id} `)) delete daily.from[k];
  writeTries();
  console.log(`${id}: ${count} wrong tries of today are cleared.`);
}

/**
 * --restore p1 <file>: an earlier copy from data/saves becomes the current save. Copying the file by hand is not enough:
 * the child's device sees that its own game was made from that copy and sends its own again. So the copy gets a revision
 * and a writer that no device knows, and a counter above all that were used. A device then takes it as another, newer
 * game (syncPlayer in src/game/save.ts) and keeps play that the server never had aside in its browser.
 */
async function restoreSave(id, name) {
  const dir = path.join(dataDir, 'saves');
  const file = path.join(dir, `${id}.json`);
  const read = (f) => parseObject(fs.readFileSync(path.join(dir, f), 'utf8'));
  const readable = (f) => {
    try {
      return read(f);
    } catch {
      return null;
    }
  };
  const isGame = (o) => !!o?.save && typeof o.save === 'object' && typeof o.save.v === 'number';
  const copies = fs.readdirSync(dir).filter((f) => f.startsWith(`${id}.`) && f.endsWith('.json') && f !== `${id}.json`);
  if (!name) {
    console.log(`The earlier copies of ${id}. Give one of these names after ${id} to put it back:`);
    for (const f of copies.sort()) {
      const o = readable(f);
      console.log(`  ${f}  ${isGame(o) ? `day ${o.save.day}` : 'cannot be read'}`);
    }
    return;
  }
  if (!copies.includes(name)) throw new Error(`There is no copy ${name} of ${id} in ${dir}. Nothing was changed.`);
  const chosen = read(name);
  if (!isGame(chosen)) throw new Error(`${name} does not hold a game that can be read. Nothing was changed.`);
  if (restoring(id)) throw new Error(`A game of ${id} is being put back already. Try again in a minute.`);
  // The server takes no save of this player while this mark is there; the wait lets one that has begun come to its end.
  fs.rmSync(restoreMark(id), { force: true });
  fs.writeFileSync(restoreMark(id), '', { mode: 0o600 });
  try {
    await sleep(3000);
    let text = null;
    try {
      text = fs.readFileSync(file, 'utf8');
    } catch (err) {
      if (err.code !== 'ENOENT') throw err;
    }
    const counts = [text === null ? null : parseObject(text), ...copies.map(readable)].map((o) => o?.n);
    const n = Math.max(0, ...counts.filter((c) => Number.isSafeInteger(c))) + 1000;
    if (!Number.isSafeInteger(n))
      throw new Error('The counter of this save cannot go up any more. Nothing was changed.');
    const revision = crypto.randomBytes(16).toString('hex');
    const writer = `restore-${revision}`;
    const line = { id: revision, parent: '', anchor: revision, home: '', emptyBase: '', writer, sequence: 0 };
    const next = JSON.stringify({ n, dev: 'restore', writer, base: 0, save: { ...chosen.save, __wsSave: line } });
    let kept = '';
    if (text !== null && parseObject(text)) kept = keepReplaced(id, text);
    else if (text !== null) {
      kept = `${id}.${stamp(Date.now())}.damaged.json`;
      writeAtomic(path.join(dir, kept), text);
    }
    writeAtomic(file, next);
    console.log(`${id}: the game from ${name} (day ${chosen.save.day}) is the current one now.`);
    if (kept) console.log(`The game it replaced is kept as ${kept}.`);
  } finally {
    fs.rmSync(restoreMark(id), { force: true });
  }
}

function start() {
  return (PLAYERS ? setupData().then(startRoom) : Promise.resolve()).then(() => {
    server.listen(PORT, HOST, () => {
      if (!PLAYERS) homeTidy();
      console.log(`Play Ellie is running at http://${HOST}:${PORT}/${PLAYERS ? ' (players mode)' : ''}`);
    });
  });
}

(command < 0 ? start() : runCommand()).catch((err) => {
  console.error(err.message);
  process.exit(1);
});
