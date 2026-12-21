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
import { readFileSync, realpathSync, statSync } from 'node:fs';
import {resolve} from 'node:path';
import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import { createHash, randomBytes } from 'node:crypto';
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
let html = readFileSync(check ? 'Island-speed.html' : 'Amelia-3D.html');
// Only serve the three named recordings from an explicitly prepared pack.
// Without them the ordinary game and its complete ending still work.
const music = new Map();
const tag = check ? null : /<meta name="star-concert" content="([0-9a-f]{12} [0-9a-f]{12} [0-9a-f]{12})">/.exec(html.toString('utf8',0,3000));
if(tag) {
  try {
    const ids=['golden','soda-pop','takedown'];
    for (const [i,hash] of tag[1].split(' ').entries()){
      const name='assets/'+ids[i]+'-'+hash+'.mp3',path=resolve(name);
      if(realpathSync(path)!==path||!statSync(path).isFile()||statSync(path).size>32*1024*1024)throw Error();
      const data=readFileSync(path);
      if(createHash('sha256').update(data).digest('hex').slice(0,12)!==hash)throw Error();
      music.set(route+name,data)
    }
  }catch{
    music.clear();
    html=Buffer.from(html.toString('utf8').replace(tag[0],''));
    console.log('Missing music. Unzip the whole folder to include the concert.');
  }
}
const zipped = gzipSync(html, {level: 3});
const server = createServer((req, res) => {
  const page = req.url.split('?')[0];
  if (req.headers.host !== host || (page !== route && !music.has(page)) || !['GET','HEAD'].includes(req.method)) {
    res.writeHead(404);
    return res.end();
  }
  if (music.has(page)) {
    const track=music.get(page);
    res.writeHead(200,{'Content-Type':'audio/mpeg','Content-Length':track.length,'Cache-Control':'no-store',
      'Cross-Origin-Resource-Policy':'same-origin','X-Content-Type-Options':'nosniff'});
    return res.end(req.method==='HEAD'?undefined:track);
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
