#!/bin/zsh
# Serve only the standalone public preview. Never serve the source directory,
# a household build, a player endpoint, or any saved games.
set -eu
cd "${0:A:h}"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node >/dev/null; then
  echo 'Wishing Star needs Node.js on this Mac. No installation is needed on the iPad.'
  exit 1
fi
exec node --input-type=module - "$@" <<'NODE'
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import { randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { gzipSync } from 'node:zlib';

const local = process.argv.includes('--loopback');
const check = process.argv.includes('--check');
const lan = /^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/;
const nic = Object.entries(networkInterfaces()).filter(([name]) => /^en\d+$/.test(name))
  .flatMap(([, list]) => list).find(item => !item.internal && item.family === 'IPv4' && lan.test(item.address));
const address = local ? '127.0.0.1' : nic?.address;
if (!address) {
  console.error('Connect this Mac and the iPad to the same home Wi-Fi and try again.');
  process.exit(1);
}

const port = 4188;
const host = address + ':' + port;
const route = '/' + randomBytes(18).toString('base64url') + '/';
const url = 'http://' + host + route;
const html = readFileSync(check ? 'Island-speed.html' : 'Amelia-3D.html');
const zipped = gzipSync(html, {level: 3});
const server = createServer((req, res) => {
  const page = req.url.split('?')[0];
  if (req.headers.host !== host || page !== route || !['GET','HEAD'].includes(req.method)) {
    res.writeHead(404);
    return res.end();
  }
  const gzip = /\bgzip\b/i.test(req.headers['accept-encoding'] || '');
  const data = gzip ? zipped : html;
  res.writeHead(200, {
    'Content-Type': 'text/html; charset=utf-8', 'Content-Length': data.length,
    'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options':'DENY', 'Vary': 'Accept-Encoding', ...(gzip && {'Content-Encoding':'gzip'}),
  });
  res.end(req.method === 'HEAD' ? undefined : data);
});
server.on('error', error => {
  console.error(error.code === 'EADDRINUSE'
    ? 'Close the other iPad preview window first, then try again.'
    : 'Could not open the iPad preview on this connection. Check your home Wi-Fi.');
  process.exitCode = 1;
});
server.listen(port, address, () => {
  console.log(check ? '\nWishing Star  ·  iPad speed check' : '\nWishing Star  ·  Play on iPad');
  if (!local) {
    console.log('Use the iPad camera on your home Wi-Fi, or open this address in Safari.\n');
    spawnSync('qrencode', ['-t','ANSIUTF8','-m','3',url], {stdio:['ignore','inherit','ignore']});
  }
  console.log('\n' + url + '\n');
  console.log('Keep this window open while playing. Press Control-C to stop sharing.');
  console.log(check ? 'Measurements stay on your iPad.' : 'Progress stays in this Safari profile. Keep a copy before changing networks.');
});
NODE
