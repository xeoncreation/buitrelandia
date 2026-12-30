/* Buitrelandia - motor de reglas. Funciona igual en el servidor y en el navegador. Licencia MIT. */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make();
  else root.Engine = make();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const K = 1000;
  const CFG = { start: 1400 * K, salary: 180 * K, fine: 60 * K, houses: 30, hotels: 10, maxPlayers: 8, minBid: 10 * K, step: 5 * K };
  const TOKENS = ['caca', 'derretido', 'buitre', 'corazon', 'rata', 'pasta', 'maleta', 'grua'];
  const GROUPS = {
    sur: { name: 'Periferia sur', color: '#17a398', house: 45 * K },
    obrero: { name: 'Barrios obreros', color: '#7d9f1c', house: 60 * K },
    ensanche: { name: 'Nuevos objetivos', color: '#8a5bd6', house: 90 * K },
    castizo: { name: 'Centro castizo', color: '#f0633f', house: 110 * K },
    moderno: { name: 'Centro moderno', color: '#d92f82', house: 140 * K },
    clasico: { name: 'De toda la vida', color: '#2f7de1', house: 170 * K },
    oro: { name: 'Milla de los fondos', color: '#1f1c2b', house: 200 * K }
  };
  const MULT = [0.07, 0.35, 1, 2.4, 3.2, 4];
  const B = (name, g, price) => ({
    t: 'barrio', name, g, price: price * K,
    rent: MULT.map((m, i) => Math.round(price * (g === 'oro' && i === 0 ? 0.1 : m)) * K)
  });
  const TR = name => ({ t: 'nudo', name, price: 180 * K });
  const SV = name => ({ t: 'negocio', name, price: 140 * K });
  const BOARD = [
    { t: 'salida', name: 'Ronda de inversión' },
    B('Orcasitas', 'sur', 70), { t: 'burofax', name: 'Burofax' }, B('San Cristóbal', 'sur', 70), B('Entrevías', 'sur', 85),
    TR('Méndez Álvaro'),
    { t: 'juzgado', name: 'Juzgado' },
    B('Usera', 'obrero', 110), B('Vallecas', 'obrero', 110), SV('Portal de anuncios'), B('Carabanchel', 'obrero', 125),
    { t: 'pelotazo', name: 'Pelotazo' },
    B('Tetuán', 'ensanche', 150), B('Ventas', 'ensanche', 150), TR('Avenida de América'), B('Prosperidad', 'ensanche', 170),
    { t: 'pago', name: 'Derrama', amount: 120 * K },
    B('Embajadores', 'castizo', 190),
    { t: 'asamblea', name: 'Asamblea vecinal' },
    B('La Latina', 'castizo', 190), B('Lavapiés', 'castizo', 210), { t: 'burofax', name: 'Burofax' }, B('Conde Duque', 'moderno', 230),
    TR('Moncloa'),
    { t: 'inspeccion', name: 'Inspección' },
    B('Malasaña', 'moderno', 230), B('Chueca', 'moderno', 250), SV('Pisos por noches'), B('Argüelles', 'clasico', 280),
    { t: 'pelotazo', name: 'Pelotazo' },
    B('Retiro', 'clasico', 280), B('Chamberí', 'clasico', 310), TR('Plaza de Castilla'), B('El Viso', 'oro', 360),
    { t: 'pago', name: 'Plusvalía', amount: 90 * K },
    B('Salamanca', 'oro', 420)
  ];
  const N = BOARD.length, JAIL = 6;
  const NUDO = [20 * K, 50 * K, 110 * K, 220 * K];
  const OWNABLE = BOARD.map((c, i) => (c.price ? i : -1)).filter(i => i >= 0);
  const groupOf = i => {
    const c = BOARD[i];
    return OWNABLE.filter(j => c.t === 'barrio' ? BOARD[j].g === c.g : BOARD[j].t === c.t);
  };
  const CARDS = {
    burofax: [
      { x: 'Una vecina de 84 años te gana el juicio. Pagas las costas.', cash: -60 },
      { x: 'Un banco te vende un lote de pisos con los inquilinos dentro. Te hacen rebaja.', cash: 100 },
      { x: 'Aparece tu sociedad en un paraíso fiscal. Directo al juzgado.', jail: 1 },
      { x: 'Tu abogada encuentra una coma mal puesta en la ley. Guarda esta carta: te saca gratis del juzgado.', keep: 1 },
      { x: 'Inspección de edificios: 25.000 € por cada casa y 100.000 € por cada hotel.', rep: [25, 100] },
      { x: 'Das una charla sobre "emprender". Cada rival te paga 20.000 € para que termines.', each: 20 },
      { x: 'Te reclaman las fianzas que se te olvidó devolver.', cash: -40 },
      { x: 'Te confunden con una ONG y te conceden una subvención.', cash: 80 },
      { x: 'Tus inversores te llaman a capítulo. Vuelve a la Ronda de inversión y cobra.', go: 0 },
      { x: 'Te has dejado las llaves dentro. Retrocede 3 casillas.', back: 3 },
      { x: 'La declaración te sale a devolver. Ni tú te lo explicas.', cash: 30 },
      { x: 'Pancartas en los balcones: tu barrio más rentable se declara en huelga de alquileres.', strike: 1 }
    ],
    pelotazo: [
      { x: 'Cóctel de inversores en Salamanca. Ve hasta allí con tu mejor corbata.', go: 35 },
      { x: 'Sale un vídeo viral: "Lavapiés auténtico". Corre antes de que deje de serlo.', go: 20 },
      { x: 'Te mueves en transporte público, para variar. Ve al siguiente nudo de transporte; si es de un rival, pagas el doble.', nudo: 1 },
      { x: 'Vendes un trastero de 4 m² como "loft con carácter".', cash: 150 },
      { x: 'Alquilas un balcón por horas. Hay cola.', cash: 50 },
      { x: 'La prensa publica tus correos. Contratas a un experto en reputación.', cash: -50 },
      { x: 'Inauguras oficina con canapés. Paga 15.000 € a cada rival para que venga.', each: -15 },
      { x: 'Tienes un primo que conoce a alguien. Guarda esta carta: te saca gratis del juzgado.', keep: 1 },
      { x: 'Reforma exprés de pladur: 15.000 € por cada casa y 60.000 € por cada hotel.', rep: [15, 60] },
      { x: 'Abres en Malasaña una cafetería que solo sirve tostadas. Ve hasta allí.', go: 25 },
      { x: 'Te graban en un reservado repartiendo sobres. Directo al juzgado.', jail: 1 },
      { x: 'Te nombran consejero de algo. No hace falta ir.', cash: 100 }
    ]
  };

  const err = m => { const e = new Error(m); e.game = true; throw e; };
  const ok = (c, m) => { if (!c) err(m); };
  const eur = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ' €';
  const shuffle = (a, rng) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const P = (s, id) => s.players.find(p => p.id === id);
  const cur = s => s.players[s.turn];
  const alive = s => s.players.filter(p => !p.out);
  const say = (s, m) => { s.log.push(m); if (s.log.length > 80) s.log.splice(0, s.log.length - 80); };
  const phase = s => s.status !== 'playing' ? s.status : s.debts.length ? 'deuda' : s.auction ? 'subasta' : s.main;
  /** Quién tiene que mover ahora mismo. */
  const actor = s => ({ deuda: () => s.debts[0].from, subasta: () => s.auction.order[s.auction.i] }[phase(s)] || (() => s.status === 'playing' ? cur(s).id : null))();

  function create(code) {
    return { v: 1, code, status: 'lobby', host: null, nextId: 1, opts: { rounds: 0 }, players: [], props: {}, strikes: {}, turn: 0, round: 1, main: 'tirar',
      dice: null, doubles: 0, again: false, moveAfter: 0, debts: [], auction: null, queue: [], trades: [], nextTrade: 1, decks: {}, card: null,
      houses: CFG.houses, hotels: CFG.hotels, log: [], fx: [], seq: 0, winner: null };
  }
  function addPlayer(s, name, token, bot) {
    ok(s.status === 'lobby', 'La partida ya ha empezado.');
    ok(s.players.length < CFG.maxPlayers, 'La sala está llena (máximo 8).');
    name = String(name == null ? '' : name).replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 14);
    ok(name, 'Escribe un nombre.');
    ok(!s.players.some(p => p.name.toLowerCase() === name.toLowerCase()), 'Ese nombre ya está cogido en la sala.');
    const free = TOKENS.filter(t => !s.players.some(p => p.token === t));
    if (!free.includes(token)) token = free[0];
    const p = { id: 'j' + s.nextId++, name, token, cash: CFG.start, pos: 0, jail: 0, cards: [], out: false, bot: !!bot, auto: false };
    s.players.push(p);
    if (!s.host && !bot) s.host = p.id;
    s.seq++;
    return p;
  }

  const owns = (s, id) => OWNABLE.filter(i => s.props[i] && s.props[i].o === id);
  const fullGroup = (s, i) => { const o = s.props[i]; return !!o && groupOf(i).every(j => s.props[j] && s.props[j].o === o.o); };
  function rent(s, i, sum) {
    const c = BOARD[i], q = s.props[i];
    if (!q || q.m) return 0;
    if (c.t === 'nudo') return NUDO[groupOf(i).filter(j => s.props[j] && s.props[j].o === q.o).length - 1];
    if (c.t === 'negocio') return (sum || 7) * (fullGroup(s, i) ? 12 : 5) * K;
    return q.h ? c.rent[q.h] : c.rent[0] * (fullGroup(s, i) ? 2 : 1);
  }
  const worth = (s, id) => P(s, id).cash + owns(s, id).reduce((a, i) => {
    const q = s.props[i], c = BOARD[i];
    return a + (q.m ? c.price / 2 : c.price) + (q.h ? q.h * GROUPS[c.g].house : 0);
  }, 0);
  const unmortgageCost = i => Math.round(BOARD[i].price / 2 * 1.1);

  /* Comprobaciones: devuelven un texto con el motivo, o '' si se puede. */
  function whyNotBuild(s, id, i) {
    const c = BOARD[i], q = s.props[i];
    if (!c || c.t !== 'barrio' || !q || q.o !== id) return 'Ese barrio no es tuyo.';
    if (!fullGroup(s, i)) return 'Necesitas todos los barrios del grupo.';
    const g = groupOf(i);
    if (g.some(j => s.props[j].m)) return 'Hay barrios hipotecados en el grupo.';
    if (q.h >= 5) return 'Ya tiene hotel.';
    if (g.some(j => s.props[j].h < q.h)) return 'Construye de forma equilibrada: primero en los que tienen menos.';
    if (q.h === 4 ? s.hotels < 1 : s.houses < 1) return q.h === 4 ? 'No quedan hoteles.' : 'No quedan casas.';
    if (P(s, id).cash < GROUPS[c.g].house) return 'No tienes dinero suficiente.';
    return '';
  }
  function whyNotSell(s, id, i) {
    const q = s.props[i];
    if (!q || q.o !== id || !q.h) return 'Ahí no tienes edificios.';
    if (groupOf(i).some(j => s.props[j].h > q.h)) return 'Vende de forma equilibrada: primero en los que tienen más.';
    if (q.h === 5 && s.houses < 4) return 'No quedan casas para sustituir el hotel. Vende todo el grupo.';
    return '';
  }
  function whyNotMortgage(s, id, i) {
    const q = s.props[i];
    if (!q || q.o !== id) return 'No es tuyo.';
    if (q.m) return 'Ya está hipotecado.';
    if (BOARD[i].t === 'barrio' && groupOf(i).some(j => s.props[j] && s.props[j].h)) return 'Vende antes los edificios del grupo.';
    return '';
  }

  function charge(s, from, to, amount, why) { if (amount > 0) s.debts.push({ from, to: to || null, amount, why }); }
  function toJail(s, p) {
    s.fx.push({ t: 'jail', p: p.id });
    p.pos = JAIL; p.jail = 1; s.again = false; s.main = 'fin';
    say(s, p.name + ' acaba en el juzgado.');
  }
  const afterMove = s => { s.main = s.again && !cur(s).jail ? 'tirar' : 'fin'; };
  function moveTo(s, p, to, opt) {
    const from = p.pos;
    s.fx.push({ t: 'move', p: p.id, from, to, back: !!opt.back });
    p.pos = to;
    if (!opt.back && to <= from) { p.cash += CFG.salary; say(s, p.name + ' pasa por la Ronda de inversión y cobra ' + eur(CFG.salary) + '.'); }
    land(s, p, opt);
  }
  function land(s, p, opt) {
    const i = p.pos, c = BOARD[i];
    afterMove(s);
    if (c.price) {
      const q = s.props[i];
      if (!q) { s.main = 'comprar'; return; }
      if (q.o === p.id || q.m) return;
      if (s.strikes[i]) { delete s.strikes[i]; say(s, 'Huelga de alquileres en ' + c.name + ': ' + p.name + ' no paga.'); return; }
      charge(s, p.id, q.o, rent(s, i, opt.sum) * (opt.double ? 2 : 1), 'el alquiler de ' + c.name);
    } else if (c.t === 'pago') charge(s, p.id, null, c.amount, c.name);
    else if (c.t === 'inspeccion') toJail(s, p);
    else if (c.t === 'asamblea') { if (strikable(s, p.id).length) s.main = 'huelga'; }
    else if (c.t === 'burofax' || c.t === 'pelotazo') drawCard(s, p, c.t, opt);
  }
  const strikable = (s, id) => OWNABLE.filter(i => s.props[i] && s.props[i].o !== id && !s.props[i].m && !s.strikes[i]);
  function drawCard(s, p, deck, opt) {
    const n = s.decks[deck].shift(), k = CARDS[deck][n];
    if (!k.keep) s.decks[deck].push(n);
    s.card = { deck, x: k.x, p: p.id };
    s.fx.push({ t: 'card', deck, x: k.x, p: p.id });
    say(s, p.name + ' saca ' + (deck === 'burofax' ? 'un burofax' : 'un pelotazo') + ': ' + k.x);
    if (k.cash > 0) p.cash += k.cash * K;
    if (k.cash < 0) charge(s, p.id, null, -k.cash * K, 'la carta');
    if (k.keep) p.cards.push(deck);
    if (k.jail) toJail(s, p);
    if (k.rep) {
      let t = 0;
      owns(s, p.id).forEach(i => { const h = s.props[i].h; t += h === 5 ? k.rep[1] : h * k.rep[0]; });
      charge(s, p.id, null, t * K, 'las obras');
    }
    if (k.each) alive(s).filter(o => o !== p).forEach(o => k.each > 0 ? charge(s, o.id, p.id, k.each * K, 'la carta') : charge(s, p.id, o.id, -k.each * K, 'la carta'));
    if (k.strike) {
      const best = owns(s, p.id).filter(i => !s.props[i].m && !s.strikes[i]).sort((a, b) => rent(s, b) - rent(s, a))[0];
      if (best !== undefined) { s.strikes[best] = 1; say(s, 'Huelga de alquileres en ' + BOARD[best].name + '.'); }
    }
    if (k.go !== undefined) moveTo(s, p, k.go, { sum: opt.sum });
    if (k.back) moveTo(s, p, (p.pos - k.back + N) % N, { sum: opt.sum, back: true });
    if (k.nudo) { let j = p.pos; do j = (j + 1) % N; while (BOARD[j].t !== 'nudo'); moveTo(s, p, j, { sum: opt.sum, double: true }); }
  }

  function startAuction(s, i) {
    const a = alive(s), at = Math.max(0, a.findIndex(p => p.id === cur(s).id));
    s.auction = { prop: i, bid: 0, high: null, order: a.slice(at).concat(a.slice(0, at)).map(p => p.id), i: 0 };
    say(s, 'Sale a subasta ' + BOARD[i].name + '.');
  }
  function checkAuction(s) {
    const a = s.auction;
    if (a.order.length > 1 || (a.order.length === 1 && a.high !== a.order[0])) { if (a.i >= a.order.length) a.i = 0; return; }
    s.auction = null;
    if (a.high) {
      const p = P(s, a.high);
      p.cash -= a.bid; s.props[a.prop] = { o: p.id, h: 0, m: false };
      say(s, p.name + ' gana la subasta de ' + BOARD[a.prop].name + ' por ' + eur(a.bid) + '.');
    } else say(s, 'Nadie puja por ' + BOARD[a.prop].name + '.');
  }
  function finish(s, p, why) { s.status = 'fin'; s.winner = p.id; s.debts = []; s.auction = null; s.queue = []; s.trades = []; say(s, why); }
  function nextTurn(s) {
    do { s.turn++; if (s.turn >= s.players.length) { s.turn = 0; s.round++; } } while (cur(s).out);
    if (s.opts.rounds && s.round > s.opts.rounds) {
      const w = alive(s).sort((a, b) => worth(s, b.id) - worth(s, a.id))[0];
      return finish(s, w, 'Se acaban las rondas. ' + w.name + ' gana con un patrimonio de ' + eur(worth(s, w.id)) + '.');
    }
    s.main = 'tirar'; s.doubles = 0; s.again = false; s.moveAfter = 0; s.card = null;
  }
  /** Resuelve todo lo automático: cobros, subastas en cola, turnos de eliminados. */
  function settle(s) {
    for (;;) {
      if (s.status !== 'playing') return;
      const left = alive(s);
      if (left.length === 1) return finish(s, left[0], left[0].name + ' se queda con Madrid. Fin de la partida.');
      if (s.debts.length) {
        const d = s.debts[0], p = P(s, d.from), to = d.to && P(s, d.to);
        if (p.out || (d.to && to.out)) { s.debts.shift(); continue; }
        if (p.cash < d.amount) return;
        p.cash -= d.amount; if (to) to.cash += d.amount;
        s.fx.push({ t: 'pay', from: d.from, to: d.to, n: d.amount });
        say(s, p.name + ' paga ' + eur(d.amount) + (to ? ' a ' + to.name : '') + ' por ' + d.why + '.');
        s.debts.shift(); continue;
      }
      if (s.auction) return;
      if (s.queue.length) { startAuction(s, s.queue.shift()); return; }
      if (cur(s).out) { nextTurn(s); continue; }
      if (s.moveAfter) { const n = s.moveAfter; s.moveAfter = 0; moveTo(s, cur(s), (cur(s).pos + n) % N, { sum: n }); continue; }
      return;
    }
  }
  function returnCard(s, p) { const d = p.cards.shift(); s.decks[d].push(CARDS[d].findIndex(k => k.keep)); }
  function razeGroup(s, i) {
    let got = 0;
    groupOf(i).forEach(j => { const q = s.props[j]; if (!q || !q.h) return;
      got += q.h * GROUPS[BOARD[j].g].house / 2; if (q.h === 5) s.hotels++; else s.houses += q.h; q.h = 0; });
    return got;
  }
  function bankrupt(s, p) {
    const d = s.debts[0], to = d && d.from === p.id && d.to ? P(s, d.to) : null;
    const mine = owns(s, p.id);
    mine.forEach(i => { if (s.props[i].h) p.cash += razeGroup(s, i); });
    p.out = true;
    say(s, p.name + ' quiebra' + (to ? ' y ' + to.name + ' se queda con todo.' : '. Sus bienes salen a subasta.'));
    s.debts = s.debts.filter(x => x.from !== p.id && x.to !== p.id);
    if (to) {
      to.cash += p.cash; to.cards.push(...p.cards); p.cards = [];
      mine.forEach(i => { s.props[i].o = to.id; if (s.props[i].m) charge(s, to.id, null, Math.round(BOARD[i].price * 0.05), 'los intereses de ' + BOARD[i].name); });
    } else {
      while (p.cards.length) returnCard(s, p);
      mine.forEach(i => { delete s.props[i]; delete s.strikes[i]; s.queue.push(i); });
    }
    p.cash = 0;
    s.trades = s.trades.filter(t => t.from !== p.id && t.to !== p.id);
    if (cur(s) === p) { s.moveAfter = 0; s.main = 'fin'; }
  }

  const isAmount = n => Number.isInteger(n) && n >= 0 && n <= 1e9;
  function cleanSide(x) {
    x = x && typeof x === 'object' ? x : {};
    const props = Array.isArray(x.props) ? [...new Set(x.props)] : [];
    ok(isAmount(x.cash || 0) && isAmount(x.cards || 0) && props.length <= OWNABLE.length && props.every(i => OWNABLE.includes(i)), 'Trato no válido.');
    return { cash: x.cash || 0, cards: x.cards || 0, props };
  }
  function whyNotTrade(s, t) {
    for (const [id, side] of [[t.from, t.give], [t.to, t.get]]) {
      const p = P(s, id);
      if (!p || p.out) return 'Ese jugador ya no está.';
      if (p.cash < side.cash) return p.name + ' no tiene tanto dinero.';
      if (p.cards.length < side.cards) return p.name + ' no tiene esa carta.';
      for (const i of side.props) {
        if (!s.props[i] || s.props[i].o !== id) return BOARD[i].name + ' ya no es de ' + p.name + '.';
        if (BOARD[i].t === 'barrio' && groupOf(i).some(j => s.props[j] && s.props[j].h)) return 'Hay edificios en el grupo de ' + BOARD[i].name + '. Véndelos antes.';
      }
    }
    return '';
  }

  const LOBBY = {
    bot(s, p, a, rng) {
      ok(p.id === s.host, 'Solo quien creó la sala puede hacerlo.');
      const names = ['Fondo Carroña', 'Don Desahucio', 'Ladrillo SL', 'Tita Plusvalía', 'Míster Fianza', 'La Casera', 'Pladur Capital'].filter(n => !s.players.some(q => q.name === n));
      const free = TOKENS.filter(t => !s.players.some(q => q.token === t));
      addPlayer(s, names[Math.floor(rng() * names.length)], free[Math.floor(rng() * free.length)], true);
    },
    echar(s, p, a) {
      ok(p.id === s.host || a.id === p.id, 'Solo quien creó la sala puede hacerlo.');
      ok(P(s, a.id), 'Ese jugador no está.');
      s.players = s.players.filter(q => q.id !== a.id);
      if (a.id === s.host) { const h = s.players.find(q => !q.bot); s.host = h ? h.id : null; }
    },
    ficha(s, p, a) {
      ok(TOKENS.includes(a.token), 'Ficha no válida.');
      ok(!s.players.some(q => q !== p && q.token === a.token), 'Esa ficha ya está cogida.');
      p.token = a.token;
    },
    rondas(s, p, a) {
      ok(p.id === s.host, 'Solo quien creó la sala puede hacerlo.');
      ok([0, 15, 25, 40].includes(a.n), 'Opción no válida.');
      s.opts.rounds = a.n;
    },
    empezar(s, p, a, rng) {
      ok(p.id === s.host, 'Solo quien creó la sala puede empezar.');
      ok(s.players.length >= 2, 'Hacen falta al menos 2 jugadores.');
      shuffle(s.players, rng);
      for (const d in CARDS) s.decks[d] = shuffle(CARDS[d].map((_, i) => i), rng);
      s.status = 'playing';
      say(s, 'Empieza la partida. Abre el juego ' + cur(s).name + '.');
    }
  };
  const myTurn = (s, p, ph) => { ok(cur(s) === p, 'No es tu turno.'); ok(ph.includes(phase(s)), 'Ahora no puedes hacer eso.'); };
  // Gestionar bienes: en tu turno, o cuando debes dinero.
  const manage = (s, p) => ok((phase(s) === 'deuda' && s.debts[0].from === p.id) || (cur(s) === p && ['tirar', 'fin', 'comprar'].includes(phase(s))), 'Solo puedes hacerlo en tu turno.');
  const GAME = {
    tirar(s, p, a, rng) {
      myTurn(s, p, ['tirar']);
      const d = [1 + Math.floor(rng() * 6), 1 + Math.floor(rng() * 6)], sum = d[0] + d[1], dbl = d[0] === d[1];
      s.dice = d; s.card = null; s.again = false;
      s.fx.push({ t: 'dice', d, p: p.id });
      say(s, p.name + ' saca ' + d[0] + ' y ' + d[1] + '.');
      if (p.jail) {
        if (dbl) { p.jail = 0; say(s, p.name + ' sale del juzgado con dobles.'); }
        else if (p.jail >= 3) { p.jail = 0; charge(s, p.id, null, CFG.fine, 'la fianza'); s.main = 'fin'; s.moveAfter = sum; return; }
        else { p.jail++; s.main = 'fin'; return; }
      } else if (dbl) {
        s.doubles++;
        if (s.doubles === 3) { say(s, 'Tres dobles seguidos: muy sospechoso.'); return toJail(s, p); }
        s.again = true;
      }
      moveTo(s, p, (p.pos + sum) % N, { sum });
    },
    fianza(s, p) {
      myTurn(s, p, ['tirar']); ok(p.jail, 'No estás en el juzgado.'); ok(p.cash >= CFG.fine, 'No tienes dinero suficiente.');
      p.cash -= CFG.fine; p.jail = 0; say(s, p.name + ' paga la fianza de ' + eur(CFG.fine) + '.');
    },
    carta(s, p) {
      myTurn(s, p, ['tirar']); ok(p.jail, 'No estás en el juzgado.'); ok(p.cards.length, 'No tienes esa carta.');
      returnCard(s, p); p.jail = 0; say(s, p.name + ' usa su carta y sale del juzgado.');
    },
    comprar(s, p) {
      myTurn(s, p, ['comprar']);
      const c = BOARD[p.pos]; ok(p.cash >= c.price, 'No tienes dinero suficiente.');
      p.cash -= c.price; s.props[p.pos] = { o: p.id, h: 0, m: false };
      say(s, p.name + ' compra ' + c.name + ' por ' + eur(c.price) + '.');
      afterMove(s);
    },
    subastar(s, p) { myTurn(s, p, ['comprar']); afterMove(s); s.queue.push(p.pos); },
    pujar(s, p, a) {
      ok(phase(s) === 'subasta' && actor(s) === p.id, 'No te toca pujar.');
      ok(isAmount(a.n) && a.n % K === 0, 'Puja no válida.');
      ok(a.n >= (s.auction.bid ? s.auction.bid + CFG.step : CFG.minBid), 'Tienes que subir la puja al menos ' + eur(CFG.step) + '.');
      ok(a.n <= p.cash, 'No tienes dinero suficiente.');
      s.auction.bid = a.n; s.auction.high = p.id; s.auction.i++;
      say(s, p.name + ' puja ' + eur(a.n) + '.');
      checkAuction(s);
    },
    pasar(s, p) {
      ok(phase(s) === 'subasta' && actor(s) === p.id, 'No te toca pujar.');
      s.auction.order.splice(s.auction.i, 1);
      checkAuction(s);
    },
    huelga(s, p, a) {
      myTurn(s, p, ['huelga']); ok(strikable(s, p.id).includes(a.i), 'Elige un bien de un rival.');
      s.strikes[a.i] = 1; say(s, p.name + ' monta una huelga de alquileres en ' + BOARD[a.i].name + ': el próximo que caiga no paga.');
      afterMove(s);
    },
    construir(s, p, a) {
      myTurn(s, p, ['tirar', 'fin']);
      const w = whyNotBuild(s, p.id, a.i); ok(!w, w);
      const q = s.props[a.i]; p.cash -= GROUPS[BOARD[a.i].g].house; q.h++;
      if (q.h === 5) { s.hotels--; s.houses += 4; } else s.houses--;
      s.obras = (s.obras || 0) + 1; s.fx.push({ t: 'build', i: a.i, p: p.id, n: s.obras });
      say(s, p.name + ' construye ' + (q.h === 5 ? 'un hotel' : 'una casa') + ' en ' + BOARD[a.i].name + '.');
    },
    vender(s, p, a) {
      manage(s, p);
      const w = whyNotSell(s, p.id, a.i); ok(!w, w);
      const q = s.props[a.i]; p.cash += GROUPS[BOARD[a.i].g].house / 2;
      if (q.h === 5) { s.hotels++; s.houses -= 4; } else s.houses++;
      q.h--; say(s, p.name + ' vende un edificio en ' + BOARD[a.i].name + '.');
    },
    vendergrupo(s, p, a) {
      manage(s, p);
      const q = s.props[a.i]; ok(q && q.o === p.id && BOARD[a.i].t === 'barrio' && groupOf(a.i).some(j => s.props[j] && s.props[j].h), 'Ahí no tienes edificios.');
      p.cash += razeGroup(s, a.i); say(s, p.name + ' vende todos los edificios de ' + GROUPS[BOARD[a.i].g].name + '.');
    },
    hipotecar(s, p, a) {
      manage(s, p);
      const w = whyNotMortgage(s, p.id, a.i); ok(!w, w);
      s.props[a.i].m = true; p.cash += BOARD[a.i].price / 2; delete s.strikes[a.i];
      say(s, p.name + ' hipoteca ' + BOARD[a.i].name + '.');
    },
    levantar(s, p, a) {
      myTurn(s, p, ['tirar', 'fin']);
      const q = s.props[a.i]; ok(q && q.o === p.id && q.m, 'No tienes esa hipoteca.');
      ok(p.cash >= unmortgageCost(a.i), 'No tienes dinero suficiente.');
      p.cash -= unmortgageCost(a.i); q.m = false; say(s, p.name + ' levanta la hipoteca de ' + BOARD[a.i].name + '.');
    },
    fin(s, p) { myTurn(s, p, ['fin']); nextTurn(s); },
    ofrecer(s, p, a) {
      ok(phase(s) !== 'subasta', 'Espera a que acabe la subasta.');
      const t = { id: s.nextTrade, from: p.id, to: a.to, give: cleanSide(a.give), get: cleanSide(a.get) };
      ok(a.to !== p.id && P(s, a.to), 'Elige con quién negociar.');
      const n = x => x.cash + x.cards + x.props.length;
      ok(n(t.give) + n(t.get) > 0, 'El trato está vacío.');
      const w = whyNotTrade(s, t); ok(!w, w);
      s.nextTrade++; s.trades = s.trades.filter(x => x.from !== p.id); s.trades.push(t);
      say(s, p.name + ' propone un trato a ' + P(s, a.to).name + '.');
    },
    aceptar(s, p, a) {
      ok(phase(s) !== 'subasta', 'Espera a que acabe la subasta.');
      const t = s.trades.find(x => x.id === a.id); ok(t && t.to === p.id, 'Ese trato ya no existe.');
      const w = whyNotTrade(s, t); if (w) { s.trades = s.trades.filter(x => x !== t); say(s, 'Un trato se cancela: ' + w); return; }
      const o = P(s, t.from);
      const pass = (x, from, to) => {
        from.cash -= x.cash; to.cash += x.cash;
        to.cards.push(...from.cards.splice(0, x.cards));
        x.props.forEach(i => { s.props[i].o = to.id; if (s.props[i].m) charge(s, to.id, null, Math.round(BOARD[i].price * 0.05), 'los intereses de ' + BOARD[i].name); });
      };
      pass(t.give, o, p); pass(t.get, p, o);
      s.trades = s.trades.filter(x => x !== t);
      say(s, o.name + ' y ' + p.name + ' cierran un trato.');
    },
    rechazar(s, p, a) {
      const t = s.trades.find(x => x.id === a.id); ok(t && (t.to === p.id || t.from === p.id), 'Ese trato ya no existe.');
      s.trades = s.trades.filter(x => x !== t);
      say(s, t.to === p.id ? p.name + ' rechaza el trato de ' + P(s, t.from).name + '.' : p.name + ' retira su oferta.');
    },
    quiebra(s, p) {
      ok(!s.auction, 'Espera a que acabe la subasta.');
      ok(!s.debts.length || s.debts[0].from === p.id, 'Espera a que se resuelva la deuda.');
      bankrupt(s, p);
    }
  };
  /** Aplica una jugada. Modifica s; lanza un error con .game=true si no es legal. */
  function act(s, id, a, rng) {
    rng = rng || Math.random;
    const p = P(s, id);
    ok(p, 'No estás en esta partida.'); ok(a && typeof a === 'object' && typeof a.t === 'string', 'Jugada no válida.');
    const set = s.status === 'lobby' ? LOBBY : s.status === 'playing' ? GAME : {};
    ok(Object.prototype.hasOwnProperty.call(set, a.t), 'Ahora no puedes hacer eso.');
    ok(!p.out, 'Ya estás fuera de la partida.');
    s.fx = [];
    set[a.t](s, p, a, rng);
    settle(s);
    s.seq++;
    return s;
  }

  /* ---------- Bots ---------- */
  function value(s, id, i) { // cuánto vale un bien para un jugador
    const c = BOARD[i], g = groupOf(i), mine = g.filter(j => j !== i && s.props[j] && s.props[j].o === id).length;
    if (c.t === 'barrio') return c.price * (mine === g.length - 1 ? 2 : 1 + 0.15 * mine);
    return c.price * (1 + 0.15 * mine);
  }
  /** Devuelve {id, a} con la siguiente jugada de un bot (o de alguien en automático), o null. */
  function bot(s, rng) {
    rng = rng || Math.random;
    if (s.status !== 'playing') return null;
    const isBot = id => { const p = P(s, id); return p && !p.out && (p.bot || p.auto); };
    if (!s.auction) for (const t of s.trades) if (isBot(t.to)) {
      const total = (x, id) => x.cash + x.cards * 40 * K + x.props.reduce((n, i) => n + value(s, id, i) * (s.props[i] && s.props[i].m ? 0.5 : 1), 0);
      return { id: t.to, a: { t: total(t.give, t.to) > total(t.get, t.to) * 1.1 ? 'aceptar' : 'rechazar', id: t.id } };
    }
    const id = actor(s); if (!isBot(id)) return null;
    const p = P(s, id), mine = owns(s, id), go = (t, x) => ({ id, a: Object.assign({ t }, x) }), ph = phase(s);
    if (ph === 'deuda') {
      const m = mine.filter(i => !whyNotMortgage(s, id, i)).sort((a, b) => (fullGroup(s, a) - fullGroup(s, b)) || BOARD[a].price - BOARD[b].price)[0];
      if (m !== undefined) return go('hipotecar', { i: m });
      const h = mine.find(i => !whyNotSell(s, id, i)); if (h !== undefined) return go('vender', { i: h });
      const g = mine.find(i => s.props[i].h); if (g !== undefined) return go('vendergrupo', { i: g });
      return go('quiebra');
    }
    if (ph === 'subasta') {
      const a = s.auction, next = a.bid ? a.bid + 10 * K : CFG.minBid, lim = Math.min(p.cash - 30 * K, value(s, id, a.prop) * 0.95);
      return next <= lim ? go('pujar', { n: next }) : go('pasar');
    }
    if (ph === 'comprar') { const c = BOARD[p.pos]; return p.cash >= c.price && (p.cash - c.price >= 60 * K || value(s, id, p.pos) >= c.price * 2) ? go('comprar') : go('subastar'); }
    if (ph === 'huelga') return go('huelga', { i: strikable(s, id).sort((a, b) => rent(s, b) - rent(s, a))[0] });
    if (ph === 'tirar') {
      if (p.jail && p.cards.length) return go('carta');
      if (p.jail && p.cash > 350 * K && Object.keys(s.props).length < 20) return go('fianza');
      return go('tirar');
    }
    const b = mine.filter(i => !whyNotBuild(s, id, i) && p.cash - GROUPS[BOARD[i].g].house > 180 * K).sort((x, y) => BOARD[y].price - BOARD[x].price)[0];
    if (b !== undefined) return go('construir', { i: b });
    const u = mine.find(i => s.props[i].m && p.cash - unmortgageCost(i) > 250 * K); if (u !== undefined) return go('levantar', { i: u });
    if (rng() < 0.3 && !s.trades.some(t => t.from === id)) {
      const want = OWNABLE.filter(i => { const q = s.props[i]; return q && q.o !== id && BOARD[i].t === 'barrio' && groupOf(i).every(j => j === i || (s.props[j] && s.props[j].o === id)) && !groupOf(i).some(j => s.props[j].h); })[0];
      if (want !== undefined) {
        const cash = Math.min(Math.round(BOARD[want].price * 1.5 / K) * K, Math.floor((p.cash - 100 * K) / K) * K);
        if (cash >= BOARD[want].price * 1.15) return go('ofrecer', { to: s.props[want].o, give: { cash, cards: 0, props: [] }, get: { cash: 0, cards: 0, props: [want] } });
      }
    }
    return go('fin');
  }
  /** Copia para enviar a los jugadores: sin el orden de los mazos. */
  /** Dos de cada tres obras llevan escena de desahucio; la que se libra cambia de sitio en cada trío. */
  function drama(code, n) { let h = 7; for (const c of code + ((n - 1) / 3 | 0)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return (n - 1) % 3 !== h % 3; }
  function view(s) { const v = Object.assign({}, s); delete v.decks; return v; }

  return { CFG, TOKENS, GROUPS, BOARD, CARDS, JAIL, OWNABLE, N, create, addPlayer, act, bot, view, drama, phase, actor, rent, worth, owns, fullGroup, groupOf, strikable,
    whyNotBuild, whyNotSell, whyNotMortgage, unmortgageCost, eur };
});
