// Card games: serves the page and relays each table's messages between players.
// No dependencies and nothing stored: the host's browser runs the game.
const http = require('http'), os = require('os'), fs = require('fs'), path = require('path'), crypto = require('crypto');
// At home the server picks a random port the first time and keeps it in port.txt, so router settings and shortcuts still work.
// A hosting service, or anyone who wants a certain port, sets PORT.
const PORT_FILE = path.join(__dirname, 'port.txt');
const randomPort = () => { let p; do p = crypto.randomInt(20000, 30000); while (p === 25565 || p === PORT); return p; };
const savedPort = () => { try { const p = Number(fs.readFileSync(PORT_FILE, 'utf8').trim()); return Number.isInteger(p) && p > 1023 && p < 65536 ? p : 0; } catch { return 0; } };
const savePort = () => { try { fs.writeFileSync(PORT_FILE, PORT + '\n'); } catch { console.log("Couldn't save port.txt, so the port may be different next time."); } };
let PORT = Number(process.env.PORT) || 0, moved = 0;
if (!PORT) { PORT = process.argv.includes('--new-port') ? 0 : savedPort(); if (!PORT) { PORT = randomPort(); savePort(); } }
const MAX_BODY = 6000, MAX_PEERS = 30, MAX_ROOMS = 1000, QUIET = 40000;
const CODE = /^[a-z0-9]{8}$/, KEY = /^[A-Za-z0-9-]{16,64}$/;
const read = f => fs.readFileSync(path.join(__dirname, f));
const raw = read('index.html').toString(), VERSION = crypto.createHash('sha256').update(raw).digest('hex').slice(0, 12);
const page = raw.replace('<head>', `<head><script>window.GOLF_LINK=true;window.GOLF_VER='${VERSION}'</script>
<link rel="manifest" href="/manifest.webmanifest"><link rel="icon" href="/icon-192.png"><link rel="apple-touch-icon" href="/icon-180.png">
<meta name="theme-color" content="#1d6038"><meta name="apple-mobile-web-app-title" content="Card games"><meta name="mobile-web-app-capable" content="yes">`);
const control = read('control.html');
const files = { '/manifest.webmanifest': ['application/manifest+json', JSON.stringify({
  name: 'Card games', short_name: 'Card games', id: '/', start_url: '/', scope: '/', display: 'standalone', background_color: '#1d6038', theme_color: '#1d6038',
  description: 'Nineteen card games to play with friends.',
  icons: [192, 512].map(n => ({ src: `/icon-${n}.png`, sizes: `${n}x${n}`, type: 'image/png', purpose: 'any' })).concat({ src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }) })] };
for (const n of [180, 192, 512]) files[`/icon-${n}.png`] = ['image/png', read(`icon-${n}.png`)];
const rooms = new Map(); // code -> Map(peerId -> {res, by, presence, tokens, at})
const NAMES = { golf: 'Six-card golf', idiot: 'Idiot', pyramid: 'Pyramid', eights: 'Crazy Eights', president: 'President', hearts: 'Hearts', spades: 'Spades', fish: 'Go Fish', cheat: 'Cheat', rummy: 'Rummy', black: 'Blackjack', maid: 'Old Maid', war: 'War', euchre: 'Euchre', gin: 'Gin Rummy', crib: 'Cribbage', snap: 'Snap', kings: 'Kings in the Corner' };
const started = Date.now(), log = [];
const note = text => { log.unshift({ at: Date.now(), text }); log.length = Math.min(log.length, 40); };
const word = (x, d) => typeof x === 'string' && x.trim() ? x.trim().slice(0, 12) : d;
const gameOf = T => Object.hasOwn(NAMES, T.gm) ? NAMES[T.gm] : 'card';
// Writes a line in the activity list when someone opens, starts, joins or leaves a table.
function watch(was, now) {
  const a = was.T || {}, b = now.T || {}, who = word(b.nm || a.nm, 'Someone');
  if (b.a === 'lobby' && a.t !== b.t) note(`${who} opened a table for ${gameOf(b)}`);
  else if (b.a === 'play' && a.a === 'lobby') note(`${who}'s ${gameOf(b)} game started with ${Array.isArray(b.seats) ? b.seats.length : '?'} players`);
  else if (b.a === 'end' && a.a && a.a !== 'end') note(`${who} closed their table`);
  if (now.j && (!was.j || was.j.t !== now.j.t)) note(`${word(now.j.nm, 'Someone')} joined a table`);
  else if (was.j && !now.j) note(`${word(was.j.nm, 'Someone')} left a table`);
}
const hash = k => crypto.createHash('sha256').update(k).digest('hex').slice(0, 16);

function cast(code) {
  const room = rooms.get(code); if (!room || room.queued) return;
  room.queued = setTimeout(() => { // group changes that arrive together
    room.queued = null;
    // `priv` holds something different for each person: only ever send people their own.
    const list = to => [...room].map(([peer, p]) => {
      const { priv, ...rest } = p.presence, own = priv && typeof priv === 'object' && Object.hasOwn(priv, to) ? priv[to] : undefined;
      return { peer, by: p.by, kind: 'viewer', presence: own === undefined ? rest : { ...rest, priv: own } };
    });
    for (const [me, p] of room) p.res.write(`data: ${JSON.stringify({ me, peers: list(p.by) })}\n\n`);
  }, 15);
}
function listen(req, res, q) {
  const code = q.get('c') || '', key = q.get('k') || '';
  if (!CODE.test(code) || !KEY.test(key)) return end(res, 400);
  let room = rooms.get(code);
  if (!room) { if (rooms.size >= MAX_ROOMS) return end(res, 503); rooms.set(code, room = new Map()); }
  if (room.size >= MAX_PEERS) return end(res, 503);
  const id = crypto.randomBytes(8).toString('hex');
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' });
  const drop = () => { clearInterval(ping); const p = room.get(id); if (!room.delete(id)) return; res.end();
    const gone = p.presence.j || p.presence.T && p.presence.T.a !== 'end' && p.presence.T; if (gone && !p.quiet) note(`${word(gone.nm, 'Someone')} disconnected`);
    if (room.size) cast(code); else if (rooms.get(code) === room) rooms.delete(code); };
  room.set(id, { res, drop, by: hash(key), presence: {}, tokens: 60, at: Date.now(), seen: Date.now() });
  // Hosting services can hold a closed page's connection open, so drop pages at a table that stop checking in.
  const ping = setInterval(() => { const p = room.get(id); if (p && Object.keys(p.presence).length && Date.now() - p.seen > QUIET) return drop(); res.write('event: still\ndata: 1\n\n'); }, QUIET * .37);
  res.on('error', () => {});
  res.on('close', drop);
  res.write(`event: ver\ndata: ${VERSION}\n\n`);
  cast(code);
}
function update(req, res) {
  let body = '', over = false;
  req.setEncoding('utf8');
  req.on('data', d => { if (!over && (body += d).length > MAX_BODY) { over = true; end(res, 413); req.destroy(); } });
  req.on('error', () => {});
  req.on('end', () => {
    if (over) return;
    let m; try { m = JSON.parse(body); } catch { return end(res, 400); }
    if (!m || typeof m.k !== 'string') return end(res, 400);
    if (m.bye) { const g = rooms.get(m.c)?.get(m.id); if (g && g.by === hash(m.k)) g.drop(); return end(res, 204); }
    if (!m.p || typeof m.p !== 'object' || Array.isArray(m.p)) return end(res, 400);
    const p = rooms.get(m.c)?.get(m.id);
    if (!p || p.by !== hash(m.k)) return end(res, 404);
    const now = Date.now(); p.tokens = Math.min(60, p.tokens + (now - p.at) / 50); p.at = now; // about 20 a second
    if (p.tokens < 1) return end(res, 429);
    p.tokens--; p.seen = now;
    const next = JSON.stringify(m.p); if (next !== p.raw) { watch(p.presence, m.p); p.raw = next; p.presence = m.p; cast(m.c); }
    end(res, 204);
  });
}
const end = (res, code, text = '') => { if (!res.headersSent) res.writeHead(code, { 'Content-Type': 'text/plain' }); res.end(text); };
// ---- Control page: only for the computer that runs the server ----
const addresses = () => Object.values(os.networkInterfaces()).flat().filter(a => a.family === 'IPv4' && !a.internal).map(a => `http://${a.address}:${PORT}`);
function isLocal(req) {
  if (process.env.RENDER) return false; // on a hosting service every visitor arrives through a proxy
  const h = req.headers, ip = req.socket.remoteAddress || '';
  if (h['x-forwarded-for'] || h['x-forwarded-host'] || h.forwarded || h['x-real-ip'] || h['cf-connecting-ip'] || h.via) return false; // came through a tunnel
  return /^(::ffff:)?127\.|^::1$/.test(ip) && [`localhost:${PORT}`, `127.0.0.1:${PORT}`].includes(h.host);
}
function status() {
  const tables = [];
  let people = 0;
  for (const [code, room] of rooms) {
    const list = [...room.values()].map(p => p.presence);
    people += room.size;
    const T = list.map(p => p.T).filter(t => t && typeof t === 'object' && t.a !== 'end').sort((a, b) => (+b.b || 0) - (+a.b || 0))[0], guests = list.filter(p => p.j).map(p => p.j);
    if (!T && !guests.length) continue;
    const here = new Set(guests.map(j => j.id));
    tables.push({ code, game: T ? gameOf(T) : 'Unknown', host: T ? word(T.nm, 'Someone') : '', playing: !!T && T.a === 'play', stuck: !T, round: T && T.g ? (Number(T.g.rd) || (Number(T.g.h) + 1) || 0) : 0,
      players: T && Array.isArray(T.seats) ? T.seats.slice(0, 12).map((s, i) => ({ name: word(s && s.n, 'Friend'), on: !i || here.has(s && s.id) })) : guests.map(j => ({ name: word(j.nm, 'Friend'), on: true })) });
  }
  return { up: Math.floor((Date.now() - started) / 1000), local: `http://localhost:${PORT}`, wifi: addresses(), port: Number(PORT), people, tables, log };
}
function closeTable(code) {
  const room = rooms.get(code); if (!room) return false;
  note('You closed a table');
  for (const p of [...room.values()]) { p.quiet = true; p.presence = {}; p.raw = ''; p.res.write('event: close\ndata: 1\n\n'); }
  cast(code); return true;
}
function controls(req, res, u) {
  if (!isLocal(req)) return end(res, 404, 'Not found');
  const head = { 'Cache-Control': 'no-store', 'X-Frame-Options': 'DENY', 'X-Content-Type-Options': 'nosniff' };
  if (req.method === 'GET' && u.pathname === '/control') { res.writeHead(200, { ...head, 'Content-Type': 'text/html; charset=utf-8' }); return res.end(control); }
  if (req.method === 'GET' && u.pathname === '/control/status') { res.writeHead(200, { ...head, 'Content-Type': 'application/json' }); return res.end(JSON.stringify(status())); }
  // The extra header can't be sent by another website, so only this page can close tables.
  if (req.method === 'POST' && u.pathname === '/control/close' && req.headers['x-control'] === '1') return end(res, closeTable(u.searchParams.get('c')) ? 204 : 404);
  return end(res, 404, 'Not found');
}
const server = http.createServer((req, res) => {
  let u; try { u = new URL(req.url, 'http://x'); } catch { return end(res, 400); }
  if (req.method === 'POST' && u.pathname === '/api/send') return update(req, res);
  if (u.pathname === '/control' || u.pathname.startsWith('/control/')) return controls(req, res, u);
  if (req.method !== 'GET' && req.method !== 'HEAD') return end(res, 405);
  if (u.pathname === '/api/listen' && req.method === 'GET') return listen(req, res, u.searchParams);
  if (Object.hasOwn(files, u.pathname)) { const [type, body] = files[u.pathname]; res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'max-age=3600' }); return res.end(body); }
  if (u.pathname === '/health') { res.setHeader('X-Card-Games', '1'); return end(res, 200, 'ok'); }
  if (u.pathname === '/' || /^\/t\/[a-z0-9]{8}$/.test(u.pathname)) {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff' });
    return res.end(page);
  }
  end(res, 404, 'Not found');
});
const openControl = () => {
  if (!process.env.OPEN_CONTROL) return;
  const url = `http://localhost:${PORT}/control`;
  require('child_process').exec(process.platform === 'win32' ? `start "" "${url}"` : process.platform === 'darwin' ? `open "${url}"` : `xdg-open "${url}"`, () => {});
};
let tries = 0;
server.on('error', e => {
  if (e.code !== 'EADDRINUSE') { console.log(e.message); process.exit(1); }
  if (process.env.PORT) { console.log(`Port ${PORT} is already in use.`); process.exit(1); }
  // Is it this game, already running? If so, leave it alone. Otherwise something else has the port, so move.
  const move = () => { if (++tries > 20) { console.log("Couldn't find a free port."); process.exit(1); } moved = moved || PORT; PORT = randomPort(); server.listen(PORT); };
  const r = http.get({ host: '127.0.0.1', port: PORT, path: '/health', timeout: 1500 }, x => {
    let t = ''; x.on('data', d => { if (t.length < 100) t += d; });
    x.on('end', () => { if (t !== 'ok' || x.headers['x-card-games'] !== '1') return move(); console.log(`The card games are already running at http://localhost:${PORT}`); openControl(); setTimeout(() => process.exit(0), 1000); });
  });
  r.on('timeout', () => r.destroy(new Error('timeout'))); r.on('error', move);
});
server.listen(PORT);
server.on('listening', () => {
  console.log(`Card games are running on port ${PORT}`);
  if (process.env.RENDER) return;
  if (moved) { savePort(); console.log(`\n  Port ${moved} was being used by something else, so this has moved to ${PORT}.\n  If you forwarded the old port on your router, change it to ${PORT}.`); }
  console.log(`\n  Play on this computer:  http://localhost:${PORT}`);
  for (const a of addresses()) console.log(`  Others on your Wi-Fi:   ${a}`);
  console.log(`  Control page:           http://localhost:${PORT}/control`);
  console.log('\nKeep this window open while you play. Close it to stop the server.');
  openControl();
});
