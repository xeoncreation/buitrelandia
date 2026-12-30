/* Pruebas del online con un servidor real: node prueba-servidor.js */
const { spawn } = require('child_process'), http = require('http'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert'), E = require('./engine.js');
const wait = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, m, ms = 8000) => { const t = Date.now(); while (!f()) { if (Date.now() - t > ms) throw new Error('Tiempo agotado: ' + m); await wait(10); } };
let PORT = 4100 + Math.floor(Math.random() * 500), base = () => 'http://127.0.0.1:' + PORT;
async function up(env) { const p = spawn(process.execPath, ['server.js'], { cwd: __dirname, env: { ...process.env, PORT, BOT_MS: 5, ...env } }); p.stderr.on('data', d => process.stderr.write(d)); await new Promise(r => p.stdout.once('data', r)); return p; }
const down = p => new Promise(r => { p.on('exit', r); p.kill('SIGKILL'); });
const ip = () => '10.0.' + (Math.random() * 255 | 0) + '.' + (Math.random() * 255 | 0);
async function post(u, b) { const r = await fetch(base() + '/api/' + u, { method: 'POST', headers: { 'x-forwarded-for': ip() }, body: JSON.stringify(b) }); return { s: r.status, ...(await r.json()) }; }
function listen(c) {
  const o = { ...c, st: null, ac: new AbortController() };
  o.done = (async () => { const r = await fetch(base() + '/api/eventos', { headers: { 'x-sala': c.code, 'x-clave': c.key }, signal: o.ac.signal }); o.status = r.status; if (!r.ok) return; let b = ''; const d = new TextDecoder();
    for await (const x of r.body) { b += d.decode(x, { stream: true }); let i; while ((i = b.indexOf('\n\n')) >= 0) { const m = b.slice(0, i); b = b.slice(i + 2); if (m.startsWith('data: ')) o.st = JSON.parse(m.slice(6)); } } })().catch(() => {});
  return o;
}
async function suite(env, label) {
  let srv = await up(env);
  const a = await post('crear', { name: 'Carlos', token: 'caca' }); assert.equal(a.s, 200); assert.match(a.code, /^[A-Z2-9]{5}$/);
  const b = await post('unirse', { code: a.code.toLowerCase(), name: 'Lucía', token: 'caca' }), c = await post('unirse', { code: a.code, name: '<b>Pepe', token: 'buitre' }); assert.equal(b.s, 200);
  assert.equal((await post('unirse', { code: 'ZZZZZ', name: 'x' })).s, 404); assert.equal((await post('unirse', { code: '../..', name: 'x' })).s, 404); assert.equal((await post('unirse', { code: a.code, name: 'carlos' })).s, 400);
  let L = [a, b, c].map(listen); await until(() => L.every(x => x.st && x.st.online.length === 3), 'tres conectados');
  assert.equal(new Set(L[0].st.game.players.map(p => p.token)).size, 3); assert(!JSON.stringify(L[0].st).includes(b.key)); assert(!('decks' in L[0].st.game)); assert(!('keys' in L[0].st));
  assert.equal((await post('jugar', { code: a.code, key: b.key, a: { t: 'empezar' } })).s, 400); assert.equal((await post('jugar', { code: a.code, key: 'falsa', a: { t: 'empezar' } })).s, 403);
  assert.equal((await post('jugar', { code: a.code, key: a.key, a: { t: 'empezar' } })).s, 200); await until(() => L.every(x => x.st.game.status === 'playing'), 'empezar');
  assert.equal((await post('unirse', { code: a.code, name: 'Tarde' })).s, 400);
  await post('chat', { code: a.code, key: b.key, x: 'hola' }); await until(() => L[2].st.chat.length === 1, 'chat');
  const turno = async n => { for (let k = 0; k < n; k++) { const g = L[0].st.game, id = E.actor(g), me = L.find(x => x.st.me === id), ph = E.phase(g), seq = g.seq; if (!id) return;
    const pl = g.players.find(p => p.id === id), t = { tirar: 'tirar', comprar: pl.cash >= E.BOARD[pl.pos].price ? 'comprar' : 'subastar', fin: 'fin', subasta: 'pasar', deuda: 'quiebra', huelga: 'huelga', urnas: 'votar' }[ph];
    const r = await post('jugar', { code: a.code, key: me.key, a: { t, i: ph === 'huelga' ? E.strikable(g, id)[0] : 0 } }); assert.equal(r.s, 200, ph + ' ' + r.error); await until(() => L.every(x => x.st.game.seq > seq), 'difusión'); } };
  await turno(40);
  // Doble toque: solo cuenta una vez
  while (E.phase(L[0].st.game) !== 'fin') await turno(1);
  { const g = L[0].st.game, me = L.find(x => x.st.me === E.actor(g)); const r = await Promise.all([1, 2, 3].map(() => post('jugar', { code: a.code, key: me.key, a: { t: 'fin' } }))); assert.equal(r.filter(x => x.s === 200).length, 1); }
  await wait(60);
  const antes = JSON.stringify(L[0].st.game); await down(srv); srv = await up(env); // apagón sin avisar
  L = [a, b, c].map(listen); await until(() => L.every(x => x.st && x.st.online.length === 3), 'volver tras el apagón'); assert.equal(JSON.stringify(L[0].st.game), antes); assert.equal(L[0].st.chat[0].x, 'hola'); await turno(10);
  // Se va un jugador, lo sustituye un bot y luego vuelve
  const idc = L[2].st.me; assert.equal((await post('sustituir', { code: a.code, key: a.key, id: idc })).s, 400); L[2].ac.abort(); await until(() => L[0].st.online.length === 2, 'desconexión');
  if (!L[0].st.game.players.find(p => p.id === idc).out) { assert.equal((await post('sustituir', { code: a.code, key: a.key, id: idc })).s, 200); await until(() => L[0].st.game.players.find(p => p.id === idc).auto, 'bot'); L[2] = listen(c); await until(() => L[2].st && !L[2].st.game.players.find(p => p.id === idc).auto, 'recupera el control'); }
  const x = listen({ code: a.code, key: 'mala' }); await x.done; assert.equal(x.status, 403);
  assert.equal((await fetch(base() + '/partidas/' + a.code + '.json')).status, 404); assert.equal((await fetch(base() + '/api/jugar', { method: 'POST', body: '{' })).status, 400);
  // Partida entera con 1 persona y 7 bots
  const h = await post('crear', { name: 'Sola' }), hl = listen(h); await until(() => hl.st, 'sala'); for (let i = 0; i < 7; i++) assert.equal((await post('jugar', { ...h, a: { t: 'bot' } })).s, 200); assert.equal((await post('jugar', { ...h, a: { t: 'bot' } })).s, 400);
  await post('jugar', { ...h, a: { t: 'rondas', n: 15 } }); await post('jugar', { ...h, a: { t: 'empezar' } });
  const t0 = Date.now(); while (hl.st.game.status !== 'fin') { assert(Date.now() - t0 < 90000, 'partida con bots'); const g = hl.st.game; if (E.actor(g) === hl.st.me) { const ph = E.phase(g); await post('jugar', { ...h, a: { t: { comprar: 'subastar', subasta: 'pasar', deuda: 'quiebra', urnas: 'votar' }[ph] || ph, i: ph === 'huelga' ? E.strikable(g, hl.st.me)[0] : 0 } }); } await wait(4); }
  for (const l of [...L, hl]) l.ac.abort(); await down(srv); console.log('  ok  ' + label);
}
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'buitre-')); await suite({ DATA_DIR: dir }, 'online con guardado en archivos'); PORT++;
  const mem = {}, db = http.createServer((q, r) => { let b = ''; q.on('data', x => b += x); q.on('end', () => { const [c, k, v] = JSON.parse(b); assert.equal(q.headers.authorization, 'Bearer tok'); if (c === 'SET') mem[k] = v; r.end(JSON.stringify({ result: c === 'SET' ? 'OK' : mem[k] ?? null })); }); }).listen(0);
  await new Promise(r => db.once('listening', r)); await suite({ UPSTASH_REDIS_REST_URL: 'http://127.0.0.1:' + db.address().port, UPSTASH_REDIS_REST_TOKEN: 'tok' }, 'online con base de datos (simulada)'); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
