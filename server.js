/* Buitrelandia - servidor. Sin dependencias: node server.js   Licencia MIT.
   Guardado: por defecto, un archivo por partida en DATA_DIR.
   Si existen UPSTASH_REDIS_REST_URL y UPSTASH_REDIS_REST_TOKEN, usa esa base de datos. */
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto'), zlib = require('zlib');
const E = require('./engine.js');
const PORT = process.env.PORT || 3000, DATA = process.env.DATA_DIR || path.join(__dirname, 'partidas');
const BOT_MS = +(process.env.BOT_MS || 1300), KEEP_DAYS = 60;
const R_URL = process.env.UPSTASH_REDIS_REST_URL, R_TOK = process.env.UPSTASH_REDIS_REST_TOKEN;

const rng = () => crypto.randomInt(0, 2 ** 40) / 2 ** 40;
const hash = x => crypto.createHash('sha256').update(String(x)).digest('hex');
const fail = (code, m) => { const e = new Error(m); e.http = code; throw e; };

/* ---------- Guardado ---------- */
async function redis(cmd) {
  const r = await fetch(R_URL, { method: 'POST', headers: { authorization: 'Bearer ' + R_TOK, 'content-type': 'application/json' }, body: JSON.stringify(cmd), signal: AbortSignal.timeout(8000) });
  const j = await r.json(); if (!r.ok || j.error) throw new Error('Base de datos: ' + (j.error || r.status));
  return j.result;
}
const store = R_URL && R_TOK ? {
  name: 'base de datos Upstash',
  load: async c => { const x = await redis(['GET', 'buitre:' + c]); return x ? JSON.parse(x) : null; },
  save: (c, d) => redis(['SET', 'buitre:' + c, JSON.stringify(d), 'EX', KEEP_DAYS * 86400])
} : {
  name: 'archivos en ' + DATA,
  load: async c => { try { return JSON.parse(await fs.promises.readFile(path.join(DATA, c + '.json'), 'utf8')); } catch (e) { if (e.code === 'ENOENT') return null; throw e; } },
  save: async (c, d) => { const f = path.join(DATA, c + '.json'); await fs.promises.writeFile(f + '.tmp', JSON.stringify(d)); await fs.promises.rename(f + '.tmp', f); }
};
if (!R_URL) {
  fs.mkdirSync(DATA, { recursive: true });
  for (const f of fs.readdirSync(DATA)) { const p = path.join(DATA, f); if (/^[A-Z2-9]{5}\.json$/.test(f) && Date.now() - fs.statSync(p).mtimeMs > KEEP_DAYS * 864e5) fs.unlinkSync(p); }
}

/* ---------- Salas ---------- */
const rooms = new Map(); // código -> { d: {game, keys, chat}, subs: Map(res -> id jugador), q, timer, used }
const loading = new Map();
const wrap = d => ({ d, subs: new Map(), q: Promise.resolve(), timer: null, used: Date.now() });
async function room(code) {
  code = String(code || '').toUpperCase();
  if (!/^[A-Z2-9]{5}$/.test(code)) fail(404, 'No existe ninguna partida con ese código.');
  if (!rooms.has(code)) {
    if (!loading.has(code)) loading.set(code, store.load(code).finally(() => loading.delete(code)));
    const d = await loading.get(code);
    if (!d) fail(404, 'No existe ninguna partida con ese código.');
    if (!rooms.has(code)) rooms.set(code, wrap(d));
  }
  const r = rooms.get(code); r.used = Date.now(); return r;
}
/** Cambios de uno en uno por sala: se trabaja sobre una copia, se guarda y solo entonces se publica. */
function change(r, f) {
  const job = r.q.then(async () => {
    const d = structuredClone(r.d), out = f(d);
    await store.save(d.game.code, d);
    r.d = d; publish(r); runBots(r); return out;
  });
  r.q = job.catch(() => {}); return job;
}
const online = r => new Set(r.subs.values());
const message = (r, id) => { const on = online(r); return JSON.stringify({ me: id, game: E.view(r.d.game), chat: r.d.chat, online: r.d.game.players.filter(p => on.has(p.id)).map(p => p.id) }); };
function publish(r) { for (const [res, id] of r.subs) res.write('data: ' + message(r, id) + '\n\n'); }
/** Cuánto tarda en verse una jugada, para que los bots no pisen la animación (1 = una jugada sin movimiento). */
const espera = (fx, code) => fx.reduce((n, f) => { const d = f.t === 'move' ? ((f.back ? f.from - f.to : f.to - f.from) + E.N) % E.N : 0; return n + (f.t === 'dice' ? 1.3 : f.t === 'move' ? Math.min(d * .3, 3.7) + .2 : f.t === 'card' ? 3 : f.t === 'gob' ? 8 : f.t === 'jail' ? 1.8 : f.t === 'pay' ? .6 : f.t === 'build' ? (E.drama(code, f.n) ? 7.5 : 1.2) : 0); }, 1);
function runBots(r) {
  if (r.timer || !r.subs.size || !E.bot(r.d.game, () => 0.99)) return; // sin gente mirando, los bots esperan
  r.timer = setTimeout(() => {
    r.timer = null; if (!r.subs.size) return;
    change(r, d => { const m = E.bot(d.game, rng); if (m) E.act(d.game, m.id, m.a, rng); }).catch(e => { console.error('bot', e.message); setTimeout(() => runBots(r), 5000).unref(); });
  }, BOT_MS * espera(r.d.game.fx, r.d.game.code)); // deja ver la tirada antes de seguir
}
const who = (r, key) => { const id = r.d.keys[hash(key || '')]; if (!id || !r.d.game.players.some(p => p.id === id)) fail(403, 'Tu acceso a esta partida no es válido.'); return id; };
const newKey = (d, id) => { const k = crypto.randomBytes(18).toString('base64url'); d.keys[hash(k)] = id; return k; };

const hits = new Map(); setInterval(() => hits.clear(), 60000).unref();
function limit(req, kind, max) {
  const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress).split(',')[0].trim() + kind, n = (hits.get(ip) || 0) + 1;
  hits.set(ip, n); if (n > max) fail(429, 'Demasiadas peticiones. Espera un minuto.');
}
const API = {
  async crear(b, req) {
    limit(req, 'crear', 15);
    const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let code;
    do code = Array.from({ length: 5 }, () => abc[crypto.randomInt(abc.length)]).join(''); while (rooms.has(code) || await store.load(code));
    const d = { game: E.create(code), keys: {}, chat: [] }, p = E.addPlayer(d.game, b.name, b.token), key = newKey(d, p.id);
    await store.save(code, d); rooms.set(code, wrap(d));
    return { code, key };
  },
  async unirse(b, req) {
    limit(req, 'unirse', 40);
    const r = await room(b.code);
    return change(r, d => { const p = E.addPlayer(d.game, b.name, b.token); return { code: d.game.code, key: newKey(d, p.id) }; });
  },
  async jugar(b, req) {
    limit(req, 'jugar', 900);
    const r = await room(b.code), id = who(r, b.key);
    await change(r, d => { E.act(d.game, id, b.a, rng); }); return {};
  },
  async chat(b, req) {
    limit(req, 'chat', 60);
    const r = await room(b.code), id = who(r, b.key), x = String(b.x || '').trim().slice(0, 200);
    if (!x) fail(400, 'Mensaje vacío.');
    await change(r, d => { d.chat.push({ id, n: d.game.players.find(p => p.id === id).name, x, at: Date.now() }); d.chat = d.chat.slice(-80); }); return {};
  },
  /** Un bot sustituye a quien se ha desconectado, para no parar la partida. Al volver recupera el control. */
  async sustituir(b, req) {
    limit(req, 'jugar', 900);
    const r = await room(b.code); who(r, b.key);
    if (online(r).has(b.id)) fail(400, 'Ese jugador está conectado.');
    await change(r, d => { const p = d.game.players.find(q => q.id === b.id); if (!p || p.bot || p.out || d.game.status !== 'playing') fail(400, 'No se puede sustituir.'); p.auto = true; d.game.fx = []; d.game.seq++; d.game.log.push('Un bot juega por ' + p.name + ' hasta que vuelva.'); });
    return {};
  }
};
async function stream(req, res) {
  const r = await room(req.headers['x-sala']), id = who(r, req.headers['x-clave']);
  if (r.subs.size > 40) fail(429, 'Demasiadas conexiones en la sala.');
  res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store, no-transform', 'x-accel-buffering': 'no' });
  r.subs.set(res, id);
  res.on('close', () => { r.subs.delete(res); r.used = Date.now(); publish(r); });
  const p = r.d.game.players.find(q => q.id === id);
  if (p.auto) await change(r, d => { const q = d.game.players.find(x => x.id === id); if (q) q.auto = false; d.game.fx = []; d.game.seq++; d.game.log.push(q.name + ' vuelve a la partida.'); });
  else { publish(r); runBots(r); }
}
setInterval(() => {
  for (const [c, r] of rooms) { for (const res of r.subs.keys()) res.write(': vivo\n\n'); if (!r.subs.size && Date.now() - r.used > 6e5) rooms.delete(c); }
}, 20000).unref();

/* ---------- HTTP ---------- */
const FILES = { '/': ['index.html', 'text/html'], '/app.js': ['app.js', 'text/javascript'], '/engine.js': ['engine.js', 'text/javascript'], '/style.css': ['style.css', 'text/css'],
  '/logo.svg': ['logo.svg', 'image/svg+xml'], '/icono-192.png': ['icono-192.png', 'image/png'], '/icono-512.png': ['icono-512.png', 'image/png'], '/manifest.webmanifest': ['manifest.webmanifest', 'application/manifest+json'], '/tablero3d.js': ['tablero3d.js', 'text/javascript'], '/desahucios.js': ['desahucios.js', 'text/javascript'], '/vecinos.js': ['vecinos.js', 'text/javascript'] };
for (const f of ['three.module.min.js', 'three.core.min.js', 'RoundedBoxGeometry.js', 'BufferGeometryUtils.js']) FILES['/lib/' + f] = ['lib/' + f, 'text/javascript'];
const cache = {}; // cada archivo, comprimido una sola vez
async function file(f) { return cache[f] ||= await (async () => { const raw = await fs.promises.readFile(path.join(__dirname, f)); return { raw, gz: /png$/.test(f) ? null : zlib.gzipSync(raw), tag: '"' + crypto.createHash('sha1').update(raw).digest('base64url') + '"' }; })(); }
const body = req => new Promise((yes, no) => {
  let n = 0; const a = [];
  req.on('data', c => { n += c.length; if (n > 16384) { no(Object.assign(new Error('Petición demasiado grande.'), { http: 413 })); req.destroy(); } else a.push(c); });
  req.on('end', () => { try { const j = JSON.parse(Buffer.concat(a)); if (!j || typeof j !== 'object') throw 0; yes(j); } catch { no(Object.assign(new Error('Petición no válida.'), { http: 400 })); } });
  req.on('error', no);
});
const server = http.createServer(async (req, res) => {
  const url = req.url.split('?')[0], json = (c, o) => { if (res.headersSent) return res.end(); res.writeHead(c, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(o)); };
  res.setHeader('x-content-type-options', 'nosniff'); res.setHeader('referrer-policy', 'no-referrer');
  try {
    if (req.method === 'GET' && url === '/api/eventos') return await stream(req, res);
    if (req.method === 'GET' && url === '/salud') return json(200, { ok: true });
    if (req.method === 'POST' && url.startsWith('/api/') && Object.hasOwn(API, url.slice(5))) return json(200, await API[url.slice(5)](await body(req), req));
    if ((req.method === 'GET' || req.method === 'HEAD') && Object.hasOwn(FILES, url)) {
      const [f, t] = FILES[url], b = await file(f), gz = b.gz && /\bgzip\b/.test(req.headers['accept-encoding'] || ''), h = { 'content-type': t + (/png/.test(t) ? '' : '; charset=utf-8'), 'cache-control': 'no-cache', etag: b.tag, vary: 'accept-encoding' };
      if (req.headers['if-none-match'] === b.tag) { res.writeHead(304, h); return res.end(); }
      if (gz) h['content-encoding'] = 'gzip'; res.writeHead(200, h); return res.end(req.method === 'HEAD' ? '' : gz ? b.gz : b.raw);
    }
    json(404, { error: 'No encontrado.' });
  } catch (e) {
    if (!e.game && !e.http) console.error(e);
    json(e.http || (e.game ? 400 : 500), { error: e.game || e.http ? e.message : 'El servidor no ha podido guardar la jugada. Prueba otra vez.' });
  }
});
server.requestTimeout = 0;
server.listen(PORT, () => console.log(`Buitrelandia en http://localhost:${server.address().port} - guardado: ${store.name}`));
