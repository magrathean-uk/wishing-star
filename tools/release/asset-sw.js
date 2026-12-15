/* Generated only for the hosted /game/ build. The manifest contains exact paths, sizes and SHA-256 digests. */
const MANIFEST = __ASSET_MANIFEST__;
const CACHE = 'wishing-star-immutable-v1';
const MAX_ENTRIES = 32;
const MAX_ITEM_BYTES = 8 * 1024 * 1024;
let writes = Promise.resolve();

function eligible(request) {
  const scope = new URL(self.registration.scope);
  const url = new URL(request.url);
  if (
    scope.pathname !== '/game/' ||
    url.origin !== scope.origin ||
    !url.pathname.startsWith(scope.pathname) ||
    url.search ||
    url.hash ||
    request.method !== 'GET' ||
    request.mode === 'navigate' ||
    request.credentials === 'include' ||
    request.headers.has('authorization') ||
    request.headers.has('range')
  )
    return null;
  const name = url.pathname.slice(scope.pathname.length);
  return Object.hasOwn(MANIFEST, name) ? MANIFEST[name] : null;
}

async function matches(response, asset) {
  if (!response.ok || response.type === 'opaque' || asset.bytes > MAX_ITEM_BYTES) return false;
  const declared = Number(response.headers.get('content-length'));
  if (declared > asset.bytes) return false;
  const reader = response.clone().body?.getReader();
  if (!reader) return false;
  const content = new Uint8Array(asset.bytes);
  let length = 0;
  for (;;) {
    const chunk = await reader.read();
    if (chunk.done) break;
    if (length + chunk.value.byteLength > content.byteLength) {
      void reader.cancel();
      return false;
    }
    content.set(chunk.value, length);
    length += chunk.value.byteLength;
  }
  if (length !== asset.bytes) return false;
  const digest = await crypto.subtle.digest('SHA-256', content);
  const hash = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
  return hash === asset.sha256;
}

async function save(request, response, asset) {
  if (!(await matches(response, asset))) return;
  const cache = await caches.open(CACHE);
  await cache.put(request, response);
  const keys = await cache.keys();
  for (const key of keys.slice(0, Math.max(0, keys.length - MAX_ENTRIES))) await cache.delete(key);
}

self.addEventListener('fetch', (event) => {
  const asset = eligible(event.request);
  if (!asset) return;
  const result = (async () => {
    try {
      const cache = await caches.open(CACHE);
      const cached = await cache.match(event.request);
      if (cached && (await matches(cached, asset))) return { response: cached, stored: Promise.resolve() };
      if (cached) await cache.delete(event.request);
    } catch {
      // Cache storage can be disabled or full; the network remains the source of truth.
    }
    const response = await fetch(event.request);
    const copy = response.clone();
    writes = writes
      .catch(() => {})
      .then(() => save(event.request, copy, asset))
      .catch(() => {});
    return { response, stored: writes };
  })();
  event.respondWith(result.then((item) => item.response));
  event.waitUntil(result.then((item) => item.stored));
});
