/* Pruebas del motor: node prueba-motor.js */
const E = require('./engine.js'), assert = require('assert');
const K = 1000;
let seed = 1; const rng = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const dice = (...d) => { const q = d.slice(); return () => q.length ? (q.shift() - 1) / 6 + 0.01 : 0.5; };
function game(n) { const s = E.create('TEST'); for (let i = 0; i < n; i++) E.addPlayer(s, 'J' + i); E.act(s, s.host, { t: 'empezar' }, rng); return s; }
for (const c of ['ABCDE', 'LOCAL', 'QW7RT']) for (let k = 0; k < 40; k++) assert.equal([1, 2, 3].filter(j => E.drama(c, k * 3 + j)).length, 2); // 2 de cada 3 obras llevan escena
const no = (f, re) => assert.throws(f, e => e.game && (!re || re.test(e.message)));
function check(s) {
  let h = 0, H = 0;
  for (const p of s.players) assert(Number.isInteger(p.cash) && p.cash >= 0, 'dinero ' + p.cash);
  for (const i in s.props) { const q = s.props[i], o = s.players.find(p => p.id === q.o); assert(o && !o.out, 'dueño'); assert(q.h >= 0 && q.h <= 5);
    if (q.h) { assert(E.fullGroup(s, +i)); assert(!q.m); E.groupOf(+i).forEach(j => assert(Math.abs(s.props[j].h - q.h) <= 1, 'equilibrio')); }
    if (q.h === 5) H++; else h += q.h; }
  assert.equal(s.houses + h, E.CFG.houses); assert.equal(s.hotels + H, E.CFG.hotels); assert(s.houses >= 0 && s.hotels >= 0);
  if (s.status === 'playing') for (const d in E.CARDS) assert.equal(s.decks[d].length + s.players.filter(p => p.cards.includes(d)).length, E.CARDS[d].length, 'mazo');
}
const T = {
  'tablero coherente'() { assert.equal(E.N, 36); assert.equal(E.OWNABLE.length, 26); assert.equal(E.BOARD[35].name, 'Salamanca'); assert.equal(E.BOARD[20].name, 'Lavapiés'); assert.equal(E.BOARD[25].name, 'Malasaña');
    for (const c of E.BOARD) if (c.rent) for (let i = 1; i < 6; i++) assert(c.rent[i] > c.rent[i - 1]); },
  'máximo 8 y nombres únicos'() { const s = E.create('X'); for (let i = 0; i < 8; i++) E.addPlayer(s, 'J' + i); assert.equal(new Set(s.players.map(p => p.token)).size, 8); no(() => E.addPlayer(s, 'otro'), /llena/); const r = E.create('Y'); E.addPlayer(r, 'Ana'); no(() => E.addPlayer(r, 'ana'), /cogido/); no(() => E.act(r, r.host, { t: 'empezar' }), /al menos 2/); },
  'comprar y cobrar alquiler'() { const s = game(2), [a, b] = s.players; E.act(s, a.id, { t: 'tirar' }, dice(1, 3)); assert.equal(E.phase(s), 'comprar'); no(() => E.act(s, b.id, { t: 'comprar' }), /turno/);
    E.act(s, a.id, { t: 'comprar' }); assert.equal(a.cash, 1315 * K); E.act(s, a.id, { t: 'fin' }); E.act(s, b.id, { t: 'tirar' }, dice(1, 3)); assert.equal(b.cash, 1394 * K); assert.equal(a.cash, 1321 * K); },
  'subasta'() { const s = game(3), [a, b, c] = s.players; E.act(s, a.id, { t: 'tirar' }, dice(1, 3)); E.act(s, a.id, { t: 'subastar' }); no(() => E.act(s, b.id, { t: 'pujar', n: 10 * K }), /toca/);
    E.act(s, a.id, { t: 'pasar' }); E.act(s, b.id, { t: 'pujar', n: 10 * K }); no(() => E.act(s, c.id, { t: 'pujar', n: 12 * K }), /subir/); E.act(s, c.id, { t: 'pujar', n: 40 * K }); E.act(s, b.id, { t: 'pasar' });
    assert.equal(s.props[4].o, c.id); assert.equal(c.cash, 1360 * K); assert.equal(E.phase(s), 'fin'); },
  'subasta desierta'() { const s = game(2), [a, b] = s.players; E.act(s, a.id, { t: 'tirar' }, dice(1, 3)); E.act(s, a.id, { t: 'subastar' }); E.act(s, a.id, { t: 'pasar' }); E.act(s, b.id, { t: 'pasar' }); assert(!s.props[4]); assert.equal(E.phase(s), 'fin'); },
  'dobles repiten y tres llevan al juzgado'() { const s = game(2), a = s.players[0]; a.pos = 35; for (const i of E.OWNABLE) s.props[i] = { o: a.id, h: 0, m: false };
    E.act(s, a.id, { t: 'tirar' }, dice(2, 2)); assert.equal(a.pos, 3); assert.equal(a.cash, 1580 * K); assert.equal(E.phase(s), 'tirar'); E.act(s, a.id, { t: 'tirar' }, dice(1, 1)); E.act(s, a.id, { t: 'tirar' }, dice(1, 1)); assert.equal(a.pos, 6); assert.equal(a.jail, 1); assert.equal(E.phase(s), 'fin'); },
  'salir del juzgado'() { const s = game(2), a = s.players[0]; a.pos = 6; a.jail = 1; const r = structuredClone(s), q = structuredClone(s), c = structuredClone(s);
    E.act(s, a.id, { t: 'fianza' }); assert.equal(a.cash, 1340 * K); assert.equal(a.jail, 0);
    E.act(r, a.id, { t: 'tirar' }, dice(1, 1)); assert.equal(r.players[0].pos, 8); assert.equal(r.again, false);
    q.players[0].jail = 3; E.act(q, a.id, { t: 'tirar' }, dice(1, 2)); assert.equal(q.players[0].pos, 9); assert.equal(q.players[0].cash, 1340 * K); assert.equal(q.players[0].jail, 0);
    c.players[0].cards = ['burofax']; c.decks.burofax = c.decks.burofax.filter(n => n !== 3); E.act(c, a.id, { t: 'carta' }); assert(c.decks.burofax.includes(3)); },
  'construir equilibrado, hotel y venta'() { const s = game(2), a = s.players[0]; for (const i of [1, 3, 4]) s.props[i] = { o: a.id, h: 0, m: false }; assert.equal(E.rent(s, 1), 10 * K);
    E.act(s, a.id, { t: 'construir', i: 1 }); no(() => E.act(s, a.id, { t: 'construir', i: 1 }), /equilibrada/); no(() => E.act(s, a.id, { t: 'hipotecar', i: 3 }), /edificios/);
    a.cash = 5000 * K; for (const i of [3, 4]) E.act(s, a.id, { t: 'construir', i }); for (let l = 0; l < 4; l++) for (const i of [1, 3, 4]) E.act(s, a.id, { t: 'construir', i });
    check(s); assert.equal(s.hotels, 7); no(() => E.act(s, a.id, { t: 'construir', i: 1 }), /hotel/); E.act(s, a.id, { t: 'vender', i: 1 }); check(s); E.act(s, a.id, { t: 'vendergrupo', i: 1 }); check(s); assert.equal(s.houses, 30); },
  'escasez de casas'() { const s = game(2), a = s.players[0]; for (const i of [1, 3, 4]) s.props[i] = { o: a.id, h: 0, m: false }; s.houses = 0; no(() => E.act(s, a.id, { t: 'construir', i: 1 }), /No quedan casas/); },
  'hipoteca al 10 %'() { const s = game(2), [a, b] = s.players; s.props[4] = { o: a.id, h: 0, m: false }; E.act(s, a.id, { t: 'hipotecar', i: 4 }); assert.equal(a.cash, 1442500); E.act(s, a.id, { t: 'levantar', i: 4 }); assert.equal(a.cash, 1442500 - 46750);
    s.props[4].m = true; s.turn = 1; E.act(s, b.id, { t: 'tirar' }, dice(1, 3)); assert.equal(b.cash, 1400 * K); },
  'deuda, liquidar y quebrar'() { const s = game(3), [a, b] = s.players; s.props[4] = { o: b.id, h: 0, m: false }; s.props[7] = { o: a.id, h: 0, m: false }; s.props[8] = { o: a.id, h: 0, m: true }; a.cash = 2 * K; const t = structuredClone(s);
    E.act(s, a.id, { t: 'tirar' }, dice(1, 3)); assert.equal(E.phase(s), 'deuda'); no(() => E.act(s, a.id, { t: 'fin' })); E.act(s, a.id, { t: 'hipotecar', i: 7 }); assert.equal(E.phase(s), 'fin'); assert.equal(a.cash, 51 * K);
    E.act(t, a.id, { t: 'tirar' }, dice(1, 3)); E.act(t, a.id, { t: 'quiebra' }); assert.equal(t.props[7].o, b.id); assert.equal(t.players[1].cash, 1402 * K - 5500); assert.equal(E.actor(t), b.id); check(t); },
  'quiebra con la banca subasta todo'() { const s = game(3), a = s.players[0]; s.props[7] = { o: a.id, h: 0, m: true }; s.props[8] = { o: a.id, h: 0, m: false }; E.act(s, a.id, { t: 'quiebra' }); assert.equal(E.phase(s), 'subasta'); assert.equal(s.auction.prop, 7); for (let i = 0; i < 4; i++) E.act(s, E.actor(s), { t: 'pasar' }); assert.equal(E.phase(s), 'tirar'); assert.notEqual(E.actor(s), a.id); },
  'gana el último'() { const s = game(2), [a, b] = s.players; E.act(s, a.id, { t: 'quiebra' }); assert.equal(s.status, 'fin'); assert.equal(s.winner, b.id); },
  'huelga de alquileres'() { const s = game(2), [a, b] = s.players; s.props[4] = { o: b.id, h: 0, m: false }; a.pos = 14; E.act(s, a.id, { t: 'tirar' }, dice(1, 3)); assert.equal(E.phase(s), 'huelga'); no(() => E.act(s, a.id, { t: 'huelga', i: 1 })); E.act(s, a.id, { t: 'huelga', i: 4 }); assert.equal(E.phase(s), 'fin');
    E.act(s, a.id, { t: 'fin' }); s.turn = 0; a.pos = 0; s.main = 'tirar'; E.act(s, a.id, { t: 'tirar' }, dice(1, 3)); assert.equal(a.cash, 1400 * K); assert(!s.strikes[4]); },
  'tratos'() { const s = game(3), [a, b, c] = s.players; s.props[4] = { o: a.id, h: 0, m: true }; s.props[7] = { o: b.id, h: 0, m: false };
    no(() => E.act(s, a.id, { t: 'ofrecer', to: b.id, give: { props: [7] }, get: {} }), /ya no es/); no(() => E.act(s, a.id, { t: 'ofrecer', to: b.id, give: { cash: -5 }, get: {} }), /válido/); no(() => E.act(s, a.id, { t: 'ofrecer', to: a.id, give: { cash: 5 }, get: {} }));
    E.act(s, a.id, { t: 'ofrecer', to: b.id, give: { props: [4], cash: 10 * K }, get: { props: [7] } }); const id = s.trades[0].id; no(() => E.act(s, c.id, { t: 'aceptar', id }), /existe/); E.act(s, b.id, { t: 'aceptar', id });
    assert.equal(s.props[4].o, b.id); assert.equal(s.props[7].o, a.id); assert.equal(b.cash, 1410 * K - 4250); },
  'límite de rondas'() { const s = E.create('R'); E.addPlayer(s, 'A'); E.addPlayer(s, 'B', null, true); E.addPlayer(s, 'C', null, true); s.players[0].auto = true; E.act(s, s.host, { t: 'rondas', n: 15 }); E.act(s, s.host, { t: 'empezar' }, rng); let n = 0; while (s.status === 'playing' && n++ < 9000) { const m = E.bot(s, rng); E.act(s, m.id, m.a, rng); } assert.equal(s.status, 'fin'); assert(s.round <= 16); },
  'gobiernos: alquiler, obras, Ronda, impuestos y fianza'() { const s = game(2), [a, b] = s.players, G = k => { s.gob = { k, r: 1 }; };
    for (const i of [1, 3, 4, 5]) s.props[i] = { o: a.id, h: 0, m: false }; const R = {}; for (const k in E.GOBS) { G(k); R[k] = [E.rent(s, 4), E.rent(s, 5), E.houseCost(s, 'sur'), E.salary(s, a.id), E.salary(s, b.id), E.tax(s, E.BOARD[16]), E.fine(s)].map(x => x / K); }
    assert.deepEqual(R, { gestora: [12, 20, 45, 180, 180, 120, 60], social: [8, 20, 56, 180, 220, 120, 120], capital: [16, 30, 34, 220, 120, 60, 30], tecno: [12, 20, 45, 90, 90, 240, 60], bloqueo: [12, 20, 45, 180, 180, 120, 0] });
    for (const k in E.GOBS) { G(k); for (const c of E.BOARD) if (c.g) assert(E.houseCost(s, c.g) >= E.GROUPS[c.g].house / 2, 'construir y vender no da beneficio'); }
    G('bloqueo'); no(() => E.act(s, a.id, { t: 'construir', i: 1 }), /licencia/); G('capital'); E.act(s, a.id, { t: 'construir', i: 1 }); assert.equal(a.cash, 1366 * K); },
  'juzgado según quien gobierne'() { const s = game(2), [a, b] = s.players; s.props[4] = { o: b.id, h: 0, m: false }; b.jail = 1; b.pos = 6; s.gob = { k: 'social', r: 1 }; E.act(s, a.id, { t: 'tirar' }, dice(1, 3)); assert.equal(a.cash, 1400 * K);
    E.act(s, a.id, { t: 'fin' }); s.gob = { k: 'bloqueo', r: 1 }; no(() => E.act(s, b.id, { t: 'fianza' }), /fianzas/); b.jail = 3; E.act(s, b.id, { t: 'tirar' }, dice(1, 2)); assert.equal(b.jail, 0); assert.equal(b.cash, 1400 * K); assert.equal(b.pos, 9); },
  'urnas: votar, sobre y sobre pillado'() { const s = game(2), a = s.players[0]; a.pos = 18; E.act(s, a.id, { t: 'tirar' }, dice(1, 2)); assert.equal(E.phase(s), 'urnas'); no(() => E.act(s, a.id, { t: 'fin' })); no(() => E.act(s, a.id, { t: 'sobre', g: 'tecno' }), /Elige/); const m = structuredClone(s), v = structuredClone(s), P = structuredClone(s);
    E.act(s, a.id, { t: 'sobre', g: 'capital' }, () => .9); assert.equal(s.gob.k, 'capital'); assert.equal(a.cash, 1280 * K); assert.equal(E.phase(s), 'fin'); check(s);
    E.act(m, a.id, { t: 'sobre', g: 'social' }, () => .1); assert.equal(m.gob.k, 'gestora'); assert.equal(m.players[0].jail, 1); assert.equal(m.players[0].cash, 1280 * K); check(m);
    v.gob = { k: 'social', r: 1 }; no(() => E.act(v, a.id, { t: 'sobre', g: 'social' }), /ya gobierna/); P.players[0].cash = 5 * K; no(() => E.act(P, a.id, { t: 'sobre', g: 'social' }), /dinero/); },
  'elecciones al acabar la legislatura'() { const s = game(2); for (let k = 0; k < 9; k++) { s.turn = k % 2; s.main = 'fin'; E.act(s, s.players[k % 2].id, { t: 'fin' }); assert.equal(s.round, 1 + (k + 1 >> 1)); } s.turn = 1; s.main = 'fin'; s.decks.urnas = [2, 0, 1, 3, 4, 5, 6, 7]; E.act(s, s.players[1].id, { t: 'fin' }); assert.equal(s.round, 6); assert.equal(s.gob.k, 'capital'); assert.equal(s.gob.r, 6); assert.equal(s.card.p, null); assert.equal(E.phase(s), 'tirar'); check(s); },
  'partida guardada antes de los gobiernos'() { const s = game(2), a = s.players[0]; delete s.gob; delete s.decks.urnas; s.decks.burofax = s.decks.burofax.filter(n => n < 12 && n !== 3); s.decks.pelotazo = s.decks.pelotazo.filter(n => n < 12); s.players[1].cards = ['burofax']; assert.equal(E.gob(s).c, 'En funciones'); E.act(s, a.id, { t: 'tirar' }, dice(1, 3)); check(s); assert.equal(s.decks.urnas.length, 8); },
  'todas las cartas'() { for (const d in E.CARDS) E.CARDS[d].forEach((k, n) => { const s = game(4), a = s.players[0]; s.decks[d] = [n, ...s.decks[d].filter(x => x !== n)]; const sq = E.BOARD.findIndex(c => c.t === d); a.pos = (sq - 3 + 36) % 36; E.act(s, a.id, { t: 'tirar' }, dice(1, 2)); if (d === 'urnas') { assert.equal(E.phase(s), 'urnas'); E.act(s, a.id, { t: 'votar' }, dice(1)); } assert(s.card && s.card.h && s.card.e && s.card.ef); check(s); if (k.gob) assert(k.gob === 'censura' ? s.gob.k !== 'gestora' : s.gob.k === k.gob); if (k.keep) assert.deepEqual(a.cards, [d]); if (k.each) assert.equal(s.players[1].cash, 1400 * K - k.each * K); }); }
};
for (const n in T) { T[n](); console.log('  ok  ' + n); }

// Partidas completas de bots, comprobando las cuentas tras cada jugada
let done = 0, moves = 0, rounds = [];
for (let g = 0; g < 400; g++) {
  const n = 2 + g % 7, s = E.create('B'); for (let i = 0; i < n; i++) E.addPlayer(s, 'B' + i, null, true);
  s.host = s.players[0].id; E.act(s, s.host, { t: 'empezar' }, rng);
  let k = 0; while (s.status === 'playing' && k++ < 15000) { const m = E.bot(s, rng); assert(m, 'bot atascado en ' + E.phase(s)); E.act(s, m.id, m.a, rng); check(s); }
  moves += k; if (s.status === 'fin') { done++; rounds.push(s.round); }
}
rounds.sort((a, b) => a - b);
console.log(`  ok  400 partidas de bots, ${moves} jugadas, ${done} terminadas, mediana ${rounds[rounds.length >> 1]} rondas`);

// Jugadas al azar, legales o no: nunca debe romperse ni dejar un estado incoherente
const kinds = ['tirar', 'fianza', 'carta', 'comprar', 'subastar', 'pujar', 'pasar', 'huelga', 'votar', 'sobre', 'construir', 'vender', 'vendergrupo', 'hipotecar', 'levantar', 'fin', 'ofrecer', 'aceptar', 'rechazar', 'quiebra', '__proto__', 'constructor', ''];
const junk = [undefined, null, -1, 1.5, NaN, 'x', {}, [], 99, 1e12], r = n => Math.floor(rng() * n);
let legal = 0, bad = 0;
for (let g = 0; g < 60; g++) {
  let s = game(2 + g % 7);
  for (let k = 0; k < 4000 && s.status === 'playing'; k++) {
    const v = () => rng() < .15 ? junk[r(junk.length)] : r(36), side = () => ({ cash: rng() < .2 ? junk[r(10)] : r(100) * K, cards: rng() < .1 ? 1 : 0, props: E.OWNABLE.filter(() => rng() < .06) });
    const t = rng() < .03 && k < 3000 ? 'tirar' : kinds[r(kinds.length)]; if (t === 'quiebra' && rng() < .9) continue;
    const who = rng() < .7 ? E.actor(s) : s.players[r(s.players.length)].id, c = structuredClone(s);
    try { E.act(c, who, { t, i: v(), g: ['social', 'capital', 'tecno', 'x'][r(4)], n: rng() < .2 ? junk[r(10)] : (s.auction ? s.auction.bid : 0) + r(20) * 5 * K, id: rng() < .8 && s.trades[0] ? s.trades[0].id : v(), to: s.players[r(s.players.length)].id, give: side(), get: side() }, rng); s = c; legal++; check(s); }
    catch (e) { if (!e.game) throw e; bad++; }
  }
}
console.log(`  ok  jugadas al azar: ${legal} legales, ${bad} rechazadas, ninguna rompe la partida`);
