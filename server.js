// Card games: serves the page and relays each table's messages between players.
// No dependencies and nothing stored: the host's browser runs the game.
const http = require('http'), os = require('os'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const PORT = process.env.PORT || 3000, MAX_BODY = 6000, MAX_PEERS = 30, MAX_ROOMS = 1000, QUIET = 40000;
const CODE = /^[a-z0-9]{8}$/, KEY = /^[A-Za-z0-9-]{16,64}$/;
const page = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8').replace('<head>', '<head><script>window.GOLF_LINK=true</script>');
const rooms = new Map(); // code -> Map(peerId -> {res, by, presence, tokens, at})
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
  const drop = () => { clearInterval(ping); if (!room.delete(id)) return; res.end(); if (room.size) cast(code); else if (rooms.get(code) === room) rooms.delete(code); };
  room.set(id, { res, drop, by: hash(key), presence: {}, tokens: 60, at: Date.now(), seen: Date.now() });
  // Hosting services can hold a closed page's connection open, so drop pages at a table that stop checking in.
  const ping = setInterval(() => { const p = room.get(id); if (p && Object.keys(p.presence).length && Date.now() - p.seen > QUIET) return drop(); res.write('event: still\ndata: 1\n\n'); }, QUIET * .37);
  res.on('error', () => {});
  res.on('close', drop);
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
    const next = JSON.stringify(m.p); if (next !== p.raw) { p.raw = next; p.presence = m.p; cast(m.c); }
    end(res, 204);
  });
}
const end = (res, code, text = '') => { if (!res.headersSent) res.writeHead(code, { 'Content-Type': 'text/plain' }); res.end(text); };
const server = http.createServer((req, res) => {
  let u; try { u = new URL(req.url, 'http://x'); } catch { return end(res, 400); }
  if (req.method === 'POST' && u.pathname === '/api/send') return update(req, res);
  if (req.method !== 'GET' && req.method !== 'HEAD') return end(res, 405);
  if (u.pathname === '/api/listen' && req.method === 'GET') return listen(req, res, u.searchParams);
  if (u.pathname === '/health') return end(res, 200, 'ok');
  if (u.pathname === '/' || /^\/t\/[a-z0-9]{8}$/.test(u.pathname)) {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff' });
    return res.end(page);
  }
  end(res, 404, 'Not found');
});
server.on('error', e => { console.log(e.code === 'EADDRINUSE' ? `Port ${PORT} is already in use. Is the game already running?` : e.message); process.exit(1); });
server.listen(PORT, () => {
  console.log(`Card games are running on port ${PORT}`);
  if (process.env.RENDER) return;
  console.log(`\n  On this computer:       http://localhost:${PORT}`);
  for (const a of Object.values(os.networkInterfaces()).flat()) if (a.family === 'IPv4' && !a.internal) console.log(`  Others on your Wi-Fi:   http://${a.address}:${PORT}`);
  console.log('\nKeep this window open while you play. Close it to stop the server.');
});
